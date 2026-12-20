<?php
// ============================================================
//  JW Notas — API (inicio de sesión, sincronización, administración)
// ============================================================
declare(strict_types=1);
require __DIR__ . '/lib.php';
require __DIR__ . '/update.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out($data, int $code = 200): void {
    http_response_code($code);
    if (!headers_sent() && str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip') && extension_loaded('zlib')) ob_start('ob_gzhandler');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $msg, int $code = 400): void { out(['error' => $msg], $code); }

set_exception_handler(function (Throwable $e) {
    error_log('JW Notas: ' . $e->getMessage());
    fail('Error del servidor. Revisa la configuración.', 500);
});

migrate();
$action = $_GET['a'] ?? '';
$in = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $raw = file_get_contents('php://input');
    if (strlen($raw) > 40 * 1024 * 1024) fail('Datos demasiado grandes', 413);
    $in = json_decode($raw ?: '{}', true);
    if (!is_array($in)) fail('Datos inválidos');
}

// ---------- Autenticación ----------
function token_from_request(): string {
    $t = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? '';
    if (!$t) {
        $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        if (stripos($h, 'Bearer ') === 0) $t = substr($h, 7);
    }
    return preg_match('/^[a-f0-9]{64}$/', $t) ? $t : '';
}
function auth(): array {
    $t = token_from_request();
    if (!$t) fail('Sesión no válida', 401);
    $st = db()->prepare('SELECT u.*, t.id AS token_id FROM tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=?');
    $st->execute([hash('sha256', $t)]);
    $u = $st->fetch();
    if (!$u || !$u['active']) fail('Sesión no válida', 401);
    db()->prepare('UPDATE tokens SET last_used=? WHERE id=?')->execute([now_ms(), $u['token_id']]);
    return $u;
}
function public_user(array $u): array {
    return ['id' => (int) $u['id'], 'username' => $u['username'], 'name' => $u['name'], 'is_admin' => (bool) $u['is_admin']];
}
function require_admin(array $u): void { if (!$u['is_admin']) fail('Solo el administrador puede hacer esto', 403); }
function next_rev(int $uid): int {
    db()->prepare('UPDATE users SET rev=LAST_INSERT_ID(rev+1) WHERE id=?')->execute([$uid]);
    return (int) db()->query('SELECT LAST_INSERT_ID()')->fetchColumn();
}
function clean_id($s): ?string { return (is_string($s) && preg_match('/^[a-z0-9_-]{3,40}$/i', $s)) ? $s : null; }
function str($s, int $max): string { return mb_substr(is_string($s) ? $s : '', 0, $max); }
function int01($v): int { return $v ? 1 : 0; }
function ms($v): int { return is_numeric($v) ? (int) $v : now_ms(); }

switch ($action) {

// ---------- Sesión ----------
case 'login': {
    $u = strtolower(trim(str($in['username'] ?? '', 60)));
    $p = (string) ($in['password'] ?? '');
    $st = db()->prepare('SELECT * FROM users WHERE username=?');
    $st->execute([$u]);
    $row = $st->fetch();
    if (!$row) { usleep(700000); fail('Usuario o contraseña incorrectos', 401); }
    if ($row['fail_until'] > now_ms()) fail('Demasiados intentos. Espera unos minutos e intenta de nuevo.', 429);
    if (!password_verify($p, $row['pass_hash'])) {
        $fc = $row['fail_count'] + 1;
        $until = $fc >= 5 ? now_ms() + 5 * 60 * 1000 : 0;
        db()->prepare('UPDATE users SET fail_count=?, fail_until=? WHERE id=?')->execute([$fc >= 5 ? 0 : $fc, $until, $row['id']]);
        usleep(500000);
        fail('Usuario o contraseña incorrectos', 401);
    }
    if (!$row['active']) fail('Esta cuenta está desactivada. Habla con el administrador.', 403);
    db()->prepare('UPDATE users SET fail_count=0, fail_until=0 WHERE id=?')->execute([$row['id']]);
    if (password_needs_rehash($row['pass_hash'], PASSWORD_DEFAULT))
        db()->prepare('UPDATE users SET pass_hash=? WHERE id=?')->execute([password_hash($p, PASSWORD_DEFAULT), $row['id']]);
    $token = bin2hex(random_bytes(32));
    db()->prepare('INSERT INTO tokens (user_id, token_hash, device, created, last_used) VALUES (?,?,?,?,?)')
        ->execute([$row['id'], hash('sha256', $token), str($in['device'] ?? '', 80), now_ms(), now_ms()]);
    out(['token' => $token, 'user' => public_user($row)]);
}
case 'logout': {
    $u = auth();
    db()->prepare('DELETE FROM tokens WHERE id=?')->execute([$u['token_id']]);
    out(['ok' => true]);
}
case 'me': { $u = auth(); out(['user' => public_user($u)]); }

case 'password': {
    $u = auth();
    if (!password_verify((string) ($in['old'] ?? ''), $u['pass_hash'])) fail('La contraseña actual no es correcta');
    $new = (string) ($in['new'] ?? '');
    if (strlen($new) < 8) fail('La nueva contraseña debe tener al menos 8 caracteres');
    db()->prepare('UPDATE users SET pass_hash=? WHERE id=?')->execute([password_hash($new, PASSWORD_DEFAULT), $u['id']]);
    // Cierra la sesión en los demás dispositivos
    db()->prepare('DELETE FROM tokens WHERE user_id=? AND id<>?')->execute([$u['id'], $u['token_id']]);
    out(['ok' => true]);
}

// ---------- Biblia (solo con sesión) ----------
case 'bible': {
    auth();
    $f = __DIR__ . '/data/biblia.json.php';
    if (!is_file($f)) fail('No se encontró la Biblia en el servidor', 404);
    $raw = file_get_contents($f);
    $json = substr($raw, strpos($raw, "\n") + 1);
    header('Cache-Control: private, no-store');
    if (str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip') && extension_loaded('zlib')) ob_start('ob_gzhandler');
    echo $json;
    exit;
}

// ---------- Sincronización ----------
case 'sync': {
    $u = auth(); $uid = (int) $u['id'];
    $since = (int) ($in['since'] ?? 0);
    $device = str($in['device'] ?? '', 40);
    $changes = $in['changes'] ?? [];
    $pdo = db();
    $pdo->beginTransaction();
    $conflicts = 0;

    // Carpetas: gana la versión más reciente
    foreach (($changes['folders'] ?? []) as $f) {
        $id = clean_id($f['id'] ?? null); if (!$id) continue;
        $st = $pdo->prepare('SELECT * FROM folders WHERE user_id=? AND id=? FOR UPDATE'); $st->execute([$uid, $id]);
        $ex = $st->fetch();
        $base = (int) ($f['rev'] ?? 0); $upd = ms($f['updated'] ?? null);
        $vals = [str($f['name'] ?? '', 200), clean_id($f['parent'] ?? null), int01($f['open'] ?? 1), int01($f['deleted'] ?? 0), $upd];
        if ($ex && $ex['rev'] > $base && $ex['updated'] > $upd) continue; // el servidor tiene algo más nuevo
        $rev = next_rev($uid);
        if ($ex) $pdo->prepare('UPDATE folders SET name=?,parent=?,open=?,deleted=?,updated=?,rev=? WHERE user_id=? AND id=?')->execute([...$vals, $rev, $uid, $id]);
        else $pdo->prepare('INSERT INTO folders (name,parent,open,deleted,updated,rev,user_id,id) VALUES (?,?,?,?,?,?,?,?)')->execute([...$vals, $rev, $uid, $id]);
    }

    // Notas: si hubo cambios en dos lugares, la más reciente queda y la otra se guarda como copia
    foreach (($changes['notes'] ?? []) as $n) {
        $id = clean_id($n['id'] ?? null); if (!$id) continue;
        $st = $pdo->prepare('SELECT * FROM notes WHERE user_id=? AND id=? FOR UPDATE'); $st->execute([$uid, $id]);
        $ex = $st->fetch();
        $base = (int) ($n['rev'] ?? 0);
        $data = [
            'folder' => clean_id($n['folder'] ?? null), 'title' => str($n['title'] ?? '', 300), 'html' => str($n['html'] ?? '', 4000000),
            'fav' => int01($n['fav'] ?? 0), 'locked' => int01($n['locked'] ?? 0), 'deleted' => int01($n['deleted'] ?? 0),
            'del_at' => (int) ($n['delAt'] ?? 0), 'purged' => int01($n['purged'] ?? 0),
            'created' => ms($n['created'] ?? null), 'updated' => ms($n['updated'] ?? null),
        ];
        if ($data['purged']) { $data['html'] = ''; $data['title'] = ''; }
        $write = function (string $nid, array $d, bool $exists) use ($pdo, $uid) {
            $rev = next_rev($uid);
            $cols = array_keys($d);
            if ($exists) {
                $set = implode(',', array_map(fn($c) => "$c=?", $cols));
                $pdo->prepare("UPDATE notes SET $set, rev=? WHERE user_id=? AND id=?")->execute([...array_values($d), $rev, $uid, $nid]);
            } else {
                $pdo->prepare('INSERT INTO notes (' . implode(',', $cols) . ',rev,user_id,id) VALUES (' . str_repeat('?,', count($cols)) . '?,?,?)')
                    ->execute([...array_values($d), $rev, $uid, $nid]);
            }
        };
        if (!$ex) { $write($id, $data, false); continue; }
        if ($ex['rev'] <= $base || $ex['purged']) { // nadie más lo cambió (o estaba borrada definitivamente)
            if ($ex['purged'] && !$data['purged'] && $ex['rev'] > $base) { $data['deleted'] = 0; } // se editó en otro lado: se recupera
            $write($id, $data, true); continue;
        }
        // Conflicto: la nota cambió en el servidor desde que este dispositivo la vio
        if ($data['purged']) continue; // borrada aquí pero editada en otro lado: se conserva la editada
        $same = $ex['title'] === $data['title'] && $ex['html'] === $data['html'];
        if ($same) { if ($data['updated'] > $ex['updated']) $write($id, $data, true); continue; }
        $conflicts++;
        $copyOf = function (array $d, string $from) { $d['title'] = ($d['title'] ?: 'Sin título') . " ($from)"; $d['fav'] = 0; $d['locked'] = 0; return $d; };
        if ($data['updated'] >= $ex['updated']) {
            $old = array_intersect_key($ex, $data);
            $write(new_id(), $copyOf($old, 'versión anterior, editada en otro dispositivo'), false);
            $write($id, $data, true);
        } else {
            $write(new_id(), $copyOf($data, 'versión de ' . ($device ?: 'otro dispositivo') . ', conflicto'), false);
        }
    }
    $pdo->commit();

    $st = $pdo->prepare('SELECT id,name,parent,open,deleted,updated,rev FROM folders WHERE user_id=? AND rev>?'); $st->execute([$uid, $since]);
    $folders = $st->fetchAll();
    $st = $pdo->prepare('SELECT id,folder,title,html,fav,locked,deleted,del_at,purged,created,updated,rev FROM notes WHERE user_id=? AND rev>?'); $st->execute([$uid, $since]);
    $notes = $st->fetchAll();
    $st = $pdo->prepare('SELECT rev FROM users WHERE id=?'); $st->execute([$uid]);
    foreach ($folders as &$f) { $f['open'] = (bool) $f['open']; $f['deleted'] = (bool) $f['deleted']; $f['updated'] = (int) $f['updated']; $f['rev'] = (int) $f['rev']; }
    foreach ($notes as &$n) {
        foreach (['fav', 'locked', 'deleted', 'purged'] as $k) $n[$k] = (bool) $n[$k];
        foreach (['created', 'updated', 'rev'] as $k) $n[$k] = (int) $n[$k];
        $n['delAt'] = (int) $n['del_at']; unset($n['del_at']);
    }
    out(['rev' => (int) $st->fetchColumn(), 'folders' => $folders, 'notes' => $notes, 'conflicts' => $conflicts, 'user' => public_user($u)]);
}

// ---------- Administración de usuarios ----------
// ---------- Actualizaciones desde GitHub (solo administrador) ----------
case 'update_get': {
    $u = auth(); require_admin($u); $c = upd_config();
    out(['current' => local_version(), 'mode' => $c['mode'], 'repo' => $c['repo'], 'branch' => $c['branch'], 'has_token' => $c['token'] !== '',
         'cap' => upd_capabilities(), 'has_backup' => (string) setting('upd_backup', '') !== '']);
}
case 'update_save': {
    $u = auth(); require_admin($u);
    if (isset($in['mode'])) { if (!in_array($in['mode'], ['auto', 'ask', 'notify', 'manual'], true)) fail('Modo no válido'); setting_set('upd_mode', $in['mode']); }
    if (isset($in['repo'])) { $r = trim((string) $in['repo']); if (!preg_match('#^[\w.-]+/[\w.-]+$#', $r)) fail('Escribe el repositorio como usuario/nombre'); setting_set('upd_repo', $r); }
    if (isset($in['branch'])) { $b = trim((string) $in['branch']); if (!preg_match('#^[\w./-]{1,100}$#', $b)) fail('Rama no válida'); setting_set('upd_branch', $b); }
    if (array_key_exists('token', $in)) { $t = trim((string) $in['token']); setting_set('upd_token', $t === '' ? null : mb_substr($t, 0, 300)); }
    setting_set('upd_last', null);
    out(['ok' => true]);
}
case 'update_check': {
    $u = auth(); require_admin($u);
    try { $r = upd_check(!empty($in['force'])); } catch (RuntimeException $e) { fail($e->getMessage()); }
    out($r + ['mode' => upd_config()['mode']]);
}
case 'update_install': {
    $u = auth(); require_admin($u);
    @set_time_limit(180);
    try { out(upd_install()); } catch (RuntimeException $e) { fail($e->getMessage()); }
}
case 'update_rollback': {
    $u = auth(); require_admin($u);
    try { out(upd_rollback()); } catch (RuntimeException $e) { fail($e->getMessage()); }
}

case 'admin_list': {
    $u = auth(); require_admin($u);
    $rows = db()->query('SELECT u.id,u.username,u.name,u.is_admin,u.active,u.created,
        (SELECT COUNT(*) FROM notes n WHERE n.user_id=u.id AND n.purged=0 AND n.deleted=0) AS notes,
        (SELECT MAX(last_used) FROM tokens t WHERE t.user_id=u.id) AS last_used
        FROM users u ORDER BY u.name')->fetchAll();
    foreach ($rows as &$r) { foreach (['id', 'is_admin', 'active', 'created', 'notes', 'last_used'] as $k) $r[$k] = (int) $r[$k]; }
    out(['users' => $rows, 'me' => (int) $u['id']]);
}
case 'admin_create': {
    $u = auth(); require_admin($u);
    $un = strtolower(trim(str($in['username'] ?? '', 60)));
    if (!preg_match('/^[a-z0-9._-]{3,60}$/', $un)) fail('El usuario debe tener de 3 a 60 caracteres: letras, números, punto o guion (sin espacios ni acentos).');
    $p = (string) ($in['password'] ?? '');
    if (strlen($p) < 8) fail('La contraseña debe tener al menos 8 caracteres');
    $st = db()->prepare('SELECT id FROM users WHERE username=?'); $st->execute([$un]);
    if ($st->fetch()) fail('Ya existe un usuario con ese nombre');
    db()->prepare('INSERT INTO users (username,name,pass_hash,is_admin,active,created) VALUES (?,?,?,?,1,?)')
        ->execute([$un, str($in['name'] ?? '', 120) ?: $un, password_hash($p, PASSWORD_DEFAULT), int01($in['is_admin'] ?? 0), now_ms()]);
    out(['ok' => true]);
}
case 'admin_update': {
    $u = auth(); require_admin($u);
    $id = (int) ($in['id'] ?? 0);
    $st = db()->prepare('SELECT * FROM users WHERE id=?'); $st->execute([$id]);
    $t = $st->fetch(); if (!$t) fail('Usuario no encontrado', 404);
    if ($id === (int) $u['id'] && (isset($in['active']) && !$in['active'] || isset($in['is_admin']) && !$in['is_admin']))
        fail('No puedes desactivarte ni quitarte el permiso de administrador a ti mismo');
    if (isset($in['name'])) db()->prepare('UPDATE users SET name=? WHERE id=?')->execute([str($in['name'], 120), $id]);
    if (isset($in['active'])) {
        db()->prepare('UPDATE users SET active=? WHERE id=?')->execute([int01($in['active']), $id]);
        if (!$in['active']) db()->prepare('DELETE FROM tokens WHERE user_id=?')->execute([$id]);
    }
    if (isset($in['is_admin'])) db()->prepare('UPDATE users SET is_admin=? WHERE id=?')->execute([int01($in['is_admin']), $id]);
    if (isset($in['password'])) {
        if (strlen((string) $in['password']) < 8) fail('La contraseña debe tener al menos 8 caracteres');
        db()->prepare('UPDATE users SET pass_hash=?, fail_count=0, fail_until=0 WHERE id=?')->execute([password_hash((string) $in['password'], PASSWORD_DEFAULT), $id]);
        db()->prepare('DELETE FROM tokens WHERE user_id=?')->execute([$id]);
    }
    out(['ok' => true]);
}
case 'admin_delete': {
    $u = auth(); require_admin($u);
    $id = (int) ($in['id'] ?? 0);
    if ($id === (int) $u['id']) fail('No puedes borrar tu propio usuario');
    $pdo = db(); $pdo->beginTransaction();
    foreach (['notes', 'folders', 'tokens'] as $tb) $pdo->prepare("DELETE FROM $tb WHERE user_id=?")->execute([$id]);
    $pdo->prepare('DELETE FROM users WHERE id=?')->execute([$id]);
    $pdo->commit();
    out(['ok' => true]);
}

default: fail('Acción desconocida', 404);
}

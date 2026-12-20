<?php
// ============================================================
//  JW Notas — actualizaciones desde GitHub
//  Lee app/version.json y CHANGELOG.md del repositorio, descarga la rama
//  configurada y reemplaza los archivos de la app (respaldando antes).
// ============================================================
declare(strict_types=1);
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'update.php') { http_response_code(403); exit; }

const UPD_APP_DIR = 'app';                       // carpeta del repositorio que contiene la app
const UPD_NEVER = ['config.php', 'data/biblia.json.php', 'install.php'];  // nunca se tocan
const UPD_CACHE_MIN = 30;                         // minutos entre consultas automáticas a GitHub
function gh_api(): string { return rtrim((string) (cfg()['github_api'] ?? 'https://api.github.com'), '/'); }

function setting(string $k, ?string $def = null): ?string {
    $st = db()->prepare('SELECT v FROM settings WHERE k=?'); $st->execute([$k]);
    $v = $st->fetchColumn(); return $v === false ? $def : (string) $v;
}
function setting_set(string $k, ?string $v): void {
    if ($v === null) { db()->prepare('DELETE FROM settings WHERE k=?')->execute([$k]); return; }
    db()->prepare('REPLACE INTO settings (k,v) VALUES (?,?)')->execute([$k, $v]);
}
function local_version(): string {
    $j = json_decode((string) @file_get_contents(__DIR__ . '/version.json'), true);
    return is_array($j) && isset($j['version']) ? (string) $j['version'] : '0.0.0';
}
function upd_config(): array {
    return [
        'mode'   => setting('upd_mode', 'ask'),                         // auto | ask | notify | manual
        'repo'   => setting('upd_repo', 'axtisistemas/jw-notas'),
        'branch' => setting('upd_branch', 'main'),
        'token'  => setting('upd_token', ''),
    ];
}
function upd_capabilities(): array {
    return [
        'zip'   => class_exists('ZipArchive'),
        'http'  => function_exists('curl_init') || filter_var(ini_get('allow_url_fopen'), FILTER_VALIDATE_BOOLEAN),
        'write' => is_writable(__DIR__) && is_writable(__DIR__ . '/app.js'),
    ];
}

// ---------- GitHub ----------
function gh_request(string $url, string $accept, int $timeout = 30): array {
    $c = upd_config();
    $headers = ['User-Agent: JW-Notas-Updater', 'Accept: ' . $accept, 'X-GitHub-Api-Version: 2022-11-28'];
    if ($c['token'] !== '') $headers[] = 'Authorization: Bearer ' . $c['token'];
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 5,
            CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_HTTPHEADER => $headers]);
        $body = curl_exec($ch); $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
        if ($body === false) throw new RuntimeException('No se pudo conectar con GitHub: ' . $err);
    } else {
        $ctx = stream_context_create(['http' => ['header' => implode("\r\n", $headers), 'timeout' => $timeout, 'ignore_errors' => true, 'follow_location' => 1]]);
        $body = @file_get_contents($url, false, $ctx);
        $code = 0; foreach ($http_response_header ?? [] as $h) if (preg_match('#^HTTP/\S+\s+(\d+)#', $h, $m)) $code = (int) $m[1];
        if ($body === false) throw new RuntimeException('No se pudo conectar con GitHub');
    }
    return [$code, $body];
}
function gh_error(int $code): string {
    if ($code === 401) return 'GitHub rechazó la clave (token). Revisa que esté bien copiada y que no haya vencido.';
    if ($code === 403) return 'GitHub limitó las consultas o la clave no tiene permiso de lectura. Intenta más tarde.';
    if ($code === 404) return 'No se encontró el repositorio o la rama. Si es privado, falta la clave (token) o no tiene acceso a ese repositorio.';
    return 'GitHub respondió con un error (' . $code . ').';
}
function gh_raw(string $path): ?string {
    $c = upd_config();
    $url = gh_api() . '/repos/' . $c['repo'] . '/contents/' . $path . '?ref=' . rawurlencode($c['branch']);
    [$code, $body] = gh_request($url, 'application/vnd.github.raw');
    if ($code === 404) return null;
    if ($code !== 200) throw new RuntimeException(gh_error($code));
    return $body;
}

// ---------- Revisar ----------
function upd_check(bool $force): array {
    $c = upd_config();
    if (!preg_match('#^[\w.-]+/[\w.-]+$#', $c['repo'])) throw new RuntimeException('Escribe el repositorio como usuario/nombre, por ejemplo axtisistemas/jw-notas');
    $cached = json_decode((string) setting('upd_last', ''), true);
    if (!$force && is_array($cached) && ($cached['at'] ?? 0) > time() - UPD_CACHE_MIN * 60 && ($cached['repo'] ?? '') === $c['repo'] . '@' . $c['branch']) {
        $cached['current'] = local_version(); $cached['available'] = version_compare($cached['latest'], $cached['current'], '>'); return $cached;
    }
    $vj = gh_raw(UPD_APP_DIR . '/version.json');
    if ($vj === null) throw new RuntimeException('No se encontró ' . $c['repo'] . ' (rama ' . $c['branch'] . ') o le falta ' . UPD_APP_DIR . '/version.json. ' . ($c['token'] === '' ? 'Si el repositorio es privado, agrega la clave (token).' : 'Revisa que la clave (token) tenga acceso a ese repositorio.'));
    $latest = (string) (json_decode($vj, true)['version'] ?? '0.0.0');
    $changelog = '';
    try { $changelog = (string) (gh_raw('CHANGELOG.md') ?? ''); } catch (Throwable $e) {}
    $res = ['at' => time(), 'repo' => $c['repo'] . '@' . $c['branch'], 'latest' => $latest, 'changelog' => mb_substr($changelog, 0, 60000)];
    setting_set('upd_last', json_encode($res, JSON_UNESCAPED_UNICODE));
    $res['current'] = local_version(); $res['available'] = version_compare($latest, $res['current'], '>');
    return $res;
}

// ---------- Respaldo ----------
function upd_backup_dir(): string {
    // Los respaldos se guardan FUERA de la carpeta pública cuando se puede:
    //  - HestiaCP/Plesk: carpeta "private" junto a public_html/httpdocs
    //  - cPanel y otros: la carpeta de arriba de public_html (si la app está en la raíz del dominio)
    //  - si no hay permiso: data/respaldos (protegida y con nombres imposibles de adivinar)
    $app = realpath(__DIR__) ?: __DIR__; $root = realpath((string) ($_SERVER['DOCUMENT_ROOT'] ?? '')) ?: '';
    $parent = dirname($app); $dir = null;
    if ($root !== '' && $app === $root) {
        if (is_dir($parent . '/private') && is_writable($parent . '/private')) $dir = $parent . '/private/jwnotas-respaldos';
        elseif (is_writable($parent)) $dir = $parent . '/jwnotas-respaldos';
    }
    if ($dir === null) $dir = __DIR__ . '/data/respaldos';
    if (!is_dir($dir) && !@mkdir($dir, 0750, true) && $dir !== __DIR__ . '/data/respaldos') { $dir = __DIR__ . '/data/respaldos'; @mkdir($dir, 0750, true); }
    @file_put_contents($dir . '/.htaccess', "Require all denied\n"); if (!is_file($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');
    return $dir;
}
function upd_files_list(string $root): array {
    $out = []; $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
    foreach ($it as $f) {
        $rel = str_replace('\\', '/', substr($f->getPathname(), strlen($root) + 1));
        if (in_array($rel, UPD_NEVER, true) || str_starts_with($rel, 'data/respaldos/') || str_starts_with($rel, '.git')) continue;
        $out[] = $rel;
    }
    return $out;
}
function upd_make_backup(): string {
    $dir = upd_backup_dir();
    $name = 'respaldo-' . local_version() . '-' . date('Ymd-His') . '-' . bin2hex(random_bytes(6)) . '.zip';
    $z = new ZipArchive(); if ($z->open($dir . '/' . $name, ZipArchive::CREATE) !== true) throw new RuntimeException('No se pudo crear el respaldo.');
    foreach (upd_files_list(__DIR__) as $rel) $z->addFile(__DIR__ . '/' . $rel, $rel);
    $z->close();
    // Conservar solo los 5 respaldos más recientes
    $all = glob($dir . '/respaldo-*.zip') ?: []; usort($all, fn($a, $b) => filemtime($b) <=> filemtime($a));
    foreach (array_slice($all, 5) as $old) @unlink($old);
    setting_set('upd_backup', $name);
    return $name;
}

// ---------- Instalar ----------
function upd_safe_rel(string $rel): bool {
    return $rel !== '' && !str_contains($rel, '..') && !str_starts_with($rel, '/') && !preg_match('#[\x00-\x1f\\\\]#', $rel);
}
function upd_install(): array {
    $cap = upd_capabilities();
    if (!$cap['zip']) throw new RuntimeException('Tu servidor no tiene la extensión ZIP de PHP. Actívala en tu panel (cPanel: Seleccionar versión de PHP → zip; Plesk: Configuración de PHP; HestiaCP/VPS: instala php-zip).');
    if (!$cap['write']) throw new RuntimeException('PHP no tiene permiso de escribir en la carpeta de la app.');
    $c = upd_config();
    $tmp = tempnam(sys_get_temp_dir(), 'jwn'); if ($tmp === false) throw new RuntimeException('No se pudo crear un archivo temporal.');
    [$code, $body] = gh_request(gh_api() . '/repos/' . $c['repo'] . '/zipball/' . rawurlencode($c['branch']), 'application/vnd.github+json', 120);
    if ($code !== 200) { @unlink($tmp); throw new RuntimeException(gh_error($code)); }
    file_put_contents($tmp, $body);
    $z = new ZipArchive(); if ($z->open($tmp) !== true) { @unlink($tmp); throw new RuntimeException('El paquete descargado no es válido.'); }
    // Los archivos vienen dentro de "usuario-repo-commit/app/..."
    $files = []; $newVersion = null;
    for ($i = 0; $i < $z->numFiles; $i++) {
        $name = $z->getNameIndex($i);
        if (!preg_match('#^[^/]+/' . preg_quote(UPD_APP_DIR, '#') . '/(.+)$#', $name, $m)) continue;
        $rel = $m[1]; if (str_ends_with($rel, '/') || !upd_safe_rel($rel) || in_array($rel, UPD_NEVER, true)) continue;
        $files[$rel] = $i;
        if ($rel === 'version.json') $newVersion = json_decode((string) $z->getFromIndex($i), true)['version'] ?? null;
    }
    foreach (['index.html', 'app.js', 'api.php', 'lib.php', 'version.json'] as $req)
        if (!isset($files[$req])) { $z->close(); @unlink($tmp); throw new RuntimeException('Al paquete le falta ' . $req . '; no se instaló nada.'); }
    $backup = upd_make_backup();
    // Primero se extrae todo a temporales y luego se reemplaza, para no dejar la app a medias
    $staged = [];
    foreach ($files as $rel => $i) {
        $data = $z->getFromIndex($i); if ($data === false) continue;
        $dest = __DIR__ . '/' . $rel; @mkdir(dirname($dest), 0755, true);
        $t = $dest . '.upd-' . bin2hex(random_bytes(3));
        if (file_put_contents($t, $data) === false) { foreach ($staged as $s) @unlink($s[0]); $z->close(); @unlink($tmp); throw new RuntimeException('No se pudo escribir ' . $rel . '; no se instaló nada.'); }
        $staged[] = [$t, $dest];
    }
    foreach ($staged as [$t, $dest]) @rename($t, $dest);
    $z->close(); @unlink($tmp);
    if (function_exists('opcache_reset')) @opcache_reset();
    setting_set('upd_last', null);
    return ['ok' => true, 'version' => $newVersion ?? local_version(), 'files' => count($staged), 'backup' => $backup];
}

// ---------- Regresar a la versión anterior ----------
function upd_rollback(): array {
    $name = setting('upd_backup', '');
    $file = $name ? upd_backup_dir() . '/' . basename($name) : '';
    if (!$file || !is_file($file)) throw new RuntimeException('No hay un respaldo para regresar.');
    $z = new ZipArchive(); if ($z->open($file) !== true) throw new RuntimeException('El respaldo está dañado.');
    $n = 0;
    for ($i = 0; $i < $z->numFiles; $i++) {
        $rel = $z->getNameIndex($i); if (!upd_safe_rel($rel) || in_array($rel, UPD_NEVER, true) || str_ends_with($rel, '/')) continue;
        $dest = __DIR__ . '/' . $rel; @mkdir(dirname($dest), 0755, true);
        if (file_put_contents($dest, $z->getFromIndex($i)) !== false) $n++;
    }
    $z->close();
    if (function_exists('opcache_reset')) @opcache_reset();
    setting_set('upd_last', null); setting_set('upd_backup', null);
    return ['ok' => true, 'version' => local_version(), 'files' => $n];
}

<?php
// ============================================================
//  JW Notas — instalación (crea las tablas y el usuario administrador)
//  Solo funciona mientras NO exista ningún usuario.
// ============================================================
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Content-Type: text/html; charset=utf-8');
header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'");

$msg = ''; $ok = false; $already = false;
try {
    migrate();
    $already = (int) db()->query('SELECT COUNT(*) FROM users')->fetchColumn() > 0;
} catch (Throwable $e) {
    $msg = 'No se pudo conectar a la base de datos. Revisa config.php. Detalle: ' . $e->getMessage();
}

if (!$already && !$msg && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $u = strtolower(trim($_POST['username'] ?? ''));
    $n = trim($_POST['name'] ?? '');
    $p = $_POST['password'] ?? '';
    if (!preg_match('/^[a-z0-9._-]{3,60}$/', $u)) $msg = 'El usuario debe tener de 3 a 60 caracteres: letras, números, punto, guion.';
    elseif (strlen($p) < 8) $msg = 'La contraseña debe tener al menos 8 caracteres.';
    elseif ($p !== ($_POST['password2'] ?? '')) $msg = 'Las contraseñas no coinciden.';
    else {
        $st = db()->prepare('INSERT INTO users (username,name,pass_hash,is_admin,active,created) VALUES (?,?,?,1,1,?)');
        $st->execute([$u, $n ?: $u, password_hash($p, PASSWORD_DEFAULT), now_ms()]);
        $ok = true;
    }
}
$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
?><!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Instalar JW Notas</title>
<style>
body{font-family:"Segoe UI",system-ui,sans-serif;background:#1e2a38;margin:0;min-height:100vh;display:grid;place-items:center;color:#1f2933}
.box{background:#fff;border-radius:14px;padding:28px;width:min(420px,92vw);box-shadow:0 20px 50px rgba(0,0,0,.3)}
h1{font-size:22px;margin:0 0 6px} p{color:#6b7785;font-size:14px;line-height:1.5}
label{display:block;font-size:13px;font-weight:600;margin:12px 0 4px}
input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d5dde8;border-radius:8px;font-size:15px}
button,a.b{display:block;width:100%;margin-top:18px;background:#3b82f6;color:#fff;border:0;border-radius:8px;padding:11px;font-size:15px;font-weight:600;text-align:center;text-decoration:none;cursor:pointer}
.err{background:#fde8e8;color:#9b1c1c;padding:10px 12px;border-radius:8px;font-size:13px}
.ok{background:#e6f6ec;color:#14532d;padding:10px 12px;border-radius:8px;font-size:14px}
</style></head><body><div class="box">
<h1>✎ Instalar JW Notas</h1>
<?php if ($ok): ?>
  <p class="ok">¡Listo! Se crearon las tablas y tu usuario administrador.</p>
  <p><b>Por seguridad, borra el archivo <code>install.php</code> del servidor.</b> (Aunque ya no funciona porque existe un usuario.)</p>
  <a class="b" href="./">Abrir JW Notas</a>
<?php elseif ($already): ?>
  <p class="ok">JW Notas ya está instalada.</p>
  <p>Puedes borrar <code>install.php</code> del servidor.</p>
  <a class="b" href="./">Abrir JW Notas</a>
<?php else: ?>
  <p>Crea el usuario <b>administrador</b>. Con él podrás dar de alta a tu esposa y a otras personas.</p>
  <?php if ($msg): ?><p class="err"><?= $h($msg) ?></p><?php endif; ?>
  <form method="post" autocomplete="off">
    <label>Usuario (para iniciar sesión)</label><input name="username" required value="<?= $h($_POST['username'] ?? '') ?>" placeholder="ej. juan">
    <label>Tu nombre</label><input name="name" value="<?= $h($_POST['name'] ?? '') ?>" placeholder="ej. Juan Pérez">
    <label>Contraseña (mínimo 8)</label><input name="password" type="password" required>
    <label>Repite la contraseña</label><input name="password2" type="password" required>
    <button>Instalar</button>
  </form>
<?php endif; ?>
</div></body></html>

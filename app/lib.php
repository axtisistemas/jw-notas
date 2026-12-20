<?php
// Funciones compartidas por api.php e install.php
declare(strict_types=1);
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'lib.php') { http_response_code(403); exit; }

function cfg(): array {
    // Usa config.php si existe; si no (por ejemplo en Docker), toma los datos de variables de entorno.
    static $c = null;
    if ($c === null) {
        if (is_file(__DIR__ . '/config.php')) $c = require __DIR__ . '/config.php';
        else $c = ['db_host' => getenv('DB_HOST') ?: 'localhost', 'db_name' => getenv('DB_NAME') ?: 'jwnotas',
                   'db_user' => getenv('DB_USER') ?: 'jwnotas', 'db_pass' => getenv('DB_PASS') ?: ''];
        if (getenv('DB_PORT')) $c['db_port'] = getenv('DB_PORT');
    }
    return $c;
}

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = cfg();
    $pdo = new PDO("mysql:host={$c['db_host']}" . (!empty($c['db_port']) ? ";port={$c['db_port']}" : '') . ";dbname={$c['db_name']};charset=utf8mb4", $c['db_user'], $c['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function create_tables(): void {
    $sql = [
    "CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(60) NOT NULL UNIQUE,
        name VARCHAR(120) NOT NULL DEFAULT '',
        pass_hash VARCHAR(255) NOT NULL,
        is_admin TINYINT NOT NULL DEFAULT 0,
        active TINYINT NOT NULL DEFAULT 1,
        rev BIGINT NOT NULL DEFAULT 0,
        fail_count INT NOT NULL DEFAULT 0,
        fail_until BIGINT NOT NULL DEFAULT 0,
        created BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    "CREATE TABLE IF NOT EXISTS tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        token_hash CHAR(64) NOT NULL UNIQUE,
        device VARCHAR(80) NOT NULL DEFAULT '',
        created BIGINT NOT NULL,
        last_used BIGINT NOT NULL,
        INDEX (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    "CREATE TABLE IF NOT EXISTS folders (
        user_id INT NOT NULL,
        id VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL DEFAULT '',
        parent VARCHAR(40) NULL,
        open TINYINT NOT NULL DEFAULT 1,
        deleted TINYINT NOT NULL DEFAULT 0,
        updated BIGINT NOT NULL DEFAULT 0,
        rev BIGINT NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, id),
        INDEX (user_id, rev)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    "CREATE TABLE IF NOT EXISTS notes (
        user_id INT NOT NULL,
        id VARCHAR(40) NOT NULL,
        folder VARCHAR(40) NULL,
        title VARCHAR(300) NOT NULL DEFAULT '',
        html MEDIUMTEXT NOT NULL,
        fav TINYINT NOT NULL DEFAULT 0,
        locked TINYINT NOT NULL DEFAULT 0,
        deleted TINYINT NOT NULL DEFAULT 0,
        del_at BIGINT NOT NULL DEFAULT 0,
        purged TINYINT NOT NULL DEFAULT 0,
        created BIGINT NOT NULL DEFAULT 0,
        updated BIGINT NOT NULL DEFAULT 0,
        rev BIGINT NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, id),
        INDEX (user_id, rev)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
    ];
    foreach ($sql as $s) db()->exec($s);
}

// Versión de la estructura de la base de datos. Si en el futuro cambia,
// se agregan pasos en migrate() y se aplican solos la próxima vez que alguien use la app.
const SCHEMA_VERSION = 2;
function migrate(): void {
    $v = 0;
    try { $v = (int) db()->query("SELECT v FROM meta WHERE k='schema'")->fetchColumn(); } catch (Throwable $e) { $v = 0; }
    if ($v >= SCHEMA_VERSION) return;
    db()->exec("CREATE TABLE IF NOT EXISTS meta (k VARCHAR(40) PRIMARY KEY, v VARCHAR(200) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    if ($v < 1) create_tables();
    if ($v < 2) db()->exec("CREATE TABLE IF NOT EXISTS settings (k VARCHAR(60) PRIMARY KEY, v MEDIUMTEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    // if ($v < 3) { db()->exec("ALTER TABLE notes ADD COLUMN ..."); }   <- ejemplo para versiones futuras
    db()->prepare("REPLACE INTO meta (k,v) VALUES ('schema', ?)")->execute([(string) SCHEMA_VERSION]);
}

function now_ms(): int { return (int) floor(microtime(true) * 1000); }
function new_id(): string { return base_convert((string) now_ms(), 10, 36) . bin2hex(random_bytes(4)); }

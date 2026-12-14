<?php

declare(strict_types=1);

/**
 * サーバー上の .env ファイルから DB 設定を読み込む。
 * 公開フォルダ外の /home/shamkoro/config/yonitetsu.env を優先し、
 * なければ api/.env を参照する。
 *
 * @return array<string, string>
 */
function load_env_config(): array
{
    $candidates = [
        dirname(__DIR__, 2) . '/config/yonitetsu.env',
        __DIR__ . '/.env',
    ];

    $env = [];
    foreach ($candidates as $path) {
        if (!is_file($path) || !is_readable($path)) {
            continue;
        }
        $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || substr($trimmed, 0, 1) === '#') {
                continue;
            }
            $pos = strpos($trimmed, '=');
            if ($pos === false) {
                continue;
            }
            $key = trim(substr($trimmed, 0, $pos));
            $val = trim(substr($trimmed, $pos + 1));
            $val = trim($val, "\"'");
            if ($key !== '') {
                $env[$key] = $val;
            }
        }
        break;
    }

    return $env;
}

function is_db_configured(): bool
{
    $env = load_env_config();
    return !empty($env['DB_HOST']) && !empty($env['DB_NAME']) && !empty($env['DB_USER']);
}

function get_pdo(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $env = load_env_config();
    $host = $env['DB_HOST'] ?? '';
    $name = $env['DB_NAME'] ?? '';
    $user = $env['DB_USER'] ?? '';
    $pass = $env['DB_PASS'] ?? '';
    $charset = $env['DB_CHARSET'] ?? 'utf8mb4';

    if ($host === '' || $name === '' || $user === '') {
        throw new RuntimeException('Database configuration is missing.');
    }

    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', $host, $name, $charset);
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

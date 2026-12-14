<?php

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/db.php';

$dbConfigured = is_db_configured();
$dbConnected = false;

if ($dbConfigured) {
    try {
        $pdo = get_pdo();
        $pdo->query('SELECT 1');
        $dbConnected = true;
    } catch (Throwable $e) {
        // 本番レスポンスにはDBエラー詳細を出さない
        $dbConnected = false;
    }
}

echo json_encode([
    'ok' => true,
    'php_version' => PHP_VERSION,
    'db_configured' => $dbConfigured,
    'db_connected' => $dbConnected,
], JSON_UNESCAPED_UNICODE);

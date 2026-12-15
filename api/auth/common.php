<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/db.php';

function start_auth_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $isHttps =
        (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
        (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443) ||
        (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');

    session_name('YONITETSU_SESSID');
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 14,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function json_response(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * @return array<string, mixed>
 */
function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function get_csrf_token(): string
{
    start_auth_session();
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function verify_csrf_token(): void
{
    start_auth_session();
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sessionToken) || $sessionToken === '' || !is_string($headerToken) || !hash_equals($sessionToken, $headerToken)) {
        json_response(['ok' => false, 'error' => 'セッションの有効期限が切れました。ページを再読み込みしてください。'], 403);
    }
}

/**
 * @param array<string, string> $env
 * @return array{email: bool, google: bool, x: bool, discord: bool}
 */
function get_auth_providers_status(array $env): array
{
    $dbReady = is_db_configured();
    return [
        'email' => $dbReady,
        'google' => $dbReady && !empty($env['GOOGLE_CLIENT_ID']) && !empty($env['GOOGLE_CLIENT_SECRET']),
        'x' => $dbReady && !empty($env['X_CLIENT_ID']) && !empty($env['X_CLIENT_SECRET']),
        'discord' => $dbReady && !empty($env['DISCORD_CLIENT_ID']) && !empty($env['DISCORD_CLIENT_SECRET']),
    ];
}

/**
 * @param array<string, mixed> $row
 * @return array{id: string, name: string, provider: string, email: ?string, avatarUrl: ?string}
 */
function format_user_row(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'name' => (string)$row['name'],
        'provider' => (string)$row['provider'],
        'email' => isset($row['email']) ? (string)$row['email'] : null,
        'avatarUrl' => isset($row['avatar_url']) ? (string)$row['avatar_url'] : null,
    ];
}

/**
 * @return array{id: string, name: string, provider: string, email: ?string, avatarUrl: ?string}|null
 */
function get_authenticated_user(PDO $pdo): ?array
{
    start_auth_session();
    $uid = $_SESSION['user_id'] ?? null;
    if (!$uid) {
        return null;
    }

    $stmt = $pdo->prepare('SELECT id, name, provider, email, avatar_url FROM users WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => (int)$uid]);
    $row = $stmt->fetch();
    if (!$row) {
        unset($_SESSION['user_id']);
        return null;
    }
    return format_user_row($row);
}

/**
 * @param array<string, string> $env
 */
function get_app_base_url(array $env): string
{
    if (!empty($env['APP_URL'])) {
        return rtrim($env['APP_URL'], '/');
    }
    $isHttps =
        (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
        (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
    $scheme = $isHttps ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    return "{$scheme}://{$host}";
}

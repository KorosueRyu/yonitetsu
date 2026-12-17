<?php

declare(strict_types=1);

require_once __DIR__ . '/common.php';

$env = load_env_config();
$baseUrl = get_app_base_url($env);

start_auth_session();
$state = (string)($_GET['state'] ?? '');
$code = (string)($_GET['code'] ?? '');
$sessionState = (string)($_SESSION['oauth_state'] ?? '');
$provider = (string)($_SESSION['oauth_provider'] ?? '');
$verifier = (string)($_SESSION['oauth_code_verifier'] ?? '');

unset($_SESSION['oauth_state'], $_SESSION['oauth_provider'], $_SESSION['oauth_code_verifier']);

if ($code === '' || $state === '' || $sessionState === '' || !hash_equals($sessionState, $state)) {
    session_write_close();
    header("Location: {$baseUrl}/?auth_error=oauth_state_mismatch");
    exit;
}

if (!in_array($provider, ['google', 'discord', 'x'], true) || !is_db_configured()) {
    session_write_close();
    header("Location: {$baseUrl}/?auth_error=oauth_unavailable");
    exit;
}

/**
 * @param array<string, string> $headers
 * @return array<string, mixed>
 */
function http_request_json(string $url, string $method = 'GET', ?string $postBody = null, array $headers = []): array
{
    $ch = curl_init($url);
    if ($ch === false) {
        throw new RuntimeException('Failed to initialize curl');
    }
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    if ($method === 'POST') {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $postBody ?? '');
    }
    if (!empty($headers)) {
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    }
    $body = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($body === false || $status >= 400) {
        throw new RuntimeException("OAuth HTTP error: {$status}");
    }
    $decoded = json_decode((string)$body, true);
    return is_array($decoded) ? $decoded : [];
}

$redirectUri = "{$baseUrl}/api/auth/oauth_callback.php";

try {
    $providerId = '';
    $displayName = '';
    $email = null;
    $emailVerified = false;
    $avatarUrl = null;

    if ($provider === 'google') {
        $tokenRes = http_request_json(
            'https://oauth2.googleapis.com/token',
            'POST',
            http_build_query([
                'code' => $code,
                'client_id' => $env['GOOGLE_CLIENT_ID'],
                'client_secret' => $env['GOOGLE_CLIENT_SECRET'],
                'redirect_uri' => $redirectUri,
                'grant_type' => 'authorization_code',
            ]),
            ['Content-Type: application/x-www-form-urlencoded']
        );
        $accessToken = (string)($tokenRes['access_token'] ?? '');
        $profile = http_request_json(
            'https://www.googleapis.com/oauth2/v2/userinfo',
            'GET',
            null,
            ["Authorization: Bearer {$accessToken}"]
        );
        $providerId = (string)($profile['id'] ?? '');
        $displayName = trim((string)($profile['name'] ?? ''));
        if ($displayName === '') {
            $displayName = 'Googleユーザー';
        }
        $rawEmail = isset($profile['email']) ? strtolower(trim((string)$profile['email'])) : '';
        $email = $rawEmail !== '' ? $rawEmail : null;
        $emailVerified = !empty($profile['verified_email']);
        $avatarUrl = isset($profile['picture']) && $profile['picture'] !== '' ? (string)$profile['picture'] : null;
    } elseif ($provider === 'discord') {
        $tokenRes = http_request_json(
            'https://discord.com/api/oauth2/token',
            'POST',
            http_build_query([
                'client_id' => $env['DISCORD_CLIENT_ID'],
                'client_secret' => $env['DISCORD_CLIENT_SECRET'],
                'grant_type' => 'authorization_code',
                'code' => $code,
                'redirect_uri' => $redirectUri,
            ]),
            ['Content-Type: application/x-www-form-urlencoded']
        );
        $accessToken = (string)($tokenRes['access_token'] ?? '');
        $profile = http_request_json(
            'https://discord.com/api/users/@me',
            'GET',
            null,
            ["Authorization: Bearer {$accessToken}"]
        );
        $providerId = (string)($profile['id'] ?? '');
        $displayName = trim((string)($profile['global_name'] ?? $profile['username'] ?? ''));
        if ($displayName === '') {
            $displayName = 'Discordユーザー';
        }
        $rawEmail = isset($profile['email']) ? strtolower(trim((string)$profile['email'])) : '';
        $email = $rawEmail !== '' ? $rawEmail : null;
        $emailVerified = !empty($profile['verified']);
        if (!empty($profile['avatar']) && $providerId !== '') {
            $avatarUrl = "https://cdn.discordapp.com/avatars/{$providerId}/{$profile['avatar']}.png";
        }
    } elseif ($provider === 'x') {
        $basic = base64_encode($env['X_CLIENT_ID'] . ':' . $env['X_CLIENT_SECRET']);
        $tokenRes = http_request_json(
            'https://api.twitter.com/2/oauth2/token',
            'POST',
            http_build_query([
                'code' => $code,
                'grant_type' => 'authorization_code',
                'client_id' => $env['X_CLIENT_ID'],
                'redirect_uri' => $redirectUri,
                'code_verifier' => $verifier,
            ]),
            [
                'Content-Type: application/x-www-form-urlencoded',
                "Authorization: Basic {$basic}",
            ]
        );
        $accessToken = (string)($tokenRes['access_token'] ?? '');
        $profileWrap = http_request_json(
            'https://api.twitter.com/2/users/me?user.fields=profile_image_url',
            'GET',
            null,
            ["Authorization: Bearer {$accessToken}"]
        );
        $profile = is_array($profileWrap['data'] ?? null) ? $profileWrap['data'] : [];
        $providerId = (string)($profile['id'] ?? '');
        $displayName = trim((string)($profile['name'] ?? $profile['username'] ?? ''));
        if ($displayName === '') {
            $displayName = 'Xユーザー';
        }
        $avatarUrl = isset($profile['profile_image_url']) && $profile['profile_image_url'] !== '' ? (string)$profile['profile_image_url'] : null;
    }

    if ($providerId === '') {
        throw new RuntimeException('Empty provider user id');
    }

    if (!$emailVerified) {
        $email = null;
    }

    $safeName = function_exists('mb_substr')
        ? mb_substr($displayName, 0, 64, 'UTF-8')
        : substr($displayName, 0, 64);
    $safeAvatar = $avatarUrl !== null ? substr($avatarUrl, 0, 255) : null;

    $pdo = get_pdo();
    $find = $pdo->prepare('SELECT id FROM users WHERE provider = :provider AND provider_id = :provider_id LIMIT 1');
    $find->execute([':provider' => $provider, ':provider_id' => $providerId]);
    $userId = (int)$find->fetchColumn();

    if ($userId > 0) {
        $update = $pdo->prepare('UPDATE users SET name = :name, avatar_url = :avatar_url WHERE id = :id');
        $update->execute([
            ':name' => $safeName,
            ':avatar_url' => $safeAvatar,
            ':id' => $userId,
        ]);
    } elseif ($email !== null) {
        $findByEmail = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $findByEmail->execute([':email' => $email]);
        $userId = (int)$findByEmail->fetchColumn();
        if ($userId > 0) {
            $update = $pdo->prepare('UPDATE users SET avatar_url = COALESCE(avatar_url, :avatar_url) WHERE id = :id');
            $update->execute([
                ':avatar_url' => $safeAvatar,
                ':id' => $userId,
            ]);
        }
    }

    if ($userId <= 0) {
        $stmt = $pdo->prepare(
            'INSERT INTO users (name, email, provider, provider_id, avatar_url)
             VALUES (:name, :email, :provider, :provider_id, :avatar_url)'
        );
        $stmt->execute([
            ':name' => $safeName,
            ':email' => $email,
            ':provider' => $provider,
            ':provider_id' => $providerId,
            ':avatar_url' => $safeAvatar,
        ]);
        $userId = (int)$pdo->lastInsertId();
    }

    if ($userId <= 0) {
        throw new RuntimeException('Failed to resolve user id');
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = $userId;
    session_write_close();

    header("Location: {$baseUrl}/");
    exit;
} catch (Throwable $e) {
    session_write_close();
    header("Location: {$baseUrl}/?auth_error=oauth_failed");
    exit;
}

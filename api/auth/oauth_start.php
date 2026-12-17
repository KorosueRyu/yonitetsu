<?php

declare(strict_types=1);

require_once __DIR__ . '/common.php';

$provider = strtolower(trim((string)($_GET['provider'] ?? '')));
$env = load_env_config();
$providers = get_auth_providers_status($env);
$baseUrl = get_app_base_url($env);

if (!in_array($provider, ['google', 'discord', 'x'], true)) {
    header("Location: {$baseUrl}/?auth_error=invalid_provider");
    exit;
}

if (empty($providers[$provider])) {
    header("Location: {$baseUrl}/?auth_error=provider_not_configured");
    exit;
}

start_auth_session();
$state = bin2hex(random_bytes(24));
$_SESSION['oauth_state'] = $state;
$_SESSION['oauth_provider'] = $provider;

$redirectUri = "{$baseUrl}/api/auth/oauth_callback.php";

if ($provider === 'google') {
    $params = http_build_query([
        'client_id' => $env['GOOGLE_CLIENT_ID'],
        'redirect_uri' => $redirectUri,
        'response_type' => 'code',
        'scope' => 'openid email profile',
        'state' => $state,
        'access_type' => 'online',
        'prompt' => 'select_account',
    ]);
    session_write_close();
    header("Location: https://accounts.google.com/o/oauth2/v2/auth?{$params}");
    exit;
}

if ($provider === 'discord') {
    $params = http_build_query([
        'client_id' => $env['DISCORD_CLIENT_ID'],
        'redirect_uri' => $redirectUri,
        'response_type' => 'code',
        'scope' => 'identify email',
        'state' => $state,
    ]);
    session_write_close();
    header("Location: https://discord.com/api/oauth2/authorize?{$params}");
    exit;
}

// X (Twitter) OAuth 2.0 with PKCE
$verifier = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
$challenge = rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');
$_SESSION['oauth_code_verifier'] = $verifier;

$params = http_build_query([
    'response_type' => 'code',
    'client_id' => $env['X_CLIENT_ID'],
    'redirect_uri' => $redirectUri,
    'scope' => 'users.read tweet.read',
    'state' => $state,
    'code_challenge' => $challenge,
    'code_challenge_method' => 'S256',
]);
session_write_close();
header("Location: https://twitter.com/i/oauth2/authorize?{$params}");
exit;

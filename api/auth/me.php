<?php

declare(strict_types=1);

require_once __DIR__ . '/common.php';

$env = load_env_config();
$providers = get_auth_providers_status($env);

if (!is_db_configured()) {
    json_response([
        'ok' => true,
        'mode' => 'demo',
        'user' => null,
        'csrfToken' => null,
        'providers' => $providers,
    ]);
}

try {
    $pdo = get_pdo();
    $user = get_authenticated_user($pdo);
    json_response([
        'ok' => true,
        'mode' => 'api',
        'user' => $user,
        'csrfToken' => get_csrf_token(),
        'providers' => $providers,
    ]);
} catch (Throwable $e) {
    json_response([
        'ok' => true,
        'mode' => 'demo',
        'user' => null,
        'csrfToken' => null,
        'providers' => ['email' => false, 'google' => false, 'x' => false, 'discord' => false],
    ]);
}

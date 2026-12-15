<?php

declare(strict_types=1);

require_once __DIR__ . '/common.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error' => 'Method not allowed'], 405);
}

if (!is_db_configured()) {
    json_response(['ok' => false, 'error' => 'データベースが未設定のためアカウント登録を利用できません。'], 503);
}

$input = read_json_body();
$name = trim((string)($input['name'] ?? ''));
$email = strtolower(trim((string)($input['email'] ?? '')));
$password = (string)($input['password'] ?? '');

$nameLen = function_exists('mb_strlen') ? mb_strlen($name, 'UTF-8') : strlen($name);
if ($nameLen < 1 || $nameLen > 40) {
    json_response(['ok' => false, 'error' => '表示名は1〜40文字で入力してください。'], 422);
}

if ($email === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    json_response(['ok' => false, 'error' => '有効なメールアドレスを入力してください。'], 422);
}

if (strlen($password) < 8) {
    json_response(['ok' => false, 'error' => 'パスワードは8文字以上で入力してください。'], 422);
}

try {
    $pdo = get_pdo();

    $check = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
    $check->execute([':email' => $email]);
    if ($check->fetch()) {
        json_response(['ok' => false, 'error' => 'このメールアドレスは既に登録されています。'], 409);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    $stmt = $pdo->prepare(
        'INSERT INTO users (name, email, password_hash, provider, provider_id)
         VALUES (:name, :email, :password_hash, :provider, :provider_id)'
    );
    $stmt->execute([
        ':name' => $name,
        ':email' => $email,
        ':password_hash' => $hash,
        ':provider' => 'email',
        ':provider_id' => $email,
    ]);

    $userId = (int)$pdo->lastInsertId();

    start_auth_session();
    session_regenerate_id(true);
    $_SESSION['user_id'] = $userId;

    json_response([
        'ok' => true,
        'user' => [
            'id' => (string)$userId,
            'name' => $name,
            'provider' => 'email',
            'email' => $email,
            'avatarUrl' => null,
        ],
        'csrfToken' => get_csrf_token(),
    ], 201);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error' => 'アカウント登録処理中にエラーが発生しました。'], 500);
}

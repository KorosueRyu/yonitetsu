<?php

declare(strict_types=1);

require_once __DIR__ . '/common.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error' => 'Method not allowed'], 405);
}

if (!is_db_configured()) {
    json_response(['ok' => false, 'error' => 'データベースが未設定のためログインを利用できません。'], 503);
}

$input = read_json_body();
$email = strtolower(trim((string)($input['email'] ?? '')));
$password = (string)($input['password'] ?? '');

if ($email === '' || $password === '') {
    json_response(['ok' => false, 'error' => 'メールアドレスとパスワードを入力してください。'], 422);
}

try {
    $pdo = get_pdo();
    $stmt = $pdo->prepare(
        'SELECT id, name, provider, email, avatar_url, password_hash
         FROM users
         WHERE email = :email AND provider = :provider
         LIMIT 1'
    );
    $stmt->execute([
        ':email' => $email,
        ':provider' => 'email',
    ]);
    $row = $stmt->fetch();

    if (!$row || empty($row['password_hash']) || !password_verify($password, (string)$row['password_hash'])) {
        json_response(['ok' => false, 'error' => 'メールアドレスまたはパスワードが正しくありません。'], 401);
    }

    start_auth_session();
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$row['id'];

    json_response([
        'ok' => true,
        'user' => format_user_row($row),
        'csrfToken' => get_csrf_token(),
    ]);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error' => 'ログイン処理中にエラーが発生しました。'], 500);
}

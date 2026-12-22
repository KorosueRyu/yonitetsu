<?php

declare(strict_types=1);

require_once __DIR__ . '/auth/common.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed'], 405);
}

$body = read_json_body();
$postId = trim((string)($body['postId'] ?? ''));
if (!preg_match('/^[a-zA-Z0-9_-]{1,80}$/', $postId)) {
    json_response(['error' => 'Invalid postId'], 400);
}

$title = mb_substr(trim((string)($body['title'] ?? '')), 0, 200, 'UTF-8');
$description = mb_substr(trim((string)($body['description'] ?? '')), 0, 300, 'UTF-8');
$postType = ($body['postType'] ?? '') === 'sanjitsu' ? 'sanjitsu' : 'deck';
$force = !empty($body['force']);
$imageDataUrl = trim((string)($body['imageDataUrl'] ?? ''));

$ogpDir = dirname(__DIR__) . '/ogp';
$metaDir = __DIR__ . '/ogp_meta';

if (!is_dir($ogpDir) && !mkdir($ogpDir, 0755, true) && !is_dir($ogpDir)) {
    json_response(['error' => 'Failed to create OGP directory'], 500);
}
if (!is_dir($metaDir) && !mkdir($metaDir, 0755, true) && !is_dir($metaDir)) {
    json_response(['error' => 'Failed to create OGP metadata directory'], 500);
}

$pngPath = $ogpDir . '/' . $postId . '.png';
$metaPath = $metaDir . '/' . $postId . '.json';

if ($imageDataUrl !== '') {
    if (!preg_match('/^data:image\/png;base64,([A-Za-z0-9+\/=]+)$/', $imageDataUrl, $matches)) {
        json_response(['error' => 'Invalid PNG data URL'], 400);
    }
    $binary = base64_decode($matches[1], true);
    if ($binary === false || strlen($binary) > 5 * 1024 * 1024 || substr($binary, 0, 8) !== "\x89PNG\r\n\x1a\n") {
        json_response(['error' => 'Invalid PNG binary'], 400);
    }
    if ($force || !is_file($pngPath)) {
        $tmpPng = $pngPath . '.tmp.' . bin2hex(random_bytes(4));
        if (file_put_contents($tmpPng, $binary) === false || !rename($tmpPng, $pngPath)) {
            @unlink($tmpPng);
            json_response(['error' => 'Failed to save PNG'], 500);
        }
    }
}

$hasImage = is_file($pngPath);
if ($force || !is_file($metaPath)) {
    $metaPayload = [
        'postId' => $postId,
        'postType' => $postType,
        'title' => $title,
        'description' => $description,
        'hasImage' => $hasImage,
        'updatedAt' => gmdate('c'),
    ];
    $encoded = json_encode($metaPayload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if ($encoded !== false) {
        $tmpMeta = $metaPath . '.tmp.' . bin2hex(random_bytes(4));
        if (file_put_contents($tmpMeta, $encoded) === false || !rename($tmpMeta, $metaPath)) {
            @unlink($tmpMeta);
            json_response(['error' => 'Failed to save OGP metadata'], 500);
        }
    }
}

json_response([
    'ok' => true,
    'imageUrl' => $hasImage ? '/ogp/' . $postId . '.png' : null,
]);

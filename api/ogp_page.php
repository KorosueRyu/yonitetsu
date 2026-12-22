<?php

declare(strict_types=1);

$indexHtmlPath = dirname(__DIR__) . '/index.html';
if (!is_file($indexHtmlPath)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'index.html not found';
    exit;
}

$html = file_get_contents($indexHtmlPath);
if ($html === false) {
    http_response_code(500);
    exit;
}

header('Content-Type: text/html; charset=utf-8');

$id = isset($_GET['id']) ? trim((string)$_GET['id']) : '';
if (!preg_match('/^[a-zA-Z0-9_-]{1,80}$/', $id)) {
    echo $html;
    exit;
}

$metaPath = __DIR__ . '/ogp_meta/' . $id . '.json';
$pngPath = dirname(__DIR__) . '/ogp/' . $id . '.png';

$meta = null;
if (is_file($metaPath)) {
    $raw = file_get_contents($metaPath);
    if ($raw !== false) {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            $meta = $decoded;
        }
    }
}

$hasPng = is_file($pngPath);
if ($meta === null && !$hasPng) {
    echo $html;
    exit;
}

$isHttps =
    (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
    (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443) ||
    (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
$scheme = $isHttps ? 'https' : 'http';
$host = $_SERVER['HTTP_HOST'] ?? 'localhost';
$origin = $scheme . '://' . $host;

$baseTitle = trim((string)($meta['title'] ?? ''));
$fullTitle = $baseTitle !== ''
    ? $baseTitle . '｜ふるよに徹底攻略'
    : 'ふるよに徹底攻略｜桜降る代に決闘を 非公式攻略図鑑';
$description = trim((string)($meta['description'] ?? ''));
if ($description === '') {
    $description = '桜降る代に決闘を（ふるよに）の非公式攻略図鑑・眼前構築・三拾一捨共有サイト';
}

$pageUrl = $origin . '/build/' . rawurlencode($id);
$e = static fn(string $v): string => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');

$metaTags = [
    '<meta property="og:type" content="article" />',
    '<meta property="og:site_name" content="ふるよに徹底攻略" />',
    '<meta property="og:title" content="' . $e($fullTitle) . '" />',
    '<meta property="og:description" content="' . $e($description) . '" />',
    '<meta property="og:url" content="' . $e($pageUrl) . '" />',
];

if ($hasPng) {
    $mtime = filemtime($pngPath);
    $imageUrl = $origin . '/ogp/' . rawurlencode($id) . '.png' . ($mtime !== false ? '?v=' . $mtime : '');
    $metaTags[] = '<meta property="og:image" content="' . $e($imageUrl) . '" />';
    $metaTags[] = '<meta property="og:image:width" content="2480" />';
    $metaTags[] = '<meta property="og:image:height" content="1432" />';
    $metaTags[] = '<meta name="twitter:card" content="summary_large_image" />';
} else {
    $metaTags[] = '<meta name="twitter:card" content="summary" />';
}

$html = preg_replace(
    '/<title>.*?<\/title>/is',
    '<title>' . $e($fullTitle) . '</title>',
    $html,
    1
) ?? $html;

$injection = "  " . implode("\n  ", $metaTags) . "\n</head>";
$html = preg_replace('/<\/head>/i', $injection, $html, 1) ?? $html;

echo $html;

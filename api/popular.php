<?php

declare(strict_types=1);

require_once __DIR__ . '/auth/common.php';

if (!is_db_configured()) {
    json_response([
        'ok' => true,
        'source' => 'unconfigured',
        'items' => [],
    ]);
}

function ensure_page_views_table(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS page_views (
            item_type ENUM(\'card\', \'megami\') NOT NULL,
            item_slug VARCHAR(96) NOT NULL,
            view_count BIGINT UNSIGNED NOT NULL DEFAULT 1,
            last_viewed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (item_type, item_slug),
            INDEX idx_pv_count (view_count DESC, last_viewed_at DESC)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );
}

try {
    $pdo = get_pdo();
    ensure_page_views_table($pdo);

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = read_json_body();
        $itemType = trim((string)($input['itemType'] ?? ''));
        $slug = trim((string)($input['slug'] ?? ''));

        if (!in_array($itemType, ['card', 'megami'], true)) {
            json_response(['ok' => false, 'error' => 'Invalid itemType'], 422);
        }
        if ($slug === '' || strlen($slug) > 96 || !preg_match('/^[a-zA-Z0-9_-]+$/', $slug)) {
            json_response(['ok' => false, 'error' => 'Invalid slug'], 422);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO page_views (item_type, item_slug, view_count)
             VALUES (:item_type, :item_slug, 1)
             ON DUPLICATE KEY UPDATE view_count = view_count + 1, last_viewed_at = CURRENT_TIMESTAMP'
        );
        $stmt->execute([
            ':item_type' => $itemType,
            ':item_slug' => $slug,
        ]);

        json_response(['ok' => true]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $limit = max(1, min(20, (int)($_GET['limit'] ?? 5)));
        $stmt = $pdo->query(
            "SELECT item_type AS itemType, item_slug AS slug, view_count AS viewCount
             FROM page_views
             ORDER BY view_count DESC, last_viewed_at DESC
             LIMIT {$limit}"
        );
        $rows = $stmt->fetchAll();
        $items = array_map(static function (array $r): array {
            return [
                'itemType' => (string)$r['itemType'],
                'slug' => (string)$r['slug'],
                'viewCount' => (int)$r['viewCount'],
            ];
        }, $rows);

        json_response([
            'ok' => true,
            'source' => 'mysql',
            'items' => $items,
        ]);
    }

    json_response(['ok' => false, 'error' => 'Method not allowed'], 405);
} catch (Throwable $e) {
    json_response([
        'ok' => false,
        'source' => 'error',
        'items' => [],
    ], 500);
}

<?php

declare(strict_types=1);

require_once __DIR__ . '/auth/common.php';

if (!is_db_configured()) {
    json_response([
        'ok' => true,
        'source' => 'unconfigured',
    ]);
}

function ensure_community_tables(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS community_posts (
            id VARCHAR(64) PRIMARY KEY,
            user_id VARCHAR(64) NOT NULL,
            author_name VARCHAR(64) NOT NULL,
            post_type ENUM(\'deck\', \'sanjitsu\') NOT NULL,
            format ENUM(\'kigen\', \'kanzen\', \'koten\') NOT NULL,
            season_code VARCHAR(64) NOT NULL,
            title VARCHAR(200) NOT NULL,
            body TEXT NOT NULL,
            self_variants JSON NOT NULL,
            opponent_variants JSON NOT NULL,
            deck_json JSON NULL,
            variations_json JSON NULL,
            sanjitsu_json JSON NULL,
            style_tags JSON NULL,
            references_json JSON NULL,
            forked_from_id VARCHAR(64) NULL,
            created_at DATE NOT NULL,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_cp_type_created (post_type, created_at DESC),
            INDEX idx_cp_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS community_post_comments (
            id VARCHAR(64) PRIMARY KEY,
            post_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            author_name VARCHAR(64) NOT NULL,
            body TEXT NOT NULL,
            created_at VARCHAR(32) NOT NULL,
            INDEX idx_cpc_post (post_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS community_post_ratings (
            post_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            PRIMARY KEY (post_id, user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS community_post_bookmarks (
            post_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            PRIMARY KEY (post_id, user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS community_articles (
            id VARCHAR(64) PRIMARY KEY,
            user_id VARCHAR(64) NOT NULL,
            author_name VARCHAR(64) NOT NULL,
            category VARCHAR(32) NOT NULL,
            format ENUM(\'kigen\', \'kanzen\', \'koten\') NOT NULL,
            season_code VARCHAR(64) NOT NULL,
            title VARCHAR(200) NOT NULL,
            body_html MEDIUMTEXT NOT NULL,
            related_variants JSON NOT NULL,
            references_json JSON NULL,
            created_at DATE NOT NULL,
            updated_at DATE NULL,
            INDEX idx_ca_created (created_at DESC),
            INDEX idx_ca_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS community_article_comments (
            id VARCHAR(64) PRIMARY KEY,
            article_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            author_name VARCHAR(64) NOT NULL,
            body TEXT NOT NULL,
            created_at VARCHAR(32) NOT NULL,
            INDEX idx_cac_article (article_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS community_article_ratings (
            article_id VARCHAR(64) NOT NULL,
            user_id VARCHAR(64) NOT NULL,
            PRIMARY KEY (article_id, user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    if (!$pdo->query("SHOW COLUMNS FROM community_posts LIKE 'references_json'")->fetch()) {
        $pdo->exec('ALTER TABLE community_posts ADD COLUMN references_json JSON NULL AFTER style_tags');
    }
    if (!$pdo->query("SHOW COLUMNS FROM community_articles LIKE 'references_json'")->fetch()) {
        $pdo->exec('ALTER TABLE community_articles ADD COLUMN references_json JSON NULL AFTER related_variants');
    }
}

function is_valid_id(string $id): bool
{
    return (bool)preg_match('/^[a-zA-Z0-9_-]{1,64}$/', $id);
}

function decode_json_col(?string $raw, mixed $fallback): mixed
{
    if ($raw === null || $raw === '') {
        return $fallback;
    }
    $decoded = json_decode($raw, true);
    return json_last_error() === JSON_ERROR_NONE ? $decoded : $fallback;
}

try {
    $pdo = get_pdo();
    ensure_community_tables($pdo);

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $user = get_authenticated_user($pdo);

        $ratingCounts = [];
        foreach ($pdo->query('SELECT post_id, COUNT(*) AS cnt FROM community_post_ratings GROUP BY post_id')->fetchAll() as $r) {
            $ratingCounts[(string)$r['post_id']] = (int)$r['cnt'];
        }

        $postRows = $pdo->query(
            'SELECT id, user_id, author_name, post_type, format, season_code, title, body,
                    self_variants, opponent_variants, deck_json, variations_json, sanjitsu_json,
                    style_tags, references_json, forked_from_id, created_at
             FROM community_posts
             ORDER BY created_at DESC, updated_at DESC'
        )->fetchAll();

        $posts = array_map(static function (array $r) use ($ratingCounts): array {
            $id = (string)$r['id'];
            $item = [
                'id' => $id,
                'userId' => (string)$r['user_id'],
                'authorName' => (string)$r['author_name'],
                'postType' => (string)$r['post_type'],
                'format' => (string)$r['format'],
                'seasonCode' => (string)$r['season_code'],
                'title' => (string)$r['title'],
                'body' => (string)$r['body'],
                'selfVariants' => decode_json_col($r['self_variants'], []),
                'opponentVariants' => decode_json_col($r['opponent_variants'], []),
                'deck' => decode_json_col($r['deck_json'], null),
                'variations' => decode_json_col($r['variations_json'], []),
                'sanjitsu' => decode_json_col($r['sanjitsu_json'], null),
                'styleTags' => decode_json_col($r['style_tags'], []),
                'references' => decode_json_col($r['references_json'], []),
                'createdAt' => (string)$r['created_at'],
                'ratingCount' => $ratingCounts[$id] ?? 0,
            ];
            if ($r['forked_from_id'] !== null && $r['forked_from_id'] !== '') {
                $item['forkedFromId'] = (string)$r['forked_from_id'];
            }
            return $item;
        }, $postRows);

        $commentRows = $pdo->query(
            'SELECT id, post_id, user_id, author_name, body, created_at
             FROM community_post_comments
             ORDER BY created_at ASC'
        )->fetchAll();
        $comments = array_map(static fn(array $r): array => [
            'id' => (string)$r['id'],
            'postId' => (string)$r['post_id'],
            'userId' => (string)$r['user_id'],
            'authorName' => (string)$r['author_name'],
            'body' => (string)$r['body'],
            'createdAt' => (string)$r['created_at'],
        ], $commentRows);

        $articleRatingCounts = [];
        foreach ($pdo->query('SELECT article_id, COUNT(*) AS cnt FROM community_article_ratings GROUP BY article_id')->fetchAll() as $r) {
            $articleRatingCounts[(string)$r['article_id']] = (int)$r['cnt'];
        }

        $articleRows = $pdo->query(
            'SELECT id, user_id, author_name, category, format, season_code, title, body_html,
                    related_variants, references_json, created_at, updated_at
             FROM community_articles
             ORDER BY created_at DESC, id DESC'
        )->fetchAll();
        $articles = array_map(static function (array $r) use ($articleRatingCounts): array {
            $id = (string)$r['id'];
            $item = [
                'id' => $id,
                'userId' => (string)$r['user_id'],
                'authorName' => (string)$r['author_name'],
                'category' => (string)$r['category'],
                'format' => (string)$r['format'],
                'seasonCode' => (string)$r['season_code'],
                'title' => (string)$r['title'],
                'bodyHtml' => (string)$r['body_html'],
                'relatedVariants' => decode_json_col($r['related_variants'], []),
                'references' => decode_json_col($r['references_json'], []),
                'createdAt' => (string)$r['created_at'],
                'ratingCount' => $articleRatingCounts[$id] ?? 0,
            ];
            if ($r['updated_at'] !== null && $r['updated_at'] !== '') {
                $item['updatedAt'] = (string)$r['updated_at'];
            }
            return $item;
        }, $articleRows);

        $articleCommentRows = $pdo->query(
            'SELECT id, article_id, user_id, author_name, body, created_at
             FROM community_article_comments
             ORDER BY created_at ASC'
        )->fetchAll();
        $articleComments = array_map(static fn(array $r): array => [
            'id' => (string)$r['id'],
            'articleId' => (string)$r['article_id'],
            'userId' => (string)$r['user_id'],
            'authorName' => (string)$r['author_name'],
            'body' => (string)$r['body'],
            'createdAt' => (string)$r['created_at'],
        ], $articleCommentRows);

        $ratedPostIds = [];
        $bookmarks = [];
        $ratedArticleIds = [];
        if ($user !== null) {
            $uid = $user['id'];
            $stmt = $pdo->prepare('SELECT post_id FROM community_post_ratings WHERE user_id = :uid');
            $stmt->execute([':uid' => $uid]);
            $ratedPostIds = array_map(static fn(array $r): string => (string)$r['post_id'], $stmt->fetchAll());

            $stmt = $pdo->prepare('SELECT post_id FROM community_post_bookmarks WHERE user_id = :uid');
            $stmt->execute([':uid' => $uid]);
            $bookmarks = array_map(static fn(array $r): string => (string)$r['post_id'], $stmt->fetchAll());

            $stmt = $pdo->prepare('SELECT article_id FROM community_article_ratings WHERE user_id = :uid');
            $stmt->execute([':uid' => $uid]);
            $ratedArticleIds = array_map(static fn(array $r): string => (string)$r['article_id'], $stmt->fetchAll());
        }

        json_response([
            'ok' => true,
            'source' => 'mysql',
            'posts' => $posts,
            'comments' => $comments,
            'articles' => $articles,
            'articleComments' => $articleComments,
            'ratedPostIds' => $ratedPostIds,
            'bookmarks' => $bookmarks,
            'ratedArticleIds' => $ratedArticleIds,
        ]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(['ok' => false, 'error' => 'Method not allowed'], 405);
    }

    $user = get_authenticated_user($pdo);
    if ($user === null) {
        json_response(['ok' => false, 'error' => 'ログインが必要です。'], 401);
    }
    verify_csrf_token();

    $input = read_json_body();
    $action = trim((string)($input['action'] ?? ''));

    if ($action === 'create_post') {
        $p = is_array($input['post'] ?? null) ? $input['post'] : [];
        $id = trim((string)($p['id'] ?? ''));
        $postType = ($p['postType'] ?? '') === 'sanjitsu' ? 'sanjitsu' : 'deck';
        $format = in_array($p['format'] ?? '', ['kigen', 'kanzen', 'koten'], true) ? (string)$p['format'] : 'kanzen';
        $seasonCode = trim((string)($p['seasonCode'] ?? ''));
        $title = mb_substr(trim((string)($p['title'] ?? '')), 0, 200, 'UTF-8');
        $body = trim((string)($p['body'] ?? ''));
        $createdAt = trim((string)($p['createdAt'] ?? gmdate('Y-m-d')));

        if (!is_valid_id($id) || $title === '' || $seasonCode === '') {
            json_response(['ok' => false, 'error' => 'Invalid post payload'], 422);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO community_posts
             (id, user_id, author_name, post_type, format, season_code, title, body,
              self_variants, opponent_variants, deck_json, variations_json, sanjitsu_json,
              style_tags, references_json, forked_from_id, created_at)
             VALUES
             (:id, :user_id, :author_name, :post_type, :format, :season_code, :title, :body,
              :self_variants, :opponent_variants, :deck_json, :variations_json, :sanjitsu_json,
              :style_tags, :references_json, :forked_from_id, :created_at)'
        );
        $stmt->execute([
            ':id' => $id,
            ':user_id' => $user['id'],
            ':author_name' => $user['name'],
            ':post_type' => $postType,
            ':format' => $format,
            ':season_code' => $seasonCode,
            ':title' => $title,
            ':body' => $body,
            ':self_variants' => json_encode($p['selfVariants'] ?? [], JSON_UNESCAPED_UNICODE),
            ':opponent_variants' => json_encode($p['opponentVariants'] ?? [], JSON_UNESCAPED_UNICODE),
            ':deck_json' => isset($p['deck']) && $p['deck'] !== null ? json_encode($p['deck'], JSON_UNESCAPED_UNICODE) : null,
            ':variations_json' => json_encode($p['variations'] ?? [], JSON_UNESCAPED_UNICODE),
            ':sanjitsu_json' => isset($p['sanjitsu']) && $p['sanjitsu'] !== null ? json_encode($p['sanjitsu'], JSON_UNESCAPED_UNICODE) : null,
            ':style_tags' => json_encode($p['styleTags'] ?? [], JSON_UNESCAPED_UNICODE),
            ':references_json' => json_encode($p['references'] ?? [], JSON_UNESCAPED_UNICODE),
            ':forked_from_id' => !empty($p['forkedFromId']) ? (string)$p['forkedFromId'] : null,
            ':created_at' => $createdAt,
        ]);
        json_response(['ok' => true]);
    }

    if ($action === 'update_post') {
        $postId = trim((string)($input['postId'] ?? ''));
        $patch = is_array($input['patch'] ?? null) ? $input['patch'] : [];
        if (!is_valid_id($postId)) {
            json_response(['ok' => false, 'error' => 'Invalid postId'], 422);
        }

        $stmt = $pdo->prepare('SELECT * FROM community_posts WHERE id = :id AND user_id = :uid LIMIT 1');
        $stmt->execute([':id' => $postId, ':uid' => $user['id']]);
        $existing = $stmt->fetch();
        if (!$existing) {
            json_response(['ok' => false, 'error' => '投稿が見つからないか権限がありません'], 404);
        }

        $stmt = $pdo->prepare(
            'UPDATE community_posts SET
                post_type = :post_type,
                format = :format,
                season_code = :season_code,
                title = :title,
                body = :body,
                self_variants = :self_variants,
                opponent_variants = :opponent_variants,
                deck_json = :deck_json,
                variations_json = :variations_json,
                sanjitsu_json = :sanjitsu_json,
                style_tags = :style_tags,
                references_json = :references_json
             WHERE id = :id AND user_id = :uid'
        );
        $stmt->execute([
            ':post_type' => ($patch['postType'] ?? $existing['post_type']) === 'sanjitsu' ? 'sanjitsu' : 'deck',
            ':format' => in_array($patch['format'] ?? '', ['kigen', 'kanzen', 'koten'], true) ? (string)$patch['format'] : (string)$existing['format'],
            ':season_code' => (string)($patch['seasonCode'] ?? $existing['season_code']),
            ':title' => mb_substr(trim((string)($patch['title'] ?? $existing['title'])), 0, 200, 'UTF-8'),
            ':body' => (string)($patch['body'] ?? $existing['body']),
            ':self_variants' => array_key_exists('selfVariants', $patch) ? json_encode($patch['selfVariants'], JSON_UNESCAPED_UNICODE) : $existing['self_variants'],
            ':opponent_variants' => array_key_exists('opponentVariants', $patch) ? json_encode($patch['opponentVariants'], JSON_UNESCAPED_UNICODE) : $existing['opponent_variants'],
            ':deck_json' => array_key_exists('deck', $patch) ? ($patch['deck'] !== null ? json_encode($patch['deck'], JSON_UNESCAPED_UNICODE) : null) : $existing['deck_json'],
            ':variations_json' => array_key_exists('variations', $patch) ? json_encode($patch['variations'], JSON_UNESCAPED_UNICODE) : $existing['variations_json'],
            ':sanjitsu_json' => array_key_exists('sanjitsu', $patch) ? ($patch['sanjitsu'] !== null ? json_encode($patch['sanjitsu'], JSON_UNESCAPED_UNICODE) : null) : $existing['sanjitsu_json'],
            ':style_tags' => array_key_exists('styleTags', $patch) ? json_encode($patch['styleTags'], JSON_UNESCAPED_UNICODE) : $existing['style_tags'],
            ':references_json' => array_key_exists('references', $patch) ? json_encode($patch['references'], JSON_UNESCAPED_UNICODE) : $existing['references_json'],
            ':id' => $postId,
            ':uid' => $user['id'],
        ]);
        json_response(['ok' => true]);
    }

    if ($action === 'attach_deck_to_sanjitsu') {
        $sanjitsuPostId = trim((string)($input['sanjitsuPostId'] ?? ''));
        $variantA = trim((string)($input['variantA'] ?? ''));
        $variantB = trim((string)($input['variantB'] ?? ''));
        $deckPostId = trim((string)($input['deckPostId'] ?? ''));
        if (!is_valid_id($sanjitsuPostId) || !is_valid_id($deckPostId) || $variantA === '' || $variantB === '') {
            json_response(['ok' => false, 'error' => 'Invalid payload'], 422);
        }

        $stmt = $pdo->prepare('SELECT sanjitsu_json FROM community_posts WHERE id = :id AND user_id = :uid AND post_type = \'sanjitsu\' LIMIT 1');
        $stmt->execute([':id' => $sanjitsuPostId, ':uid' => $user['id']]);
        $row = $stmt->fetch();
        if (!$row || !$row['sanjitsu_json']) {
            json_response(['ok' => false, 'error' => 'Not found'], 404);
        }
        $sanjitsu = decode_json_col((string)$row['sanjitsu_json'], null);
        if (!is_array($sanjitsu) || !is_array($sanjitsu['pairLinks'] ?? null)) {
            json_response(['ok' => false, 'error' => 'Invalid sanjitsu data'], 422);
        }
        $pair = [$variantA, $variantB];
        sort($pair, SORT_STRING);
        $pairKey = implode('--', $pair);
        foreach ($sanjitsu['pairLinks'] as &$link) {
            if (($link['pairKey'] ?? '') !== $pairKey) continue;
            $existingIds = is_array($link['postIds'] ?? null) ? $link['postIds'] : [];
            if (!empty($link['postId']) && !in_array($link['postId'], $existingIds, true)) {
                array_unshift($existingIds, $link['postId']);
            }
            if (!in_array($deckPostId, $existingIds, true)) {
                $existingIds[] = $deckPostId;
            }
            $link['postIds'] = $existingIds;
            $link['postId'] = $existingIds[0] ?? null;
        }
        unset($link);

        $upd = $pdo->prepare('UPDATE community_posts SET sanjitsu_json = :sj WHERE id = :id AND user_id = :uid');
        $upd->execute([
            ':sj' => json_encode($sanjitsu, JSON_UNESCAPED_UNICODE),
            ':id' => $sanjitsuPostId,
            ':uid' => $user['id'],
        ]);
        json_response(['ok' => true]);
    }

    if ($action === 'add_comment') {
        $c = is_array($input['comment'] ?? null) ? $input['comment'] : [];
        $id = trim((string)($c['id'] ?? ''));
        $postId = trim((string)($c['postId'] ?? ''));
        $body = trim((string)($c['body'] ?? ''));
        $createdAt = trim((string)($c['createdAt'] ?? gmdate('Y-m-d H:i')));
        if (!is_valid_id($id) || !is_valid_id($postId) || $body === '') {
            json_response(['ok' => false, 'error' => 'Invalid comment'], 422);
        }
        $stmt = $pdo->prepare(
            'INSERT INTO community_post_comments (id, post_id, user_id, author_name, body, created_at)
             VALUES (:id, :post_id, :uid, :author_name, :body, :created_at)'
        );
        $stmt->execute([
            ':id' => $id,
            ':post_id' => $postId,
            ':uid' => $user['id'],
            ':author_name' => $user['name'],
            ':body' => $body,
            ':created_at' => $createdAt,
        ]);
        json_response(['ok' => true]);
    }

    if ($action === 'toggle_bookmark') {
        $postId = trim((string)($input['postId'] ?? ''));
        if (!is_valid_id($postId)) {
            json_response(['ok' => false, 'error' => 'Invalid postId'], 422);
        }
        $stmt = $pdo->prepare('SELECT 1 FROM community_post_bookmarks WHERE post_id = :pid AND user_id = :uid');
        $stmt->execute([':pid' => $postId, ':uid' => $user['id']]);
        if ($stmt->fetch()) {
            $del = $pdo->prepare('DELETE FROM community_post_bookmarks WHERE post_id = :pid AND user_id = :uid');
            $del->execute([':pid' => $postId, ':uid' => $user['id']]);
        } else {
            $ins = $pdo->prepare('INSERT IGNORE INTO community_post_bookmarks (post_id, user_id) VALUES (:pid, :uid)');
            $ins->execute([':pid' => $postId, ':uid' => $user['id']]);
        }
        json_response(['ok' => true]);
    }

    if ($action === 'toggle_rating') {
        $postId = trim((string)($input['postId'] ?? ''));
        if (!is_valid_id($postId)) {
            json_response(['ok' => false, 'error' => 'Invalid postId'], 422);
        }
        $stmt = $pdo->prepare('SELECT 1 FROM community_post_ratings WHERE post_id = :pid AND user_id = :uid');
        $stmt->execute([':pid' => $postId, ':uid' => $user['id']]);
        if ($stmt->fetch()) {
            $del = $pdo->prepare('DELETE FROM community_post_ratings WHERE post_id = :pid AND user_id = :uid');
            $del->execute([':pid' => $postId, ':uid' => $user['id']]);
        } else {
            $ins = $pdo->prepare('INSERT IGNORE INTO community_post_ratings (post_id, user_id) VALUES (:pid, :uid)');
            $ins->execute([':pid' => $postId, ':uid' => $user['id']]);
        }
        json_response(['ok' => true]);
    }

    if ($action === 'create_article') {
        $a = is_array($input['article'] ?? null) ? $input['article'] : [];
        $id = trim((string)($a['id'] ?? ''));
        $category = trim((string)($a['category'] ?? 'strategy'));
        $format = in_array($a['format'] ?? '', ['kigen', 'kanzen', 'koten'], true) ? (string)$a['format'] : 'kanzen';
        $seasonCode = trim((string)($a['seasonCode'] ?? ''));
        $title = mb_substr(trim((string)($a['title'] ?? '')), 0, 200, 'UTF-8');
        $bodyHtml = (string)($a['bodyHtml'] ?? '');
        $createdAt = trim((string)($a['createdAt'] ?? gmdate('Y-m-d')));
        if (!is_valid_id($id) || $title === '' || $seasonCode === '') {
            json_response(['ok' => false, 'error' => 'Invalid article'], 422);
        }
        $stmt = $pdo->prepare(
            'INSERT INTO community_articles
             (id, user_id, author_name, category, format, season_code, title, body_html, related_variants, references_json, created_at)
             VALUES
             (:id, :uid, :author_name, :category, :format, :season_code, :title, :body_html, :related_variants, :references_json, :created_at)'
        );
        $stmt->execute([
            ':id' => $id,
            ':uid' => $user['id'],
            ':author_name' => $user['name'],
            ':category' => $category,
            ':format' => $format,
            ':season_code' => $seasonCode,
            ':title' => $title,
            ':body_html' => $bodyHtml,
            ':related_variants' => json_encode($a['relatedVariants'] ?? [], JSON_UNESCAPED_UNICODE),
            ':references_json' => json_encode($a['references'] ?? [], JSON_UNESCAPED_UNICODE),
            ':created_at' => $createdAt,
        ]);
        json_response(['ok' => true]);
    }

    if ($action === 'update_article') {
        $articleId = trim((string)($input['articleId'] ?? ''));
        $patch = is_array($input['patch'] ?? null) ? $input['patch'] : [];
        if (!is_valid_id($articleId)) {
            json_response(['ok' => false, 'error' => 'Invalid articleId'], 422);
        }
        $stmt = $pdo->prepare('SELECT * FROM community_articles WHERE id = :id AND user_id = :uid LIMIT 1');
        $stmt->execute([':id' => $articleId, ':uid' => $user['id']]);
        $existing = $stmt->fetch();
        if (!$existing) {
            json_response(['ok' => false, 'error' => '記事が見つからないか権限がありません'], 404);
        }
        $stmt = $pdo->prepare(
            'UPDATE community_articles SET
                category = :category,
                format = :format,
                season_code = :season_code,
                title = :title,
                body_html = :body_html,
                related_variants = :related_variants,
                references_json = :references_json,
                updated_at = :updated_at
             WHERE id = :id AND user_id = :uid'
        );
        $stmt->execute([
            ':category' => (string)($patch['category'] ?? $existing['category']),
            ':format' => in_array($patch['format'] ?? '', ['kigen', 'kanzen', 'koten'], true) ? (string)$patch['format'] : (string)$existing['format'],
            ':season_code' => (string)($patch['seasonCode'] ?? $existing['season_code']),
            ':title' => mb_substr(trim((string)($patch['title'] ?? $existing['title'])), 0, 200, 'UTF-8'),
            ':body_html' => (string)($patch['bodyHtml'] ?? $existing['body_html']),
            ':related_variants' => array_key_exists('relatedVariants', $patch) ? json_encode($patch['relatedVariants'], JSON_UNESCAPED_UNICODE) : $existing['related_variants'],
            ':references_json' => array_key_exists('references', $patch) ? json_encode($patch['references'], JSON_UNESCAPED_UNICODE) : $existing['references_json'],
            ':updated_at' => gmdate('Y-m-d'),
            ':id' => $articleId,
            ':uid' => $user['id'],
        ]);
        json_response(['ok' => true]);
    }

    if ($action === 'delete_article') {
        $articleId = trim((string)($input['articleId'] ?? ''));
        if (!is_valid_id($articleId)) {
            json_response(['ok' => false, 'error' => 'Invalid articleId'], 422);
        }
        $stmt = $pdo->prepare('DELETE FROM community_articles WHERE id = :id AND user_id = :uid');
        $stmt->execute([':id' => $articleId, ':uid' => $user['id']]);
        if ($stmt->rowCount() > 0) {
            $pdo->prepare('DELETE FROM community_article_comments WHERE article_id = :id')->execute([':id' => $articleId]);
            $pdo->prepare('DELETE FROM community_article_ratings WHERE article_id = :id')->execute([':id' => $articleId]);
        }
        json_response(['ok' => true]);
    }

    if ($action === 'add_article_comment') {
        $c = is_array($input['comment'] ?? null) ? $input['comment'] : [];
        $id = trim((string)($c['id'] ?? ''));
        $articleId = trim((string)($c['articleId'] ?? ''));
        $body = trim((string)($c['body'] ?? ''));
        $createdAt = trim((string)($c['createdAt'] ?? gmdate('Y-m-d H:i')));
        if (!is_valid_id($id) || !is_valid_id($articleId) || $body === '') {
            json_response(['ok' => false, 'error' => 'Invalid comment'], 422);
        }
        $stmt = $pdo->prepare(
            'INSERT INTO community_article_comments (id, article_id, user_id, author_name, body, created_at)
             VALUES (:id, :article_id, :uid, :author_name, :body, :created_at)'
        );
        $stmt->execute([
            ':id' => $id,
            ':article_id' => $articleId,
            ':uid' => $user['id'],
            ':author_name' => $user['name'],
            ':body' => $body,
            ':created_at' => $createdAt,
        ]);
        json_response(['ok' => true]);
    }

    if ($action === 'toggle_article_rating') {
        $articleId = trim((string)($input['articleId'] ?? ''));
        if (!is_valid_id($articleId)) {
            json_response(['ok' => false, 'error' => 'Invalid articleId'], 422);
        }
        $stmt = $pdo->prepare('SELECT 1 FROM community_article_ratings WHERE article_id = :aid AND user_id = :uid');
        $stmt->execute([':aid' => $articleId, ':uid' => $user['id']]);
        if ($stmt->fetch()) {
            $del = $pdo->prepare('DELETE FROM community_article_ratings WHERE article_id = :aid AND user_id = :uid');
            $del->execute([':aid' => $articleId, ':uid' => $user['id']]);
        } else {
            $ins = $pdo->prepare('INSERT IGNORE INTO community_article_ratings (article_id, user_id) VALUES (:aid, :uid)');
            $ins->execute([':aid' => $articleId, ':uid' => $user['id']]);
        }
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Unknown action'], 400);
} catch (Throwable $e) {
    json_response(['ok' => false, 'error' => 'Server error'], 500);
}

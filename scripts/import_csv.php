<?php

declare(strict_types=1);

/**
 * data/csv/*.csv を読み込み、MySQL データベースへ投入する CLI スクリプト。
 * 使い方: php scripts/import_csv.php
 */

require_once dirname(__DIR__) . '/api/db.php';

$csvDir = dirname(__DIR__) . '/data/csv';

/**
 * @return array<int, array<string, string>>
 */
function read_csv_assoc(string $path): array
{
    if (!is_file($path)) {
        throw new RuntimeException("CSV file not found: {$path}");
    }
    $raw = file_get_contents($path);
    if ($raw === false) {
        throw new RuntimeException("Failed to open CSV: {$path}");
    }

    // UTF-8 BOM を除去
    if (substr($raw, 0, 3) === "\xEF\xBB\xBF") {
        $raw = substr($raw, 3);
    }

    // UTF-8 でない場合（Excel が Shift-JIS/CP932 で保存した場合）は自動変換
    if (function_exists('mb_check_encoding') && !mb_check_encoding($raw, 'UTF-8')) {
        $raw = mb_convert_encoding($raw, 'UTF-8', 'CP932');
    }

    $firstLine = strtok($raw, "\r\n") ?: '';
    $delim = (strpos($firstLine, ',') === false && strpos($firstLine, "\t") !== false) ? "\t" : ',';

    $handle = fopen('php://temp', 'r+b');
    if ($handle === false) {
        throw new RuntimeException("Failed to open temp stream for CSV: {$path}");
    }
    fwrite($handle, $raw);
    rewind($handle);

    $headers = fgetcsv($handle, 0, $delim, '"', '\\');
    if ($headers === false) {
        fclose($handle);
        return [];
    }
    $headers = array_map(static fn($h) => trim((string)$h), $headers);

    $rows = [];
    while (($data = fgetcsv($handle, 0, $delim, '"', '\\')) !== false) {
        if (count($data) === 1 && trim((string)$data[0]) === '') {
            continue;
        }
        $row = [];
        foreach ($headers as $idx => $key) {
            $row[$key] = isset($data[$idx]) ? (string)$data[$idx] : '';
        }
        $rows[] = $row;
    }
    fclose($handle);
    return $rows;
}

function null_str(string $v): ?string
{
    $t = trim($v);
    return $t === '' ? null : $t;
}

function null_int(string $v): ?int
{
    $t = trim($v);
    if ($t === '' || !preg_match('/^-?\d+$/', $t)) {
        return null;
    }
    return (int)$t;
}

function normalize_card_type(string $v): string
{
    $t = trim($v);
    $map = [
        'attack' => 'attack',
        '攻撃' => 'attack',
        'action' => 'action',
        '行動' => 'action',
        'grant' => 'grant',
        '付与' => 'grant',
        'variable' => 'variable',
        '不定' => 'variable',
        'other' => 'other',
        'その他' => 'other',
    ];
    return $map[$t] ?? 'other';
}

function normalize_subtypes(string $v): string
{
    $t = trim($v);
    if ($t === '' || $t === '0' || $t === '#N/A') {
        return '[]';
    }
    $map = [
        '全力' => 'full_power',
        '対応' => 'reaction',
        '設置' => 'setup',
        '対応不可' => 'unblockable',
        '終端' => 'terminal',
        '不定' => 'variable',
    ];
    $items = [];
    foreach (explode('|', $t) as $part) {
        $p = trim($part);
        if ($p === '' || $p === '0' || $p === '#N/A') {
            continue;
        }
        $items[] = $map[$p] ?? $p;
    }
    return json_encode(array_values(array_unique($items)), JSON_UNESCAPED_UNICODE);
}

function bool_int(string $v): int
{
    $t = strtolower(trim($v));
    return ($t === '1' || $t === 'true') ? 1 : 0;
}

function parse_ranges(?string $rangesVal, ?string $minVal, ?string $maxVal): array
{
    $raw = trim((string)$rangesVal);
    $nums = [];
    if ($raw !== '' && $raw !== '#N/A' && $raw !== '-') {
        $parts = preg_split('/[,|、\s]+/u', $raw) ?: [];
        foreach ($parts as $part) {
            $p = trim($part);
            if ($p === '') {
                continue;
            }
            if (preg_match('/^(-?\d+)\s*[-〜~]\s*(-?\d+)$/u', $p, $m)) {
                $lo = min((int)$m[1], (int)$m[2]);
                $hi = max((int)$m[1], (int)$m[2]);
                for ($n = $lo; $n <= $hi; $n++) {
                    $nums[$n] = true;
                }
            } elseif (preg_match('/^-?\d+$/', $p)) {
                $nums[(int)$p] = true;
            }
        }
    } else {
        $rMin = null_int((string)$minVal);
        $rMax = null_int((string)$maxVal);
        if ($rMin !== null && $rMax !== null) {
            for ($n = min($rMin, $rMax); $n <= max($rMin, $rMax); $n++) {
                $nums[$n] = true;
            }
        } elseif ($rMin !== null) {
            $nums[$rMin] = true;
        } elseif ($rMax !== null) {
            $nums[$rMax] = true;
        }
    }
    $list = array_keys($nums);
    sort($list, SORT_NUMERIC);
    return $list;
}

function pipe_to_json(string $v): string
{
    $t = trim($v);
    if ($t === '') {
        return '[]';
    }
    $items = array_values(array_filter(array_map('trim', explode('|', $t)), static fn($s) => $s !== ''));
    return json_encode($items, JSON_UNESCAPED_UNICODE);
}

$pdo = get_pdo();

// スキーマ自動マイグレーション（DDLは暗黙コミットを伴うためトランザクション開始前に実行）
$vtCol = $pdo->query("SHOW COLUMNS FROM megami_variants LIKE 'variant_type'")->fetch();
$vtType = (string)($vtCol['Type'] ?? '');
if (strpos($vtType, 'origin1') === false) {
    $pdo->exec("ALTER TABLE megami_variants MODIFY COLUMN variant_type ENUM('origin', 'origin1', 'origin2', 'origin3', 'another1', 'another2', 'another3') NOT NULL DEFAULT 'origin'");
}

$tagCols = $pdo->query('SHOW COLUMNS FROM tags')->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('parent_code', $tagCols, true)) {
    $pdo->exec('ALTER TABLE tags ADD COLUMN parent_code VARCHAR(64) NULL AFTER code, ADD INDEX idx_tags_parent (parent_code)');
}
if (in_array('row_group', $tagCols, true)) {
    $pdo->exec('ALTER TABLE tags DROP COLUMN row_group');
}
if (in_array('group_code', $tagCols, true)) {
    $pdo->exec('ALTER TABLE tags DROP COLUMN group_code');
}
if (in_array('group_name', $tagCols, true)) {
    $pdo->exec('ALTER TABLE tags DROP COLUMN group_name');
}
$catCol = $pdo->query("SHOW COLUMNS FROM tags LIKE 'category'")->fetch();
$catType = (string)($catCol['Type'] ?? '');
if (
    strpos($catType, 'reaction_ability') !== false ||
    strpos($catType, 'defense_ability') !== false ||
    strpos($catType, 'unique') === false ||
    strpos($catType, 'style') === false
) {
    if (strpos($catType, 'reaction_ability') !== false || strpos($catType, 'defense_ability') !== false) {
        $pdo->exec("UPDATE tags SET category = 'effect' WHERE category IN ('reaction_ability', 'defense_ability')");
    }
    $pdo->exec("ALTER TABLE tags MODIFY COLUMN category ENUM('condition', 'effect', 'after_attack', 'property', 'unique', 'style') NOT NULL");
}

$cardCols = $pdo->query('SHOW COLUMNS FROM cards')->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('ranges', $cardCols, true)) {
    $pdo->exec('ALTER TABLE cards ADD COLUMN ranges JSON NULL AFTER subtypes');
}
$kindCol = $pdo->query("SHOW COLUMNS FROM cards LIKE 'kind'")->fetch();
$kindType = (string)($kindCol['Type'] ?? '');
if (strpos($kindType, 'object') === false) {
    $pdo->exec("ALTER TABLE cards MODIFY COLUMN kind ENUM('normal', 'trump', 'other', 'object') NOT NULL");
}

$pdo->exec("CREATE TABLE IF NOT EXISTS card_version_modes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  card_version_id BIGINT UNSIGNED NOT NULL,
  mode VARCHAR(32) NOT NULL,
  mode_label VARCHAR(64) NOT NULL,
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  card_type ENUM('attack', 'action', 'grant', 'variable', 'other') NULL,
  subtypes JSON NULL,
  ranges JSON NULL,
  range_min TINYINT NULL,
  range_max TINYINT NULL,
  aura_damage TINYINT NULL,
  life_damage TINYINT NULL,
  charge_cost TINYINT NULL,
  effect_text TEXT NOT NULL,
  UNIQUE KEY uq_cvm_version_mode (card_version_id, mode),
  INDEX idx_cvm_version (card_version_id),
  CONSTRAINT fk_cvm_version FOREIGN KEY (card_version_id) REFERENCES cards(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

$cvtCols = $pdo->query('SHOW COLUMNS FROM card_version_tags')->fetchAll(PDO::FETCH_COLUMN);
if (!in_array('mode', $cvtCols, true)) {
    $pdo->exec("ALTER TABLE card_version_tags ADD COLUMN mode VARCHAR(32) NOT NULL DEFAULT '' AFTER tag_id, ADD INDEX idx_cvt_version_mode (card_version_id, mode)");
}

$pdo->beginTransaction();

try {
    // 1. seasons
    $stmt = $pdo->prepare(
        'INSERT INTO seasons (code, name, starts_on, is_current, is_unreleased)
         VALUES (:code, :name, :starts_on, :is_current, :is_unreleased)
         ON DUPLICATE KEY UPDATE name = VALUES(name), starts_on = VALUES(starts_on), is_current = VALUES(is_current), is_unreleased = VALUES(is_unreleased)'
    );
    foreach (read_csv_assoc("{$csvDir}/seasons.csv") as $r) {
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':code' => trim($r['code']),
            ':name' => trim($r['name']),
            ':starts_on' => trim($r['starts_on']),
            ':is_current' => bool_int($r['is_current']),
            ':is_unreleased' => bool_int($r['is_unreleased'] ?? '0'),
        ]);
    }
    $seasonIds = $pdo->query('SELECT code, id FROM seasons')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 2. megami
    $stmt = $pdo->prepare(
        'INSERT INTO megami (slug, name, sort_order, keyword_ability)
         VALUES (:slug, :name, :sort_order, :keyword_ability)
         ON DUPLICATE KEY UPDATE name = VALUES(name), sort_order = VALUES(sort_order), keyword_ability = VALUES(keyword_ability)'
    );
    foreach (read_csv_assoc("{$csvDir}/megami.csv") as $r) {
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':slug' => trim($r['slug']),
            ':name' => trim($r['name']),
            ':sort_order' => (int)$r['sort_order'],
            ':keyword_ability' => null_str($r['keyword_ability'] ?? ''),
        ]);
    }
    $megamiIds = $pdo->query('SELECT slug, id FROM megami')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 3. megami_variants
    $stmt = $pdo->prepare(
        'INSERT INTO megami_variants (megami_id, slug, variant_type, title, weapon, role_label, best_range, difficulty, set_name, pool_series, released_season_id, lore_intro, tarot_image_path, sd_image_path, status)
         VALUES (:megami_id, :slug, :variant_type, :title, :weapon, :role_label, :best_range, :difficulty, :set_name, :pool_series, :released_season_id, :lore_intro, :tarot_image_path, :sd_image_path, :status)
         ON DUPLICATE KEY UPDATE megami_id = VALUES(megami_id), variant_type = VALUES(variant_type), title = VALUES(title), weapon = VALUES(weapon), role_label = VALUES(role_label), best_range = VALUES(best_range), difficulty = VALUES(difficulty), set_name = VALUES(set_name), pool_series = VALUES(pool_series), released_season_id = VALUES(released_season_id), lore_intro = VALUES(lore_intro), tarot_image_path = VALUES(tarot_image_path), sd_image_path = VALUES(sd_image_path), status = VALUES(status)'
    );
    foreach (read_csv_assoc("{$csvDir}/megami_variants.csv") as $r) {
        $relCode = null_str($r['released_season_code'] ?? '');
        $status = trim($r['status'] ?? '');
        if ($status !== 'lore_only') {
            $status = 'active';
        }
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':megami_id' => $megamiIds[trim($r['megami_slug'])],
            ':slug' => trim($r['slug']),
            ':variant_type' => trim($r['variant_type']),
            ':title' => null_str($r['title'] ?? ''),
            ':weapon' => null_str($r['weapon'] ?? ''),
            ':role_label' => null_str($r['role_label'] ?? ''),
            ':best_range' => null_str($r['best_range'] ?? ''),
            ':difficulty' => null_str($r['difficulty'] ?? ''),
            ':set_name' => null_str($r['set_name'] ?? ''),
            ':pool_series' => trim($r['pool_series']),
            ':released_season_id' => $relCode !== null ? $seasonIds[$relCode] : null,
            ':lore_intro' => null_str($r['lore_intro'] ?? ''),
            ':tarot_image_path' => null_str($r['tarot_image_path'] ?? ''),
            ':sd_image_path' => null_str($r['sd_image_path'] ?? ''),
            ':status' => $status,
        ]);
    }
    $variantIds = $pdo->query('SELECT slug, id FROM megami_variants')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 4. cards（版統合テーブル）
    $stmt = $pdo->prepare(
        'INSERT INTO cards (
            slug, variant_id, slot, season_id, pool_series, name, reading, kind, is_extra, obtain_from,
            card_type, subtypes, ranges, range_min, range_max, aura_damage, life_damage, flare_cost,
            recharge_condition, charge_cost, effect_text, source_ref, image_path
         )
         VALUES (
            :slug, :variant_id, :slot, :season_id, :pool_series, :name, :reading, :kind, :is_extra, :obtain_from,
            :card_type, :subtypes, :ranges, :range_min, :range_max, :aura_damage, :life_damage, :flare_cost,
            :recharge_condition, :charge_cost, :effect_text, :source_ref, :image_path
         )
         ON DUPLICATE KEY UPDATE
            variant_id = VALUES(variant_id), slot = VALUES(slot), name = VALUES(name),
            reading = VALUES(reading), kind = VALUES(kind), is_extra = VALUES(is_extra),
            obtain_from = VALUES(obtain_from), card_type = VALUES(card_type), subtypes = VALUES(subtypes),
            ranges = VALUES(ranges), range_min = VALUES(range_min), range_max = VALUES(range_max), aura_damage = VALUES(aura_damage),
            life_damage = VALUES(life_damage), flare_cost = VALUES(flare_cost),
            recharge_condition = VALUES(recharge_condition), charge_cost = VALUES(charge_cost),
            effect_text = VALUES(effect_text), source_ref = VALUES(source_ref), image_path = VALUES(image_path)'
    );
    foreach (read_csv_assoc("{$csvDir}/cards.csv") as $r) {
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':slug' => trim($r['slug']),
            ':variant_id' => $variantIds[trim($r['variant_slug'])],
            ':slot' => trim($r['slot']),
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':pool_series' => trim($r['pool_series']),
            ':name' => trim($r['name']),
            ':reading' => null_str($r['reading'] ?? ''),
            ':kind' => trim($r['kind']),
            ':is_extra' => bool_int($r['is_extra'] ?? '0'),
            ':obtain_from' => null_str($r['obtain_from'] ?? ''),
            ':card_type' => normalize_card_type($r['card_type'] ?? ''),
            ':subtypes' => normalize_subtypes($r['subtypes'] ?? ''),
            ':ranges' => json_encode($ranges, JSON_UNESCAPED_UNICODE),
            ':range_min' => count($ranges) > 0 ? $ranges[0] : null,
            ':range_max' => count($ranges) > 0 ? $ranges[count($ranges) - 1] : null,
            ':aura_damage' => null_int($r['aura_damage'] ?? ''),
            ':life_damage' => null_int($r['life_damage'] ?? ''),
            ':flare_cost' => null_int($r['flare_cost'] ?? ''),
            ':recharge_condition' => null_str($r['recharge_condition'] ?? ''),
            ':charge_cost' => null_int($r['charge_cost'] ?? ''),
            ':effect_text' => trim($r['effect_text']),
            ':source_ref' => null_str($r['source_ref'] ?? ''),
            ':image_path' => null_str($r['image_path'] ?? ''),
        ]);
    }

    $cvRows = $pdo->query(
        'SELECT c.id, c.slug AS card_slug, s.code AS season_code, c.pool_series
         FROM cards c
         JOIN seasons s ON s.id = c.season_id'
    )->fetchAll();
    $versionIds = [];
    foreach ($cvRows as $cv) {
        $versionIds["{$cv['card_slug']}::{$cv['season_code']}::{$cv['pool_series']}"] = (int)$cv['id'];
    }

    // 5. card_version_modes (クリーン再投入)
    $pdo->exec('DELETE FROM card_version_modes');
    $modesPath = "{$csvDir}/card_version_modes.csv";
    if (is_file($modesPath)) {
        $stmt = $pdo->prepare(
            'INSERT INTO card_version_modes (
                card_version_id, mode, mode_label, sort_order, card_type, subtypes,
                ranges, range_min, range_max, aura_damage, life_damage, charge_cost, effect_text
             ) VALUES (
                :cv_id, :mode, :mode_label, :sort_order, :card_type, :subtypes,
                :ranges, :range_min, :range_max, :aura_damage, :life_damage, :charge_cost, :effect_text
             )'
        );
        foreach (read_csv_assoc($modesPath) as $r) {
            $key = trim($r['card_slug']) . '::' . trim($r['season_code']) . '::' . trim($r['pool_series']);
            if (!isset($versionIds[$key])) {
                continue;
            }
            $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
            $ctRaw = trim($r['card_type'] ?? '');
            $stRaw = trim($r['subtypes'] ?? '');
            $stmt->execute([
                ':cv_id' => $versionIds[$key],
                ':mode' => trim($r['mode']),
                ':mode_label' => trim($r['mode_label']),
                ':sort_order' => (int)($r['sort_order'] ?? 0),
                ':card_type' => $ctRaw !== '' ? normalize_card_type($ctRaw) : null,
                ':subtypes' => $stRaw !== '' ? normalize_subtypes($stRaw) : null,
                ':ranges' => json_encode($ranges, JSON_UNESCAPED_UNICODE),
                ':range_min' => count($ranges) > 0 ? $ranges[0] : null,
                ':range_max' => count($ranges) > 0 ? $ranges[count($ranges) - 1] : null,
                ':aura_damage' => null_int($r['aura_damage'] ?? ''),
                ':life_damage' => null_int($r['life_damage'] ?? ''),
                ':charge_cost' => null_int($r['charge_cost'] ?? ''),
                ':effect_text' => trim($r['effect_text'] ?? ''),
            ]);
        }
    }

    // 6. card_bans
    $stmt = $pdo->prepare(
        'INSERT INTO card_bans (card_slug, season_id, format, reason)
         VALUES (:card_slug, :season_id, :format, :reason)
         ON DUPLICATE KEY UPDATE reason = VALUES(reason)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_bans.csv") as $r) {
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':card_slug' => trim($r['card_slug']),
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':format' => trim($r['format']),
            ':reason' => null_str($r['reason'] ?? ''),
        ]);
    }

    // 8. tags
    $stmt = $pdo->prepare(
        'INSERT INTO tags (category, code, parent_code, name, description)
         VALUES (:category, :code, :parent_code, :name, :description)
         ON DUPLICATE KEY UPDATE category = VALUES(category), parent_code = VALUES(parent_code), name = VALUES(name), description = VALUES(description)'
    );
    foreach (read_csv_assoc("{$csvDir}/tags.csv") as $r) {
        $stmt->execute([
            ':category' => trim($r['category']),
            ':code' => trim($r['code']),
            ':parent_code' => null_str($r['parent_code'] ?? ''),
            ':name' => trim($r['name']),
            ':description' => null_str($r['description'] ?? ''),
        ]);
    }
    $tagIds = $pdo->query('SELECT code, id FROM tags')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 9. card_version_tags (クリーン再投入)
    $pdo->exec('DELETE FROM card_version_tags');
    $stmt = $pdo->prepare(
        'INSERT INTO card_version_tags (card_version_id, tag_id, mode, params, timing)
         VALUES (:cv_id, :tag_id, :mode, :params, :timing)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_version_tags.csv") as $r) {
        $key = trim($r['card_slug']) . '::' . trim($r['season_code']) . '::' . trim($r['pool_series']);
        $params = null_str($r['params_json'] ?? '');
        $stmt->execute([
            ':cv_id' => $versionIds[$key],
            ':tag_id' => $tagIds[trim($r['tag_code'])],
            ':mode' => trim($r['mode'] ?? ''),
            ':params' => $params,
            ':timing' => null_str($r['timing'] ?? ''),
        ]);
    }

    // 10. counter_overrides
    $pdo->exec('DELETE FROM counter_overrides');
    $stmt = $pdo->prepare(
        'INSERT INTO counter_overrides (attack_card_version_id, reaction_card_version_id, outcome, note)
         VALUES (:attack_id, :reaction_id, :outcome, :note)'
    );
    foreach (read_csv_assoc("{$csvDir}/counter_overrides.csv") as $r) {
        $atkKey = trim($r['attack_card_slug']) . '::' . trim($r['attack_season_code']) . '::' . trim($r['attack_pool_series']);
        $reactSlug = trim($r['reaction_card_slug'] ?? '');
        $reactId = null;
        if ($reactSlug !== '') {
            $reactKey = $reactSlug . '::' . trim($r['reaction_season_code']) . '::' . trim($r['reaction_pool_series']);
            $reactId = $versionIds[$reactKey];
        }
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':attack_id' => $versionIds[$atkKey],
            ':reaction_id' => $reactId,
            ':outcome' => trim($r['outcome']),
            ':note' => trim($r['note']),
        ]);
    }

    // 11. megami_editorials
    $stmt = $pdo->prepare(
        'INSERT INTO megami_editorials (variant_id, season_id, summary, counter_text, usage_text, win_condition, avoid_actions_json, deck_check_json, card_notes_json, status)
         VALUES (:variant_id, :season_id, :summary, :counter_text, :usage_text, :win_condition, :avoid_json, :check_json, :notes_json, :status)
         ON DUPLICATE KEY UPDATE summary = VALUES(summary), counter_text = VALUES(counter_text), usage_text = VALUES(usage_text), win_condition = VALUES(win_condition), avoid_actions_json = VALUES(avoid_actions_json), deck_check_json = VALUES(deck_check_json), card_notes_json = VALUES(card_notes_json), status = VALUES(status)'
    );
    foreach (read_csv_assoc("{$csvDir}/megami_editorials.csv") as $r) {
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':variant_id' => $variantIds[trim($r['variant_slug'])],
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':summary' => null_str($r['summary'] ?? ''),
            ':counter_text' => null_str($r['counter_text'] ?? ''),
            ':usage_text' => null_str($r['usage_text'] ?? ''),
            ':win_condition' => null_str($r['win_condition'] ?? ''),
            ':avoid_json' => pipe_to_json($r['avoid_actions_pipe'] ?? ''),
            ':check_json' => pipe_to_json($r['deck_check_pipe'] ?? ''),
            ':notes_json' => null_str($r['card_notes_json'] ?? '') ?? '{}',
            ':status' => trim($r['status']),
        ]);
    }

    // 11. card_editorials
    $stmt = $pdo->prepare(
        'INSERT INTO card_editorials (card_slug, season_id, summary, counter_text, usage_text, status)
         VALUES (:card_slug, :season_id, :summary, :counter_text, :usage_text, :status)
         ON DUPLICATE KEY UPDATE summary = VALUES(summary), counter_text = VALUES(counter_text), usage_text = VALUES(usage_text), status = VALUES(status)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_editorials.csv") as $r) {
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':card_slug' => trim($r['card_slug']),
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':summary' => null_str($r['summary'] ?? ''),
            ':counter_text' => null_str($r['counter_text'] ?? ''),
            ':usage_text' => null_str($r['usage_text'] ?? ''),
            ':status' => trim($r['status']),
        ]);
    }

    // 12. rulings
    $pdo->exec('DELETE FROM rulings');
    $stmt = $pdo->prepare(
        'INSERT INTO rulings (card_slug, question, answer, source_url)
         VALUES (:card_slug, :question, :answer, :source_url)'
    );
    foreach (read_csv_assoc("{$csvDir}/rulings.csv") as $r) {
        $cSlug = null_str($r['card_slug'] ?? '');
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':card_slug' => $cSlug,
            ':question' => trim($r['question']),
            ':answer' => trim($r['answer']),
            ':source_url' => null_str($r['source_url'] ?? ''),
        ]);
    }

    // 13. card_updates
    $pdo->exec('DELETE FROM card_updates');
    $stmt = $pdo->prepare(
        'INSERT INTO card_updates (card_slug, season_id, note)
         VALUES (:card_slug, :season_id, :note)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_updates.csv") as $r) {
        $ranges = parse_ranges($r['ranges'] ?? null, $r['range_min'] ?? null, $r['range_max'] ?? null);
        $stmt->execute([
            ':card_slug' => trim($r['card_slug']),
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':note' => trim($r['note']),
        ]);
    }

    if ($pdo->inTransaction()) {
        $pdo->commit();
    }
    fwrite(STDOUT, "CSV import completed successfully.\n");
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "Import failed: " . $e->getMessage() . "\n");
    exit(1);
}

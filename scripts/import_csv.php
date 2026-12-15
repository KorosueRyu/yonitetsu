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
    $handle = fopen($path, 'rb');
    if ($handle === false) {
        throw new RuntimeException("Failed to open CSV: {$path}");
    }

    // UTF-8 BOM を除去
    $bom = fread($handle, 3);
    if ($bom !== "\xEF\xBB\xBF") {
        rewind($handle);
    }

    $headers = fgetcsv($handle, 0, ',', '"', '\\');
    if ($headers === false) {
        fclose($handle);
        return [];
    }
    $headers = array_map(static fn($h) => trim((string)$h), $headers);

    $rows = [];
    while (($data = fgetcsv($handle, 0, ',', '"', '\\')) !== false) {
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
    return $t === '' ? null : (int)$t;
}

function bool_int(string $v): int
{
    $t = strtolower(trim($v));
    return ($t === '1' || $t === 'true') ? 1 : 0;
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
$pdo->beginTransaction();

try {
    // 1. seasons
    $stmt = $pdo->prepare(
        'INSERT INTO seasons (code, name, starts_on, is_current)
         VALUES (:code, :name, :starts_on, :is_current)
         ON DUPLICATE KEY UPDATE name = VALUES(name), starts_on = VALUES(starts_on), is_current = VALUES(is_current)'
    );
    foreach (read_csv_assoc("{$csvDir}/seasons.csv") as $r) {
        $stmt->execute([
            ':code' => trim($r['code']),
            ':name' => trim($r['name']),
            ':starts_on' => trim($r['starts_on']),
            ':is_current' => bool_int($r['is_current']),
        ]);
    }
    $seasonIds = $pdo->query('SELECT code, id FROM seasons')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 2. megami
    $stmt = $pdo->prepare(
        'INSERT INTO megami (slug, name, weapon, sort_order)
         VALUES (:slug, :name, :weapon, :sort_order)
         ON DUPLICATE KEY UPDATE name = VALUES(name), weapon = VALUES(weapon), sort_order = VALUES(sort_order)'
    );
    foreach (read_csv_assoc("{$csvDir}/megami.csv") as $r) {
        $stmt->execute([
            ':slug' => trim($r['slug']),
            ':name' => trim($r['name']),
            ':weapon' => trim($r['weapon']),
            ':sort_order' => (int)$r['sort_order'],
        ]);
    }
    $megamiIds = $pdo->query('SELECT slug, id FROM megami')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 3. megami_variants
    $stmt = $pdo->prepare(
        'INSERT INTO megami_variants (megami_id, slug, variant_type, title, role_label, best_range, difficulty, set_name, pool_series, released_season_id, acquisition_note, lore_intro, tarot_image_path, sd_image_path, keyword_ability)
         VALUES (:megami_id, :slug, :variant_type, :title, :role_label, :best_range, :difficulty, :set_name, :pool_series, :released_season_id, :acquisition_note, :lore_intro, :tarot_image_path, :sd_image_path, :keyword_ability)
         ON DUPLICATE KEY UPDATE megami_id = VALUES(megami_id), variant_type = VALUES(variant_type), title = VALUES(title), role_label = VALUES(role_label), best_range = VALUES(best_range), difficulty = VALUES(difficulty), set_name = VALUES(set_name), pool_series = VALUES(pool_series), released_season_id = VALUES(released_season_id), acquisition_note = VALUES(acquisition_note), lore_intro = VALUES(lore_intro), tarot_image_path = VALUES(tarot_image_path), sd_image_path = VALUES(sd_image_path), keyword_ability = VALUES(keyword_ability)'
    );
    foreach (read_csv_assoc("{$csvDir}/megami_variants.csv") as $r) {
        $relCode = null_str($r['released_season_code'] ?? '');
        $stmt->execute([
            ':megami_id' => $megamiIds[trim($r['megami_slug'])],
            ':slug' => trim($r['slug']),
            ':variant_type' => trim($r['variant_type']),
            ':title' => null_str($r['title'] ?? ''),
            ':role_label' => null_str($r['role_label'] ?? ''),
            ':best_range' => null_str($r['best_range'] ?? ''),
            ':difficulty' => null_str($r['difficulty'] ?? ''),
            ':set_name' => null_str($r['set_name'] ?? ''),
            ':pool_series' => trim($r['pool_series']),
            ':released_season_id' => $relCode !== null ? $seasonIds[$relCode] : null,
            ':acquisition_note' => null_str($r['acquisition_note'] ?? ''),
            ':lore_intro' => null_str($r['lore_intro'] ?? ''),
            ':tarot_image_path' => null_str($r['tarot_image_path'] ?? ''),
            ':sd_image_path' => null_str($r['sd_image_path'] ?? ''),
            ':keyword_ability' => null_str($r['keyword_ability'] ?? ''),
        ]);
    }
    $variantIds = $pdo->query('SELECT slug, id FROM megami_variants')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 4. variant_availability
    $stmt = $pdo->prepare(
        'INSERT INTO variant_availability (variant_id, season_id, format, available)
         VALUES (:variant_id, :season_id, :format, :available)
         ON DUPLICATE KEY UPDATE available = VALUES(available)'
    );
    foreach (read_csv_assoc("{$csvDir}/variant_availability.csv") as $r) {
        $stmt->execute([
            ':variant_id' => $variantIds[trim($r['variant_slug'])],
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':format' => trim($r['format']),
            ':available' => bool_int($r['available']),
        ]);
    }

    // 5. cards
    $stmt = $pdo->prepare(
        'INSERT INTO cards (slug, variant_id, slot, name, reading, kind, is_extra, obtain_from)
         VALUES (:slug, :variant_id, :slot, :name, :reading, :kind, :is_extra, :obtain_from)
         ON DUPLICATE KEY UPDATE variant_id = VALUES(variant_id), slot = VALUES(slot), name = VALUES(name), reading = VALUES(reading), kind = VALUES(kind), is_extra = VALUES(is_extra), obtain_from = VALUES(obtain_from)'
    );
    foreach (read_csv_assoc("{$csvDir}/cards.csv") as $r) {
        $stmt->execute([
            ':slug' => trim($r['slug']),
            ':variant_id' => $variantIds[trim($r['variant_slug'])],
            ':slot' => trim($r['slot']),
            ':name' => trim($r['name']),
            ':reading' => null_str($r['reading'] ?? ''),
            ':kind' => trim($r['kind']),
            ':is_extra' => bool_int($r['is_extra'] ?? '0'),
            ':obtain_from' => null_str($r['obtain_from'] ?? ''),
        ]);
    }
    $cardIds = $pdo->query('SELECT slug, id FROM cards')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 6. card_versions
    $stmt = $pdo->prepare(
        'INSERT INTO card_versions (card_id, season_id, pool_series, card_type, subtypes, range_min, range_max, aura_damage, life_damage, flare_cost, recharge_condition, charge_cost, effect_text, source_ref, image_path)
         VALUES (:card_id, :season_id, :pool_series, :card_type, :subtypes, :range_min, :range_max, :aura_damage, :life_damage, :flare_cost, :recharge_condition, :charge_cost, :effect_text, :source_ref, :image_path)
         ON DUPLICATE KEY UPDATE card_type = VALUES(card_type), subtypes = VALUES(subtypes), range_min = VALUES(range_min), range_max = VALUES(range_max), aura_damage = VALUES(aura_damage), life_damage = VALUES(life_damage), flare_cost = VALUES(flare_cost), recharge_condition = VALUES(recharge_condition), charge_cost = VALUES(charge_cost), effect_text = VALUES(effect_text), source_ref = VALUES(source_ref), image_path = VALUES(image_path)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_versions.csv") as $r) {
        $stmt->execute([
            ':card_id' => $cardIds[trim($r['card_slug'])],
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':pool_series' => trim($r['pool_series']),
            ':card_type' => trim($r['card_type']),
            ':subtypes' => pipe_to_json($r['subtypes'] ?? ''),
            ':range_min' => null_int($r['range_min'] ?? ''),
            ':range_max' => null_int($r['range_max'] ?? ''),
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
        'SELECT cv.id, c.slug AS card_slug, s.code AS season_code, cv.pool_series
         FROM card_versions cv
         JOIN cards c ON c.id = cv.card_id
         JOIN seasons s ON s.id = cv.season_id'
    )->fetchAll();
    $versionIds = [];
    foreach ($cvRows as $cv) {
        $versionIds["{$cv['card_slug']}::{$cv['season_code']}::{$cv['pool_series']}"] = (int)$cv['id'];
    }

    // 7. card_bans
    $stmt = $pdo->prepare(
        'INSERT INTO card_bans (card_id, season_id, format, reason)
         VALUES (:card_id, :season_id, :format, :reason)
         ON DUPLICATE KEY UPDATE reason = VALUES(reason)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_bans.csv") as $r) {
        $stmt->execute([
            ':card_id' => $cardIds[trim($r['card_slug'])],
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':format' => trim($r['format']),
            ':reason' => null_str($r['reason'] ?? ''),
        ]);
    }

    // 8. tags
    $stmt = $pdo->prepare(
        'INSERT INTO tags (category, code, name, description)
         VALUES (:category, :code, :name, :description)
         ON DUPLICATE KEY UPDATE category = VALUES(category), name = VALUES(name), description = VALUES(description)'
    );
    foreach (read_csv_assoc("{$csvDir}/tags.csv") as $r) {
        $stmt->execute([
            ':category' => trim($r['category']),
            ':code' => trim($r['code']),
            ':name' => trim($r['name']),
            ':description' => null_str($r['description'] ?? ''),
        ]);
    }
    $tagIds = $pdo->query('SELECT code, id FROM tags')->fetchAll(PDO::FETCH_KEY_PAIR);

    // 9. card_version_tags (クリーン再投入)
    $pdo->exec('DELETE FROM card_version_tags');
    $stmt = $pdo->prepare(
        'INSERT INTO card_version_tags (card_version_id, tag_id, params, timing)
         VALUES (:cv_id, :tag_id, :params, :timing)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_version_tags.csv") as $r) {
        $key = trim($r['card_slug']) . '::' . trim($r['season_code']) . '::' . trim($r['pool_series']);
        $params = null_str($r['params_json'] ?? '');
        $stmt->execute([
            ':cv_id' => $versionIds[$key],
            ':tag_id' => $tagIds[trim($r['tag_code'])],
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

    // 12. card_editorials
    $stmt = $pdo->prepare(
        'INSERT INTO card_editorials (card_id, season_id, summary, counter_text, usage_text, status)
         VALUES (:card_id, :season_id, :summary, :counter_text, :usage_text, :status)
         ON DUPLICATE KEY UPDATE summary = VALUES(summary), counter_text = VALUES(counter_text), usage_text = VALUES(usage_text), status = VALUES(status)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_editorials.csv") as $r) {
        $stmt->execute([
            ':card_id' => $cardIds[trim($r['card_slug'])],
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':summary' => null_str($r['summary'] ?? ''),
            ':counter_text' => null_str($r['counter_text'] ?? ''),
            ':usage_text' => null_str($r['usage_text'] ?? ''),
            ':status' => trim($r['status']),
        ]);
    }

    // 13. rulings
    $pdo->exec('DELETE FROM rulings');
    $stmt = $pdo->prepare(
        'INSERT INTO rulings (card_id, question, answer, source_url)
         VALUES (:card_id, :question, :answer, :source_url)'
    );
    foreach (read_csv_assoc("{$csvDir}/rulings.csv") as $r) {
        $cSlug = null_str($r['card_slug'] ?? '');
        $stmt->execute([
            ':card_id' => $cSlug !== null ? $cardIds[$cSlug] : null,
            ':question' => trim($r['question']),
            ':answer' => trim($r['answer']),
            ':source_url' => null_str($r['source_url'] ?? ''),
        ]);
    }

    // 14. card_updates
    $pdo->exec('DELETE FROM card_updates');
    $stmt = $pdo->prepare(
        'INSERT INTO card_updates (card_id, season_id, note)
         VALUES (:card_id, :season_id, :note)'
    );
    foreach (read_csv_assoc("{$csvDir}/card_updates.csv") as $r) {
        $stmt->execute([
            ':card_id' => $cardIds[trim($r['card_slug'])],
            ':season_id' => $seasonIds[trim($r['season_code'])],
            ':note' => trim($r['note']),
        ]);
    }

    $pdo->commit();
    fwrite(STDOUT, "CSV import completed successfully.\n");
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, "Import failed: " . $e->getMessage() . "\n");
    exit(1);
}

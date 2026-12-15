<?php

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/db.php';

if (!is_db_configured()) {
    echo json_encode([
        'ok' => true,
        'source' => 'unconfigured',
        'catalog' => null,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = get_pdo();

    $seasons = $pdo->query('SELECT code, name, starts_on AS startsOn, is_current AS isCurrent, is_unreleased AS isUnreleased FROM seasons ORDER BY starts_on ASC')->fetchAll();
    foreach ($seasons as &$s) {
        $s['isCurrent'] = (bool)$s['isCurrent'];
        $s['isUnreleased'] = (bool)$s['isUnreleased'];
    }
    unset($s);

    if (count($seasons) === 0) {
        echo json_encode([
            'ok' => true,
            'source' => 'empty',
            'catalog' => null,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $megami = $pdo->query('SELECT slug, name, sort_order AS sortOrder, keyword_ability AS keywordAbility FROM megami ORDER BY sort_order ASC')->fetchAll();
    foreach ($megami as &$m) {
        $m['sortOrder'] = (int)$m['sortOrder'];
    }
    unset($m);

    $variants = $pdo->query(
        'SELECT m.slug AS megamiSlug, v.slug, v.variant_type AS variantType, v.title, v.weapon, v.role_label AS roleLabel,
                v.best_range AS bestRange, v.difficulty, v.set_name AS setName, v.pool_series AS poolSeries,
                s.code AS releasedSeasonCode, v.lore_intro AS loreIntro,
                v.tarot_image_path AS tarotImagePath, v.sd_image_path AS sdImagePath, v.status
         FROM megami_variants v
         JOIN megami m ON m.id = v.megami_id
         LEFT JOIN seasons s ON s.id = v.released_season_id
         ORDER BY m.sort_order ASC, v.id ASC'
    )->fetchAll();

    $variantAvailability = $pdo->query(
        'SELECT v.slug AS variantSlug, s.code AS seasonCode, va.format, va.available
         FROM variant_availability va
         JOIN megami_variants v ON v.id = va.variant_id
         JOIN seasons s ON s.id = va.season_id'
    )->fetchAll();
    foreach ($variantAvailability as &$va) {
        $va['available'] = (bool)$va['available'];
    }
    unset($va);

    $cardVersions = $pdo->query(
        'SELECT CONCAT(c.slug, "::", s.code, "::", c.pool_series) AS id,
                c.slug AS cardSlug, v.slug AS variantSlug, c.slot, s.code AS seasonCode, c.pool_series AS poolSeries,
                c.name, c.reading, c.kind, c.is_extra AS isExtra, c.obtain_from AS obtainFrom,
                c.card_type AS cardType, c.subtypes, c.range_min AS rangeMin, c.range_max AS rangeMax,
                c.aura_damage AS auraDamage, c.life_damage AS lifeDamage, c.flare_cost AS flareCost,
                c.recharge_condition AS rechargeCondition, c.charge_cost AS chargeCost,
                c.effect_text AS effectText, c.source_ref AS sourceRef, c.image_path AS imagePath,
                s.starts_on AS seasonStartsOn
         FROM cards c
         JOIN megami_variants v ON v.id = c.variant_id
         JOIN seasons s ON s.id = c.season_id
         ORDER BY v.id ASC, c.slot ASC, s.starts_on ASC'
    )->fetchAll();

    $cardMap = [];
    foreach ($cardVersions as &$cv) {
        $cv['subtypes'] = json_decode((string)$cv['subtypes'], true) ?: [];
        $cv['isExtra'] = (bool)$cv['isExtra'];
        foreach (['rangeMin', 'rangeMax', 'auraDamage', 'lifeDamage', 'flareCost', 'chargeCost'] as $intCol) {
            $cv[$intCol] = $cv[$intCol] !== null ? (int)$cv[$intCol] : null;
        }
        unset($cv['seasonStartsOn']);
        $cardMap[$cv['cardSlug']] = [
            'slug' => $cv['cardSlug'],
            'variantSlug' => $cv['variantSlug'],
            'slot' => $cv['slot'],
            'name' => $cv['name'],
            'reading' => $cv['reading'],
            'kind' => $cv['kind'],
            'isExtra' => $cv['isExtra'],
            'obtainFrom' => $cv['obtainFrom'],
        ];
    }
    unset($cv);
    $cards = array_values($cardMap);

    $cardBans = $pdo->query(
        'SELECT cb.card_slug AS cardSlug, s.code AS seasonCode, cb.format, cb.reason
         FROM card_bans cb
         JOIN seasons s ON s.id = cb.season_id'
    )->fetchAll();

    $tags = $pdo->query('SELECT category, code, name, description FROM tags ORDER BY id ASC')->fetchAll();

    $cardVersionTags = $pdo->query(
        'SELECT CONCAT(c.slug, "::", s.code, "::", c.pool_series) AS cardVersionId,
                t.code AS tagCode, cvt.params, cvt.timing
         FROM card_version_tags cvt
         JOIN cards c ON c.id = cvt.card_version_id
         JOIN seasons s ON s.id = c.season_id
         JOIN tags t ON t.id = cvt.tag_id'
    )->fetchAll();
    foreach ($cardVersionTags as &$cvt) {
        $cvt['params'] = $cvt['params'] ? (json_decode((string)$cvt['params'], true) ?: new stdClass()) : new stdClass();
    }
    unset($cvt);

    $counterOverrides = $pdo->query(
        'SELECT CONCAT(ac.slug, "::", as_s.code, "::", ac.pool_series) AS attackVersionId,
                IF(rc.id IS NULL, NULL, CONCAT(rc.slug, "::", rs_s.code, "::", rc.pool_series)) AS reactionVersionId,
                co.outcome, co.note
         FROM counter_overrides co
         JOIN cards ac ON ac.id = co.attack_card_version_id
         JOIN seasons as_s ON as_s.id = ac.season_id
         LEFT JOIN cards rc ON rc.id = co.reaction_card_version_id
         LEFT JOIN seasons rs_s ON rs_s.id = rc.season_id'
    )->fetchAll();

    $megamiEditorials = $pdo->query(
        'SELECT v.slug AS variantSlug, s.code AS seasonCode, me.summary, me.counter_text AS counterText,
                me.usage_text AS usageText, me.win_condition AS winCondition,
                me.avoid_actions_json AS avoidActions, me.deck_check_json AS deckCheck,
                me.card_notes_json AS cardNotes, me.status
         FROM megami_editorials me
         JOIN megami_variants v ON v.id = me.variant_id
         JOIN seasons s ON s.id = me.season_id'
    )->fetchAll();
    foreach ($megamiEditorials as &$me) {
        $me['avoidActions'] = $me['avoidActions'] ? (json_decode((string)$me['avoidActions'], true) ?: []) : [];
        $me['deckCheck'] = $me['deckCheck'] ? (json_decode((string)$me['deckCheck'], true) ?: []) : [];
        $me['cardNotes'] = $me['cardNotes'] ? (json_decode((string)$me['cardNotes'], true) ?: new stdClass()) : new stdClass();
    }
    unset($me);

    $cardEditorials = $pdo->query(
        'SELECT ce.card_slug AS cardSlug, s.code AS seasonCode, ce.summary, ce.counter_text AS counterText,
                ce.usage_text AS usageText, ce.status
         FROM card_editorials ce
         JOIN seasons s ON s.id = ce.season_id'
    )->fetchAll();

    $rulings = $pdo->query(
        'SELECT r.id, r.card_slug AS cardSlug, r.question, r.answer, r.source_url AS sourceUrl
         FROM rulings r
         ORDER BY r.id ASC'
    )->fetchAll();
    foreach ($rulings as &$r) {
        $r['id'] = (int)$r['id'];
    }
    unset($r);

    $cardUpdates = $pdo->query(
        'SELECT cu.id, cu.card_slug AS cardSlug, s.code AS seasonCode, cu.note
         FROM card_updates cu
         JOIN seasons s ON s.id = cu.season_id
         ORDER BY cu.id ASC'
    )->fetchAll();
    foreach ($cardUpdates as &$cu) {
        $cu['id'] = (int)$cu['id'];
    }
    unset($cu);

    echo json_encode([
        'ok' => true,
        'source' => 'mysql',
        'catalog' => [
            'generatedAt' => date(DATE_ATOM),
            'seasons' => $seasons,
            'megami' => $megami,
            'variants' => $variants,
            'variantAvailability' => $variantAvailability,
            'cards' => $cards,
            'cardVersions' => $cardVersions,
            'cardBans' => $cardBans,
            'tags' => $tags,
            'cardVersionTags' => $cardVersionTags,
            'counterOverrides' => $counterOverrides,
            'megamiEditorials' => $megamiEditorials,
            'cardEditorials' => $cardEditorials,
            'rulings' => $rulings,
            'cardUpdates' => $cardUpdates,
        ],
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'source' => 'error',
        'catalog' => null,
    ], JSON_UNESCAPED_UNICODE);
}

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

    $seasons = $pdo->query('SELECT code, name, starts_on AS startsOn, is_current AS isCurrent FROM seasons ORDER BY starts_on ASC')->fetchAll();
    foreach ($seasons as &$s) {
        $s['isCurrent'] = (bool)$s['isCurrent'];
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

    $megami = $pdo->query('SELECT slug, name, weapon, sort_order AS sortOrder FROM megami ORDER BY sort_order ASC')->fetchAll();
    foreach ($megami as &$m) {
        $m['sortOrder'] = (int)$m['sortOrder'];
    }
    unset($m);

    $variants = $pdo->query(
        'SELECT m.slug AS megamiSlug, v.slug, v.variant_type AS variantType, v.title, v.role_label AS roleLabel,
                v.best_range AS bestRange, v.difficulty, v.set_name AS setName, v.pool_series AS poolSeries,
                s.code AS releasedSeasonCode, v.acquisition_note AS acquisitionNote, v.lore_intro AS loreIntro,
                v.tarot_image_path AS tarotImagePath, v.sd_image_path AS sdImagePath,
                v.keyword_ability AS keywordAbility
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

    $cards = $pdo->query(
        'SELECT c.slug, v.slug AS variantSlug, c.slot, c.name, c.reading, c.kind,
                c.is_extra AS isExtra, c.obtain_from AS obtainFrom
         FROM cards c
         JOIN megami_variants v ON v.id = c.variant_id
         ORDER BY v.id ASC, c.slot ASC'
    )->fetchAll();
    foreach ($cards as &$c) {
        $c['isExtra'] = (bool)$c['isExtra'];
    }
    unset($c);

    $cardVersions = $pdo->query(
        'SELECT CONCAT(c.slug, "::", s.code, "::", cv.pool_series) AS id,
                c.slug AS cardSlug, s.code AS seasonCode, cv.pool_series AS poolSeries,
                cv.card_type AS cardType, cv.subtypes, cv.range_min AS rangeMin, cv.range_max AS rangeMax,
                cv.aura_damage AS auraDamage, cv.life_damage AS lifeDamage, cv.flare_cost AS flareCost,
                cv.recharge_condition AS rechargeCondition, cv.charge_cost AS chargeCost,
                cv.effect_text AS effectText, cv.source_ref AS sourceRef, cv.image_path AS imagePath
         FROM card_versions cv
         JOIN cards c ON c.id = cv.card_id
         JOIN seasons s ON s.id = cv.season_id'
    )->fetchAll();
    foreach ($cardVersions as &$cv) {
        $cv['subtypes'] = json_decode((string)$cv['subtypes'], true) ?: [];
        foreach (['rangeMin', 'rangeMax', 'auraDamage', 'lifeDamage', 'flareCost', 'chargeCost'] as $intCol) {
            $cv[$intCol] = $cv[$intCol] !== null ? (int)$cv[$intCol] : null;
        }
    }
    unset($cv);

    $cardBans = $pdo->query(
        'SELECT c.slug AS cardSlug, s.code AS seasonCode, cb.format, cb.reason
         FROM card_bans cb
         JOIN cards c ON c.id = cb.card_id
         JOIN seasons s ON s.id = cb.season_id'
    )->fetchAll();

    $tags = $pdo->query('SELECT category, code, name, description FROM tags ORDER BY id ASC')->fetchAll();

    $cardVersionTags = $pdo->query(
        'SELECT CONCAT(c.slug, "::", s.code, "::", cv.pool_series) AS cardVersionId,
                t.code AS tagCode, cvt.params, cvt.timing
         FROM card_version_tags cvt
         JOIN card_versions cv ON cv.id = cvt.card_version_id
         JOIN cards c ON c.id = cv.card_id
         JOIN seasons s ON s.id = cv.season_id
         JOIN tags t ON t.id = cvt.tag_id'
    )->fetchAll();
    foreach ($cardVersionTags as &$cvt) {
        $cvt['params'] = $cvt['params'] ? (json_decode((string)$cvt['params'], true) ?: new stdClass()) : new stdClass();
    }
    unset($cvt);

    $counterOverrides = $pdo->query(
        'SELECT CONCAT(ac.slug, "::", as_s.code, "::", acv.pool_series) AS attackVersionId,
                IF(rc.id IS NULL, NULL, CONCAT(rc.slug, "::", rs_s.code, "::", rcv.pool_series)) AS reactionVersionId,
                co.outcome, co.note
         FROM counter_overrides co
         JOIN card_versions acv ON acv.id = co.attack_card_version_id
         JOIN cards ac ON ac.id = acv.card_id
         JOIN seasons as_s ON as_s.id = acv.season_id
         LEFT JOIN card_versions rcv ON rcv.id = co.reaction_card_version_id
         LEFT JOIN cards rc ON rc.id = rcv.card_id
         LEFT JOIN seasons rs_s ON rs_s.id = rcv.season_id'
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
        'SELECT c.slug AS cardSlug, s.code AS seasonCode, ce.summary, ce.counter_text AS counterText,
                ce.usage_text AS usageText, ce.status
         FROM card_editorials ce
         JOIN cards c ON c.id = ce.card_id
         JOIN seasons s ON s.id = ce.season_id'
    )->fetchAll();

    $rulings = $pdo->query(
        'SELECT r.id, c.slug AS cardSlug, r.question, r.answer, r.source_url AS sourceUrl
         FROM rulings r
         LEFT JOIN cards c ON c.id = r.card_id
         ORDER BY r.id ASC'
    )->fetchAll();
    foreach ($rulings as &$r) {
        $r['id'] = (int)$r['id'];
    }
    unset($r);

    $cardUpdates = $pdo->query(
        'SELECT cu.id, c.slug AS cardSlug, s.code AS seasonCode, cu.note
         FROM card_updates cu
         JOIN cards c ON c.id = cu.card_id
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

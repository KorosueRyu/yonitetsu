/**
 * data/csv/*.csv を読み込み、検証して src/data/seedCatalog.json を生成するスクリプト
 * Usage: node scripts/build_seed.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const CSV_DIR = path.join(ROOT, 'data', 'csv')
const OUT_FILE = path.join(ROOT, 'src', 'data', 'seedCatalog.json')

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '')
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? ''
  const delim = !firstLine.includes(',') && firstLine.includes('\t') ? '\t' : ','
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === delim) {
        row.push(field)
        field = ''
      } else if (ch === '\r') {
        if (clean[i + 1] === '\n') i++
        row.push(field)
        rows.push(row)
        row = []
        field = ''
      } else if (ch === '\n') {
        row.push(field)
        rows.push(row)
        row = []
        field = ''
      } else {
        field += ch
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  const nonEmpty = rows.filter((r) => !(r.length === 1 && r[0].trim() === ''))
  if (nonEmpty.length === 0) return []
  const headers = nonEmpty[0].map((h) => h.trim())
  return nonEmpty.slice(1).map((cols, idx) => {
    const obj = {}
    headers.forEach((h, colIdx) => {
      obj[h] = cols[colIdx] !== undefined ? cols[colIdx] : ''
    })
    obj.__line = idx + 2
    return obj
  })
}

function decodeCsvBuffer(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('shift_jis').decode(buf)
  }
}

function readCsv(filename) {
  const fullPath = path.join(CSV_DIR, filename)
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing CSV file: ${fullPath}`)
  }
  return parseCsv(decodeCsvBuffer(fs.readFileSync(fullPath)))
}

function toNullInt(val) {
  if (val === undefined || val === null) return null
  const trimmed = val.trim()
  if (trimmed === '' || trimmed === '#N/A') return null
  const n = Number(trimmed)
  if (!Number.isInteger(n)) {
    return null
  }
  return n
}

function toBool(val) {
  return val.trim() === '1' || val.trim().toLowerCase() === 'true'
}

function toPipeList(val) {
  if (!val || val.trim() === '') return []
  return val.split('|').map((s) => s.trim()).filter(Boolean)
}

function normalizeCardType(val) {
  const t = (val || '').trim()
  const map = {
    attack: 'attack',
    攻撃: 'attack',
    action: 'action',
    行動: 'action',
    grant: 'grant',
    付与: 'grant',
    variable: 'variable',
    不定: 'variable',
    other: 'other',
    その他: 'other',
  }
  return map[t] ?? 'other'
}

function normalizeSubtypes(val) {
  const map = {
    全力: 'full_power',
    対応: 'reaction',
    設置: 'setup',
    対応不可: 'unblockable',
    終端: 'terminal',
    不定: 'variable',
  }
  return toPipeList(val)
    .filter((s) => s !== '0' && s !== '#N/A')
    .map((s) => map[s] ?? s)
}

function parseRanges(rangesVal, minVal, maxVal) {
  const raw = (rangesVal || '').trim()
  const nums = new Set()
  if (raw !== '' && raw !== '#N/A' && raw !== '-') {
    for (const part of raw.split(/[,|、\s]+/)) {
      const p = part.trim()
      if (!p) continue
      const rm = p.match(/^(-?\d+)\s*[-〜~]\s*(-?\d+)$/)
      if (rm) {
        const a = Number(rm[1])
        const b = Number(rm[2])
        const lo = Math.min(a, b)
        const hi = Math.max(a, b)
        for (let n = lo; n <= hi; n++) nums.add(n)
      } else if (/^-?\d+$/.test(p)) {
        nums.add(Number(p))
      }
    }
  } else {
    const rMin = toNullInt(minVal)
    const rMax = toNullInt(maxVal)
    if (rMin !== null && rMax !== null) {
      for (let n = Math.min(rMin, rMax); n <= Math.max(rMin, rMax); n++) nums.add(n)
    } else if (rMin !== null) {
      nums.add(rMin)
    } else if (rMax !== null) {
      nums.add(rMax)
    }
  }
  return [...nums].sort((a, b) => a - b)
}

function toJsonOr(val, fallback) {
  if (!val || val.trim() === '') return fallback
  return JSON.parse(val)
}

const seasons = readCsv('seasons.csv').map((r) => ({
  code: r.code.trim(),
  name: r.name.trim(),
  startsOn: r.starts_on.trim(),
  isCurrent: toBool(r.is_current),
  isUnreleased: toBool(r.is_unreleased || '0'),
  updateUrl: (r.update_url || '').trim() || null,
}))
const seasonSet = new Set(seasons.map((s) => s.code))

const megami = readCsv('megami.csv').map((r) => ({
  slug: r.slug.trim(),
  name: r.name.trim(),
  sortOrder: Number(r.sort_order),
  keywordAbility: (r.keyword_ability || '').trim() || null,
}))
const megamiSet = new Set(megami.map((m) => m.slug))

const variants = readCsv('megami_variants.csv').map((r) => {
  const megamiSlug = r.megami_slug.trim()
  if (!megamiSet.has(megamiSlug)) throw new Error(`Unknown megami_slug: ${megamiSlug}`)
  const releasedSeasonCode = r.released_season_code.trim() || null
  if (releasedSeasonCode && !seasonSet.has(releasedSeasonCode)) {
    throw new Error(`Unknown released_season_code: ${releasedSeasonCode}`)
  }
  const status = (r.status || '').trim() === 'lore_only' ? 'lore_only' : 'active'
  return {
    megamiSlug,
    slug: r.slug.trim(),
    variantType: r.variant_type.trim(),
    title: r.title.trim() || null,
    weapon: (r.weapon || '').trim() || null,
    roleLabel: r.role_label.trim() || null,
    difficulty: r.difficulty.trim() || null,
    setName: r.set_name.trim() || null,
    poolSeries: r.pool_series.trim(),
    releasedSeasonCode,
    loreIntro: r.lore_intro.trim() || null,
    tarotImagePath: (r.tarot_image_path || '').trim() || null,
    sdImagePath: (r.sd_image_path || '').trim() || null,
    status,
  }
})
const variantSet = new Set(variants.map((v) => v.slug))

const cardVersions = readCsv('cards.csv').map((r) => {
  const cardSlug = r.slug.trim()
  const variantSlug = r.variant_slug.trim()
  const seasonCode = r.season_code.trim()
  const poolSeries = r.pool_series.trim()
  if (!variantSet.has(variantSlug)) throw new Error(`Unknown variant_slug in cards: ${variantSlug}`)
  if (!seasonSet.has(seasonCode)) throw new Error(`Unknown season_code in cards: ${seasonCode}`)
    const ranges = parseRanges(r.ranges, r.range_min, r.range_max)
    return {
    id: `${cardSlug}::${seasonCode}::${poolSeries}`,
    cardSlug,
    variantSlug,
    slot: r.slot.trim(),
    seasonCode,
    poolSeries,
    name: r.name.trim(),
    reading: r.reading.trim() || null,
    kind: r.kind.trim(),
    isExtra: toBool(r.is_extra || '0'),
    obtainFrom: (r.obtain_from || '').trim() || null,
    cardType: normalizeCardType(r.card_type),
    subtypes: normalizeSubtypes(r.subtypes),
    ranges,
    rangeMin: ranges.length > 0 ? ranges[0] : null,
    rangeMax: ranges.length > 0 ? ranges[ranges.length - 1] : null,
    auraDamage: toNullInt(r.aura_damage),
    lifeDamage: toNullInt(r.life_damage),
    flareCost: toNullInt(r.flare_cost),
    rechargeCondition: r.recharge_condition.trim() || null,
    chargeCost: toNullInt(r.charge_cost),
    effectText: r.effect_text.trim(),
    sourceRef: (r.source_ref || '').trim() || null,
    imagePath: r.image_path.trim() || null,
    counterText: (r.counter_text || '').trim() || null,
  }
})
const versionSet = new Set(cardVersions.map((v) => v.id))

const cardVersionModesPath = path.join(CSV_DIR, 'card_version_modes.csv')
const modesByVersion = new Map()
if (fs.existsSync(cardVersionModesPath)) {
  for (const r of readCsv('card_version_modes.csv')) {
    const versionId = `${r.card_slug.trim()}::${r.season_code.trim()}::${r.pool_series.trim()}`
    if (!versionSet.has(versionId)) {
      throw new Error(`Unknown card_version in card_version_modes.csv: ${versionId} (line ${r.__line})`)
    }
    const ranges = parseRanges(r.ranges, r.range_min, r.range_max)
    const ctRaw = (r.card_type || '').trim()
    const stRaw = (r.subtypes || '').trim()
    const modeObj = {
      mode: r.mode.trim(),
      modeLabel: r.mode_label.trim(),
      sortOrder: toNullInt(r.sort_order) ?? 0,
      cardType: ctRaw !== '' ? normalizeCardType(ctRaw) : null,
      subtypes: stRaw !== '' ? normalizeSubtypes(stRaw) : null,
      ranges,
      rangeMin: ranges.length > 0 ? ranges[0] : null,
      rangeMax: ranges.length > 0 ? ranges[ranges.length - 1] : null,
      auraDamage: toNullInt(r.aura_damage),
      lifeDamage: toNullInt(r.life_damage),
      chargeCost: toNullInt(r.charge_cost),
      effectText: (r.effect_text || '').trim(),
    }
    const arr = modesByVersion.get(versionId)
    if (arr) arr.push(modeObj)
    else modesByVersion.set(versionId, [modeObj])
  }
  for (const cv of cardVersions) {
    const modes = modesByVersion.get(cv.id)
    if (modes && modes.length > 0) {
      modes.sort((a, b) => a.sortOrder - b.sortOrder)
      cv.modes = modes
    }
  }
}

const seasonOrder = new Map(
  [...seasons].sort((a, b) => a.startsOn.localeCompare(b.startsOn)).map((s, idx) => [s.code, idx])
)
const cardMap = new Map()
const cardAppearances = new Map()
for (const cv of cardVersions) {
  const prev = cardMap.get(cv.cardSlug)
  if (!prev || (seasonOrder.get(cv.seasonCode) ?? -1) > (seasonOrder.get(prev.seasonCode) ?? -1)) {
    if (!prev) cardMap.set(cv.cardSlug, cv)
    else {
      // Keep first variantSlug/slot as primary appearance, update metadata from newer season
      cardMap.set(cv.cardSlug, { ...cv, variantSlug: prev.variantSlug, slot: prev.slot })
    }
  }
  if (!cardAppearances.has(cv.cardSlug)) cardAppearances.set(cv.cardSlug, new Map())
  const appMap = cardAppearances.get(cv.cardSlug)
  appMap.set(cv.variantSlug, { variantSlug: cv.variantSlug, slot: cv.slot })
}
const cards = [...cardMap.values()].map((cv) => {
  const apps = [...(cardAppearances.get(cv.cardSlug)?.values() ?? [])]
  return {
    slug: cv.cardSlug,
    variantSlug: cv.variantSlug,
    slot: cv.slot,
    ...(apps.length > 1 ? { appearances: apps } : {}),
    name: cv.name,
    reading: cv.reading,
    kind: cv.kind,
    isExtra: cv.isExtra,
    obtainFrom: cv.obtainFrom,
    ...(cv.counterText ? { counterText: cv.counterText } : {}),
  }
})
const cardSet = new Set(cards.map((c) => c.slug))

const cardBans = readCsv('card_bans.csv').map((r) => ({
  cardSlug: r.card_slug.trim(),
  seasonCode: r.season_code.trim(),
  format: r.format.trim(),
  banCondition: (r.ban_condition || '').trim() || null,
  reason: (r.reason || '').trim() || null,
  sourceUrl: (r.source_url || '').trim() || null,
}))

const tags = readCsv('tags.csv').map((r) => {
  const variantSlugs = toPipeList(r.variant_slugs)
  for (const vs of variantSlugs) {
    if (!variantSet.has(vs)) {
      throw new Error(`Unknown variant_slug in tags.csv: ${vs} (tag: ${r.code})`)
    }
  }
  return {
    category: r.category.trim(),
    code: r.code.trim(),
    parentCode: (r.parent_code || '').trim() || null,
    name: r.name.trim(),
    description: r.description.trim() || null,
    variantSlugs,
  }
})
const tagSet = new Set(tags.map((t) => t.code))
for (const t of tags) {
  if (t.parentCode && !tagSet.has(t.parentCode)) {
    throw new Error(`Unknown parent_code in tags.csv: ${t.parentCode} (tag: ${t.code})`)
  }
}

const cardVersionTags = readCsv('card_version_tags.csv').map((r) => {
  const versionId = `${r.card_slug.trim()}::${r.season_code.trim()}::${r.pool_series.trim()}`
  const tagCode = r.tag_code.trim()
  if (!versionSet.has(versionId)) throw new Error(`Unknown card_version in tags: ${versionId} (line ${r.__line})`)
  if (!tagSet.has(tagCode)) throw new Error(`Unknown tag_code: ${tagCode} (line ${r.__line})`)
  const modeVal = (r.mode || '').trim()
  return {
    cardVersionId: versionId,
    tagCode,
    ...(modeVal ? { mode: modeVal } : {}),
    params: toJsonOr(r.params_json, {}),
    timing: r.timing.trim() || null,
  }
})

const counterOverrides = readCsv('counter_overrides.csv').map((r) => {
  const attackVersionId = `${r.attack_card_slug.trim()}::${r.attack_season_code.trim()}::${r.attack_pool_series.trim()}`
  if (!versionSet.has(attackVersionId)) throw new Error(`Unknown attack version in overrides: ${attackVersionId}`)
  const reactionSlug = r.reaction_card_slug.trim()
  const reactionVersionId = reactionSlug
    ? `${reactionSlug}::${r.reaction_season_code.trim()}::${r.reaction_pool_series.trim()}`
    : null
  if (reactionVersionId && !versionSet.has(reactionVersionId)) {
    throw new Error(`Unknown reaction version in overrides: ${reactionVersionId}`)
  }
  return {
    attackVersionId,
    reactionVersionId,
    outcome: r.outcome.trim(),
    note: r.note.trim(),
  }
})

const megamiEditorials = readCsv('megami_editorials.csv').map((r) => ({
  variantSlug: r.variant_slug.trim(),
  seasonCode: r.season_code.trim(),
  summary: r.summary.trim() || null,
  counterText: r.counter_text.trim() || null,
  usageText: r.usage_text.trim() || null,
  winCondition: r.win_condition.trim() || null,
  avoidActions: toPipeList(r.avoid_actions_pipe),
  deckCheck: toPipeList(r.deck_check_pipe),
  cardNotes: toJsonOr(r.card_notes_json, {}),
  status: r.status.trim(),
}))

const cardEditorials = readCsv('card_editorials.csv').map((r) => ({
  cardSlug: r.card_slug.trim(),
  seasonCode: r.season_code.trim(),
  summary: r.summary.trim() || null,
  counterText: r.counter_text.trim() || null,
  usageText: r.usage_text.trim() || null,
  status: r.status.trim(),
}))

const rulings = readCsv('rulings.csv').map((r, i) => ({
  id: i + 1,
  cardSlug: r.card_slug.trim() || null,
  question: r.question.trim(),
  answer: r.answer.trim(),
  sourceUrl: r.source_url.trim() || null,
}))

const guideItems = fs.existsSync(path.join(CSV_DIR, 'guide_items.csv'))
  ? readCsv('guide_items.csv')
      .map((r, i) => ({
        id: i + 1,
        sortOrder: Number(r.sort_order) || (i + 1) * 10,
        category: (r.category ?? '').trim(),
        term: (r.term ?? '').trim(),
        description: (r.description ?? '').trim(),
      }))
      .filter((g) => g.term !== '')
      .sort((a, b) => a.sortOrder - b.sortOrder)
  : []

const megamiTerms = fs.existsSync(path.join(CSV_DIR, 'megami_terms.csv'))
  ? readCsv('megami_terms.csv')
      .map((r, i) => ({
        id: i + 1,
        variantSlug: (r.variant_slug ?? '').trim(),
        sortOrder: Number(r.sort_order) || (i + 1) * 10,
        term: (r.term ?? '').trim(),
        description: (r.description ?? '').trim(),
        imagePath: (r.image_path ?? '').trim() || null,
      }))
      .filter((t) => t.variantSlug !== '' && t.term !== '')
      .sort((a, b) => a.sortOrder - b.sortOrder)
  : []

const manualCardUpdates = readCsv('card_updates.csv').map((r, i) => ({
  id: i + 1,
  cardSlug: r.card_slug.trim(),
  seasonCode: r.season_code.trim(),
  note: r.note.trim(),
}))
const manualUpdateKeys = new Set(manualCardUpdates.map((u) => `${u.cardSlug}::${u.seasonCode}`))
const seasonOrderMap = new Map(
  [...seasons]
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((s, idx) => [s.code, idx])
)
const versionsByCardPool = new Map()
for (const cv of cardVersions) {
  const key = `${cv.cardSlug}::${cv.poolSeries}`
  const arr = versionsByCardPool.get(key)
  if (arr) arr.push(cv)
  else versionsByCardPool.set(key, [cv])
}
const autoCardUpdates = []
for (const [, vers] of versionsByCardPool) {
  if (vers.length < 2) continue
  const sorted = [...vers].sort(
    (a, b) => (seasonOrderMap.get(a.seasonCode) ?? 0) - (seasonOrderMap.get(b.seasonCode) ?? 0)
  )
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]
    const cur = sorted[i]
    if (prev.seasonCode === cur.seasonCode) continue
    const key = `${cur.cardSlug}::${cur.seasonCode}`
    if (manualUpdateKeys.has(key)) continue
    manualUpdateKeys.add(key)
    const diffs = []
    if (prev.ranges.join(',') !== cur.ranges.join(',')) diffs.push('間合')
    if (prev.auraDamage !== cur.auraDamage || prev.lifeDamage !== cur.lifeDamage) diffs.push('ダメージ')
    if (prev.flareCost !== cur.flareCost) diffs.push('消費フレア')
    if (prev.chargeCost !== cur.chargeCost) diffs.push('納')
    if (prev.subtypes.join(',') !== cur.subtypes.join(',')) diffs.push('サブタイプ')
    if (prev.effectText !== cur.effectText) diffs.push('効果')
    const note =
      diffs.length > 0
        ? `cards.csv のシーズン更新（${diffs.join('・')}）`
        : `cards.csv のシーズン更新（${cur.seasonCode} 版収録）`
    autoCardUpdates.push({
      id: manualCardUpdates.length + autoCardUpdates.length + 1,
      cardSlug: cur.cardSlug,
      seasonCode: cur.seasonCode,
      note,
    })
  }
}
const cardUpdates = [...manualCardUpdates, ...autoCardUpdates]

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
const output = {
  generatedAt: new Date().toISOString(),
  seasons,
  megami,
  variants,
  cards,
  cardVersions,
  cardBans,
  tags,
  cardVersionTags,
  counterOverrides,
  megamiEditorials,
  cardEditorials,
  rulings,
  guideItems,
  megamiTerms,
  cardUpdates,
}

fs.writeFileSync(OUT_FILE, JSON.stringify(output, null, 2) + '\n', 'utf8')
console.log(
  `Generated ${OUT_FILE}: ${megami.length} megami, ${variants.length} variants, ${cards.length} cards, ${cardVersions.length} versions, ${cardVersionTags.length} tag links.`
)

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  computeRangeMap,
  evaluateBoardState,
  formatMegamiDisplayName,
  generateAttackCounters,
  generateReactionNegations,
  getResolvedCards,
  isVariantAvailable,
  resolveCardForMode,
  searchCards,
} from '../src/engine/counterEngine.ts'
import type { CatalogData } from '../src/types/domain.ts'

const catalog = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'src', 'data', 'seedCatalog.json'), 'utf8')
) as CatalogData

const kanzenCards = getResolvedCards(catalog, 'kanzen', 're-s1-2')
const kigenCards = getResolvedCards(catalog, 'kigen', 're-s1-2')
const kotenCards = getResolvedCards(catalog, 'koten', 're-s1-2')

// フォーマット絞り込み確認
assert.equal(isVariantAvailable(catalog, 'yurina-a1', 'kigen', 're-s1-2'), false)
assert.equal(isVariantAvailable(catalog, 'yurina-a1', 'kanzen', 're-s1-2'), true)
assert.equal(isVariantAvailable(catalog, 'korunu', 'kanzen', 're-s1-2'), true)
assert.equal(isVariantAvailable(catalog, 'honoka', 'kanzen', 're-s1-2'), false)
assert.equal(isVariantAvailable(catalog, 'honoka', 'koten', 're-s1-2'), true)
assert.ok(kigenCards.length < kanzenCards.length)
assert.ok(kanzenCards.length < kotenCards.length)

// テストケース1: 久遠ノ花
const kuon = kanzenCards.find((c) => c.card.slug === 'kuonnohana')
assert.ok(kuon, 'kuonnohana exists in kanzen')
const kuonNegations = generateReactionNegations(kuon, kanzenCards)
const kuonBefore = kuonNegations
  .filter((r) => r.timing === 'before_attack')
  .map((r) => r.card.card.slug)
assert.ok(kuonBefore.includes('chouhandou'), '超反動が攻撃前無効化に出ること')
assert.ok(kuonBefore.includes('enburen'), '円舞錬が攻撃前無効化に出ること')
assert.ok(kuonBefore.includes('karitori'), '刈取りが攻撃前無効化に出ること')
assert.ok(kuonBefore.includes('kanenarashi'), '鐘鳴らしが攻撃前無効化に出ること')

// テストケース2: 見切り
const mikiri = kanzenCards.find((c) => c.card.slug === 'mikiri')
assert.ok(mikiri, 'mikiri exists in kanzen')
const mikiriNegations = generateReactionNegations(mikiri, kanzenCards)
assert.ok(
  mikiriNegations.some((r) => r.card.card.slug === 'yuudou' && r.timing === 'state'),
  '誘導が状態操作に出ること'
)
assert.ok(
  mikiriNegations.some((r) => r.card.card.slug === 'kanenarashi' && r.timing === 'before_attack'),
  '鐘鳴らしが攻撃前に出ること'
)

// ステップ対応（跳ね兎）に体捌き（on_attack）が出ること
const haneusagi = kanzenCards.find((c) => c.card.slug === 'haneusagi')
assert.ok(haneusagi)
const haneNegations = generateReactionNegations(haneusagi, kanzenCards)
assert.ok(
  haneNegations.some((r) => r.card.card.slug === 'taisabaki' && r.timing === 'on_attack'),
  '体捌きが攻撃時付随に出ること'
)

// テストケース3: 月影落
const tsukikage = kanzenCards.find((c) => c.card.slug === 'tsukikage-otoshi')
assert.ok(tsukikage, 'tsukikage-otoshi exists')
const tsukikageCounters = generateAttackCounters(catalog, tsukikage, kanzenCards)
assert.equal(tsukikageCounters.unblockable, false)
const backstepRow = tsukikageCounters.rows.find((r) => r.reaction.card.slug === 'bakkusuteppu')
assert.ok(backstepRow, 'バックステップが対策表に出ること')
assert.ok(backstepRow.resultText.includes('間合4で打たれた場合のみ不発'), '条件付き回避が出ること')

// 間合マップ検証 (3-4)
const mapBase = computeRangeMap(3, 4, 0, 0)
assert.equal(mapBase[3].status, 'evadable')
assert.equal(mapBase[4].status, 'evadable')
const mapExpanded = computeRangeMap(3, 4, 1, 0)
assert.equal(mapExpanded[4].status, 'locked', '距離拡大遠+1時は間合4から離脱1で逃げられない')
assert.equal(mapExpanded[5].status, 'expanded_only', '間合5は距離拡大時のみ命中')

// 盤面判定検証
const kuonPlayFail = evaluateBoardState(kuon, {
  currentRange: 4,
  opponentAura: 3,
  opponentLife: 10,
  opponentFlare: 4,
  opponentConcentration: 1,
  opponentHandCount: 2,
  dust: 4,
})
assert.equal(kuonPlayFail.playable, false)

const mikiriPlayFail = evaluateBoardState(mikiri, {
  currentRange: 3,
  opponentAura: 2,
  opponentLife: 10,
  opponentFlare: 0,
  opponentConcentration: 1,
  opponentHandCount: 2,
  dust: 4,
})
assert.equal(mikiriPlayFail.playable, false)

// 詳細検索3モード検証
const exact34 = searchCards(kanzenCards, { rangeMode: 'exact', rangeMin: 3, rangeMax: 4 })
assert.ok(exact34.some((c) => c.card.slug === 'tsukikage-otoshi'))
assert.ok(!exact34.some((c) => c.card.slug === 'happo-buri'))

const contains4 = searchCards(kanzenCards, { rangeMode: 'contains', rangeMin: 4, rangeMax: 4 })
assert.ok(contains4.some((c) => c.card.slug === 'happo-buri'))

// 傘カード（開閉モード）検証: しこみばり/ふくみばり（閉:4-6 3/1, 開:0-2 1/2）
const shikomiOpenHit = searchCards(kanzenCards, {
  rangeMode: 'contains',
  rangeMin: 0,
  rangeMax: 2,
  minLifeDamage: 2,
})
assert.ok(shikomiOpenHit.some((c) => c.card.slug === 'shikomibari-fukumibari'))

const shikomiCrossMismatch = searchCards(kanzenCards, {
  rangeMode: 'contains',
  rangeMin: 0,
  rangeMax: 2,
  minAuraDamage: 3,
})
assert.ok(!shikomiCrossMismatch.some((c) => c.card.slug === 'shikomibari-fukumibari'))

const shikomiClosedOnly = searchCards(kanzenCards, {
  mode: 'closed',
  rangeMode: 'contains',
  rangeMin: 4,
  rangeMax: 6,
  minAuraDamage: 3,
})
assert.ok(shikomiClosedOnly.some((c) => c.card.slug === 'shikomibari-fukumibari'))

const shikomiCard = kanzenCards.find((c) => c.card.slug === 'shikomibari-fukumibari')
assert.ok(shikomiCard)
const shikomiOpen = resolveCardForMode(shikomiCard, 'open')
assert.equal(shikomiOpen.version.auraDamage, 1)
assert.equal(shikomiOpen.version.lifeDamage, 2)
assert.deepEqual(shikomiOpen.version.ranges, [0, 1, 2])

// メガミ表記フォーマット検証
assert.equal(
  formatMegamiDisplayName('ユリナ', { variantType: 'origin', weapon: '刀', title: 'オリジン' }),
  'ユリナ【刀】'
)
assert.equal(
  formatMegamiDisplayName('ユリナ', { variantType: 'another2', weapon: '心', title: '調停者' }),
  'ユリナA2【心】（調停者）'
)
assert.equal(
  formatMegamiDisplayName('イニルノルニル', {
    variantType: 'origin1',
    weapon: '槍：過去',
    title: 'イヌル',
  }),
  'イニルノルニルO1【槍：過去】（イヌル）'
)
assert.equal(
  formatMegamiDisplayName('ヤツハ', {
    slug: 'yatsuha-aa1',
    variantType: 'another2',
    weapon: '魂',
    title: '自我',
  }),
  'ヤツハAA【魂】（自我）'
)

console.log('All counter engine verification assertions passed!')

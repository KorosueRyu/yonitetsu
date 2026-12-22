import type {
  BoardPlayability,
  BoardState,
  Card,
  CardSearchFilter,
  CardVersion,
  CardVersionTag,
  CatalogData,
  CounterOverride,
  CounterTableRow,
  FormatCode,
  MegamiVariant,
  PoolSeries,
  RangeMapCell,
  ReactionNegationRow,
  ResolvedCard,
  TimingKind,
  VariantType,
} from '../types/domain'

export function isOriginVariant(variantType: VariantType): boolean {
  return (
    variantType === 'origin' ||
    variantType === 'origin1' ||
    variantType === 'origin2' ||
    variantType === 'origin3'
  )
}

export function variantTypeLabel(variantType: VariantType): string {
  if (variantType === 'origin') return 'オリジン'
  if (variantType === 'origin1') return 'オリジン1'
  if (variantType === 'origin2') return 'オリジン2'
  if (variantType === 'origin3') return 'オリジン3'
  if (variantType === 'another1') return 'アナザー1'
  if (variantType === 'another2') return 'アナザー2'
  if (variantType === 'another3') return 'アナザー3'
  return 'アナザー'
}

const VARIANT_SHORT_CODE: Record<VariantType, string> = {
  origin: '',
  origin1: 'O1',
  origin2: 'O2',
  origin3: 'O3',
  another1: 'A1',
  another2: 'A2',
  another3: 'A3',
}

export function getVariantShortCode(
  variant: Pick<MegamiVariant, 'variantType'> & { slug?: string }
): string {
  if (variant.slug === 'yatsuha-aa1') return 'AA'
  return VARIANT_SHORT_CODE[variant.variantType] ?? ''
}

export function formatMegamiDisplayName(
  megamiName: string,
  variant: Pick<MegamiVariant, 'variantType' | 'weapon' | 'title'> & { slug?: string },
  includeTitle = true
): string {
  const shortCode = getVariantShortCode(variant)
  const nameWithCode = shortCode ? `${megamiName}${shortCode}` : megamiName
  const base = variant.weapon ? `${nameWithCode}【${variant.weapon}】` : nameWithCode
  if (!includeTitle || variant.variantType === 'origin' || !variant.title) {
    return base
  }
  return `${base}（${variant.title}）`
}

const TIMING_LABELS: Record<TimingKind, string> = {
  before_attack: '攻撃前',
  on_attack: '攻撃時付随',
  state: '状態操作',
}

export function getSeasonOrderMap(catalog: CatalogData): Map<string, number> {
  const sorted = [...catalog.seasons].sort((a, b) => a.startsOn.localeCompare(b.startsOn))
  const map = new Map<string, number>()
  sorted.forEach((s, idx) => map.set(s.code, idx))
  return map
}

export function getCurrentSeasonCode(catalog: CatalogData): string {
  return (
    catalog.seasons.find((s) => s.isCurrent && !s.isUnreleased)?.code ??
    catalog.seasons.find((s) => !s.isUnreleased)?.code ??
    catalog.seasons[catalog.seasons.length - 1]?.code ??
    're-s1-2'
  )
}

export function getUnreleasedSeasonCodes(catalog: CatalogData): Set<string> {
  return new Set(catalog.seasons.filter((s) => Boolean(s.isUnreleased)).map((s) => s.code))
}

export function hasPrereleaseContent(catalog: CatalogData): boolean {
  const unreleased = getUnreleasedSeasonCodes(catalog)
  if (unreleased.size === 0) return false
  const hasVariant = catalog.variants.some(
    (v) => v.releasedSeasonCode !== null && unreleased.has(v.releasedSeasonCode)
  )
  if (hasVariant) return true
  return catalog.cardVersions.some((cv) => unreleased.has(cv.seasonCode))
}

export function isVariantAvailable(
  catalog: CatalogData,
  variantSlug: string,
  format: FormatCode,
  seasonCode: string
): boolean {
  const variant = catalog.variants.find((v) => v.slug === variantSlug)
  if (!variant) return false
  if (variant.status === 'lore_only') return false

  // フォーマット別のプール基本ルール
  // 起源戦: 再演のオリジンのみ / 完全戦: 再演のオリジン・アナザーのみ / 古典戦: 再演 + 再演未実装の新幕すべて
  if (format === 'kigen' && (variant.poolSeries !== 're' || !isOriginVariant(variant.variantType))) {
    return false
  }
  if (format === 'kanzen' && variant.poolSeries !== 're') {
    return false
  }

  const unreleased = getUnreleasedSeasonCodes(catalog)
  if (
    !unreleased.has(seasonCode) &&
    variant.releasedSeasonCode !== null &&
    unreleased.has(variant.releasedSeasonCode)
  ) {
    return false
  }

  return true
}

/** メガミの得意間合（攻撃を2枚以上持つ間合）を自動算出する */
export function computeVariantBestRange(
  catalog: CatalogData,
  variant: MegamiVariant,
  format: FormatCode,
  seasonCode: string
): string {
  const originVariant = isOriginVariant(variant.variantType)
    ? null
    : catalog.variants.find(
        (v) => v.megamiSlug === variant.megamiSlug && isOriginVariant(v.variantType)
      )

  const usableCards = catalog.cards.filter((c) => {
    if (cardHasVariant(c, variant.slug)) return true
    if (
      originVariant &&
      cardHasVariant(c, originVariant.slug) &&
      isOriginCardUsableInAnother(catalog, c, originVariant.slug, variant.slug)
    ) {
      return true
    }
    return false
  })

  const counts = new Map<number, number>()
  for (const c of usableCards) {
    const targetSlug = cardHasVariant(c, variant.slug) ? variant.slug : originVariant?.slug
    const version = resolveCardVersion(catalog, c, format, seasonCode, targetSlug)
    if (!version) continue
    const ban = catalog.cardBans.find(
      (b) => b.cardSlug === c.slug && b.seasonCode === seasonCode && b.format === format
    )
    if (ban) continue
    const ranges = getVersionRanges(version)
    const uniqueRanges = [...new Set(ranges)].filter((r) => r >= 0 && r <= 10)
    // 0-10の全間合を持つカード（浦波嵐・音無砕氷など）は得意間合の集計対象から除外する
    if (uniqueRanges.length === 0 || uniqueRanges.length === 11) continue
    for (const r of uniqueRanges) {
      counts.set(r, (counts.get(r) ?? 0) + 1)
    }
  }

  const best = [...counts.entries()]
    .filter(([, cnt]) => cnt >= 2)
    .map(([r]) => r)
    .sort((a, b) => a - b)

  if (best.length === 0) return '-'

  const parts: string[] = []
  let start = best[0]
  let prev = best[0]
  for (let i = 1; i < best.length; i++) {
    if (best[i] === prev + 1) {
      prev = best[i]
    } else {
      parts.push(start === prev ? `${start}` : `${start}-${prev}`)
      start = best[i]
      prev = best[i]
    }
  }
  parts.push(start === prev ? `${start}` : `${start}-${prev}`)
  return parts.join(', ')
}

export function cardHasVariant(card: Card, variantSlug: string): boolean {
  return card.appearances
    ? card.appearances.some((a) => a.variantSlug === variantSlug)
    : card.variantSlug === variantSlug
}

/** オリジンカードが指定のアナザー版でも使用可能か（差し替え対象でないか）を判定する */
export function isOriginCardUsableInAnother(
  catalog: CatalogData,
  card: Card,
  originVariantSlug: string,
  anotherVariantSlug: string,
  visited: Set<string> = new Set()
): boolean {
  if (visited.has(card.slug)) return false
  visited.add(card.slug)

  // ヤツハA1（完全体）・ヤツハAA（自我）はS4以外の切札を除外し、自身のS4のみを使用する
  if (
    (anotherVariantSlug === 'yatsuha-a1' || anotherVariantSlug === 'yatsuha-aa1') &&
    card.kind === 'trump'
  ) {
    return false
  }

  const avOwnCards = catalog.cards.filter((c) => cardHasVariant(c, anotherVariantSlug))
  const avOwnSlots = new Set(avOwnCards.map((c) => c.slot))
  if (avOwnSlots.has(card.slot)) return false

  const baseSlot = card.slot.replace(/_OBJ\d*$|_EX\d+.*$/, '')
  if (baseSlot !== card.slot && avOwnSlots.has(baseSlot)) return false

  if (card.obtainFrom) {
    const sources = card.obtainFrom
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (sources.length > 0) {
      return sources.some((srcSlug) => {
        if (avOwnCards.some((c) => c.slug === srcSlug)) return true
        const srcCard = catalog.cards.find(
          (c) => c.slug === srcSlug && cardHasVariant(c, originVariantSlug)
        )
        if (!srcCard) return false
        return isOriginCardUsableInAnother(
          catalog,
          srcCard,
          originVariantSlug,
          anotherVariantSlug,
          new Set(visited)
        )
      })
    }
  }

  return true
}

export function resolveCardVersion(
  catalog: CatalogData,
  card: Card,
  format: FormatCode,
  seasonCode: string,
  variantSlugOverride?: string
): CardVersion | null {
  const targetVariantSlug = variantSlugOverride ?? card.variantSlug
  const variant = catalog.variants.find((v) => v.slug === targetVariantSlug)
  if (!variant) return null

  const preferredPool: PoolSeries =
    format === 'koten' && variant.poolSeries === 'shinmaku' ? 'shinmaku' : variant.poolSeries

  const orderMap = getSeasonOrderMap(catalog)
  const targetOrder = orderMap.get(seasonCode) ?? Number.MAX_SAFE_INTEGER

  const versions = catalog.cardVersions
    .filter((cv) => cv.cardSlug === card.slug && (orderMap.get(cv.seasonCode) ?? -1) <= targetOrder)
    .sort((a, b) => {
      const aVarScore = variantSlugOverride && a.variantSlug === variantSlugOverride ? 1 : 0
      const bVarScore = variantSlugOverride && b.variantSlug === variantSlugOverride ? 1 : 0
      if (aVarScore !== bVarScore) return bVarScore - aVarScore
      const aPoolScore = a.poolSeries === preferredPool ? 1 : 0
      const bPoolScore = b.poolSeries === preferredPool ? 1 : 0
      if (aPoolScore !== bPoolScore) return bPoolScore - aPoolScore
      return (orderMap.get(b.seasonCode) ?? -1) - (orderMap.get(a.seasonCode) ?? -1)
    })

  if (versions.length > 0) return versions[0]

  // もし指定シーズンより未来のみに存在する新カードなら最初の版を返す
  const fallback = catalog.cardVersions.filter((cv) => cv.cardSlug === card.slug)
  return fallback[0] ?? null
}

export function getResolvedCards(
  catalog: CatalogData,
  format: FormatCode,
  seasonCode: string,
  includeUnavailableVariants = false
): ResolvedCard[] {
  const variantMap = new Map(catalog.variants.map((v) => [v.slug, v]))
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const tagsByVersion = new Map<string, CardVersionTag[]>()
  for (const t of catalog.cardVersionTags) {
    const arr = tagsByVersion.get(t.cardVersionId)
    if (arr) arr.push(t)
    else tagsByVersion.set(t.cardVersionId, [t])
  }

  const results: ResolvedCard[] = []
  for (const card of catalog.cards) {
    const variantSlugs = card.appearances
      ? [...new Set(card.appearances.map((a) => a.variantSlug))]
      : [card.variantSlug]
    const activeVariantSlug =
      variantSlugs.find((vs) => isVariantAvailable(catalog, vs, format, seasonCode)) ??
      card.variantSlug
    const variant = variantMap.get(activeVariantSlug)
    if (!variant) continue
    const megami = megamiMap.get(variant.megamiSlug)
    if (!megami) continue

    if (
      !includeUnavailableVariants &&
      !variantSlugs.some((vs) => isVariantAvailable(catalog, vs, format, seasonCode))
    ) {
      continue
    }

    const version = resolveCardVersion(catalog, card, format, seasonCode, activeVariantSlug)
    if (!version) continue

    const ban = catalog.cardBans.find(
      (b) => b.cardSlug === card.slug && b.seasonCode === seasonCode && b.format === format
    )

    const resolvedCard: Card = {
      ...card,
      slot: version.slot ?? card.slot,
      name: version.name ?? card.name,
      reading: version.reading !== undefined ? version.reading : card.reading,
      kind: version.kind ?? card.kind,
      isExtra: version.isExtra !== undefined ? version.isExtra : card.isExtra,
      obtainFrom: version.obtainFrom !== undefined ? version.obtainFrom : card.obtainFrom,
    }

    results.push({
      card: resolvedCard,
      variant,
      megami,
      version,
      tags: tagsByVersion.get(version.id) ?? [],
      isBanned: Boolean(ban),
      banReason: ban?.reason ?? null,
    })
  }

  return results
}

export function formatConditionTags(tags: CardVersionTag[]): string {
  const condTags = tags.filter(
    (t) =>
      t.tagCode.startsWith('requires_') ||
      ['hassou', 'kyouchi', 'range_restriction'].includes(t.tagCode)
  )
  if (condTags.length === 0) return 'なし'

  const parts = condTags.map((t) => {
    const p = t.params
    if (typeof p.label === 'string' && p.label.trim() !== '') return p.label
    switch (t.tagCode) {
      case 'requires_flare_min':
        return `フレア${String(p.min ?? '?')}`
      case 'requires_aura_max':
        return `オーラ${String(p.max ?? '?')}以下`
      case 'requires_life_max':
        return `ライフ${String(p.max ?? '?')}以下`
      case 'requires_range_in':
        return `間合${String(p.min ?? '?')}〜${String(p.max ?? '?')}`
      case 'requires_state':
        return `${String(p.state ?? '状態')}（${String(p.requirement ?? '')}）`
      case 'requires_concentration':
        return `集中力${String(p.min ?? 1)}以上`
      case 'requires_hand':
        return `手札${String(p.min ?? 1)}枚以上`
      case 'hassou':
        return '八相'
      case 'kyouchi':
        return '境地'
      case 'range_restriction':
        return '間合制限'
      default:
        return t.tagCode
    }
  })

  return parts.join(' / ')
}

function describeReduceOutcome(attack: CardVersion, target: string, amount: number): string {
  const aura = attack.auraDamage
  const life = attack.lifeDamage
  const auraAfter = aura !== null ? Math.max(0, aura - amount) : null
  const lifeAfter = life !== null ? Math.max(0, life - amount) : null

  if (target === 'both') {
    return `軽減-${amount}（オーラ残${auraAfter ?? '-'} / ライフ残${lifeAfter ?? '-'}）`
  }
  if (target === 'aura') {
    return `オーラ軽減-${amount}（オーラ残${auraAfter ?? '-'}）`
  }
  if (target === 'life') {
    return `ライフ軽減-${amount}（ライフ残${lifeAfter ?? '-'}）`
  }
  return `ダメージ軽減-${amount}`
}

export interface AttackCountersResult {
  unblockable: boolean
  rows: CounterTableRow[]
  attackNotes: CounterOverride[]
}

export const COUNTER_LEVEL_LABELS: Record<1 | 2 | 4 | 5 | 6, string> = {
  1: '打ち消し',
  2: '回避',
  4: '0ダメージ化',
  5: '軽減',
  6: '回復',
}

interface ParsedCounterItem {
  raw: string
  num: number | null
  cond: string
}

interface ParsedCounterPerf {
  forwardStep?: ParsedCounterItem
  backwardStep?: ParsedCounterItem
  reduceAura?: ParsedCounterItem
  reduceLife?: ParsedCounterItem
  recoverAura?: ParsedCounterItem
  recoverLife?: ParsedCounterItem
  negate?: { cond: string }
  phaseEnd?: { cond: string }
}

function parseCardCounterPerf(text: string | null | undefined): ParsedCounterPerf {
  const res: ParsedCounterPerf = {}
  if (!text) return res
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const negM = line.match(/^打ち消し\s*[：:]\s*(.*)$/)
    if (negM) {
      res.negate = { cond: negM[1].trim() }
      continue
    }
    const peM = line.match(/^フェイズ終了\s*[：:]\s*(.*)$/)
    if (peM) {
      res.phaseEnd = { cond: peM[1].trim() }
      continue
    }
    const numKeys = [
      ['前ステップ数', 'forwardStep'],
      ['後ステップ数', 'backwardStep'],
      ['オーラ軽減数', 'reduceAura'],
      ['ライフ軽減数', 'reduceLife'],
      ['オーラ回復数', 'recoverAura'],
      ['ライフ回復数', 'recoverLife'],
    ] as const
    for (const [label, prop] of numKeys) {
      const m = line.match(new RegExp(`^${label}\\s*[：:]\\s*([^：:]*?)(?:\\s*[：:]\\s*(.*))?$`))
      if (m) {
        const raw = (m[1] ?? '').trim()
        const num = /^\d+$/.test(raw) ? Number(raw) : null
        res[prop] = { raw, num, cond: (m[2] ?? '').trim() }
        break
      }
    }
  }
  return res
}

function doesReactionTargetAttack(attack: ResolvedCard, cand: ResolvedCard): boolean {
  if (
    cand.card.kind === 'normal' &&
    attack.tags.some((t) => t.tagCode === 'unblockable_normal')
  ) {
    return false
  }
  if (
    cand.card.kind === 'trump' &&
    attack.tags.some((t) => t.tagCode === 'unblockable_trump')
  ) {
    return false
  }
  if (
    cand.version.cardType === 'attack' &&
    attack.tags.some((t) => t.tagCode === 'unblockable_attack')
  ) {
    return false
  }
  if (
    cand.version.cardType === 'action' &&
    attack.tags.some((t) => t.tagCode === 'unblockable_action')
  ) {
    return false
  }
  if (
    cand.version.cardType === 'grant' &&
    attack.tags.some((t) => t.tagCode === 'unblockable_grant')
  ) {
    return false
  }

  const targetTags = new Set(
    cand.tags.filter((t) => t.tagCode.startsWith('def_target_')).map((t) => t.tagCode)
  )
  if (targetTags.size === 0 || targetTags.has('def_target_all')) {
    return true
  }

  const hasKindFilter =
    targetTags.has('def_target_normal') ||
    targetTags.has('def_target_trump') ||
    targetTags.has('def_target_object')
  if (hasKindFilter) {
    if (attack.card.kind === 'normal' && !targetTags.has('def_target_normal')) return false
    if (attack.card.kind === 'trump' && !targetTags.has('def_target_trump')) return false
    if (attack.card.kind === 'object' && !targetTags.has('def_target_object')) return false
  }

  const hasFullFilter =
    targetTags.has('def_target_full') || targetTags.has('def_target_non_full')
  if (hasFullFilter && attack.card.kind !== 'object') {
    const isFull = attack.version.subtypes.includes('full_power')
    if (isFull && !targetTags.has('def_target_full')) return false
    if (!isFull && !targetTags.has('def_target_non_full')) return false
  }

  return true
}

export function generateAttackCounters(
  catalog: CatalogData,
  attack: ResolvedCard,
  availableCards: ResolvedCard[],
  options?: { filterVariantSlugs?: string[]; rangeExpandFar?: number; rangeExpandNear?: number }
): AttackCountersResult {
  const isUnblockable =
    attack.version.subtypes.includes('unblockable') ||
    attack.tags.some((t) => t.tagCode === 'unblockable')
  const isUnavoidable = attack.tags.some((t) => t.tagCode === 'unavoidable')

  const attackNotes = catalog.counterOverrides.filter(
    (o) => o.attackVersionId === attack.version.id && o.reactionVersionId === null
  )

  if (isUnblockable || attack.version.cardType !== 'attack') {
    return { unblockable: isUnblockable, rows: [], attackNotes }
  }

  const expandFar = options?.rangeExpandFar ?? 0
  const expandNear = options?.rangeExpandNear ?? 0
  const baseRanges = getVersionRanges(attack.version)
  const attackRangeSet = new Set<number>()
  if (baseRanges.length > 0) {
    const minR = Math.min(...baseRanges)
    const maxR = Math.max(...baseRanges)
    for (const r of baseRanges) attackRangeSet.add(r)
    for (let d = 1; d <= expandNear; d++) {
      if (minR - d >= 0) attackRangeSet.add(minR - d)
    }
    for (let d = 1; d <= expandFar; d++) {
      if (maxR + d <= 10) attackRangeSet.add(maxR + d)
    }
  }
  const attackRanges = [...attackRangeSet].sort((a, b) => a - b)

  const filterSet =
    options?.filterVariantSlugs && options.filterVariantSlugs.length > 0
      ? new Set(options.filterVariantSlugs)
      : null

  const rows: CounterTableRow[] = []

  for (const cand of availableCards) {
    if (cand.isBanned) continue
    if (filterSet) {
      const directMatch =
        Boolean(cand.card.appearances?.some((a) => filterSet.has(a.variantSlug))) ||
        filterSet.has(cand.variant.slug)
      const inheritedMatch =
        !directMatch &&
        isOriginVariant(cand.variant.variantType) &&
        [...filterSet].some((fs) => {
          const fv = catalog.variants.find((v) => v.slug === fs)
          return (
            fv &&
            fv.megamiSlug === cand.variant.megamiSlug &&
            !isOriginVariant(fv.variantType) &&
            isOriginCardUsableInAnother(catalog, cand.card, cand.variant.slug, fv.slug)
          )
        })
      if (!directMatch && !inheritedMatch) {
        continue
      }
    }

    const isReaction =
      cand.version.subtypes.includes('reaction') ||
      cand.tags.some((t) => t.tagCode === 'reaction_timing')
    if (!isReaction) continue
    if (!doesReactionTargetAttack(attack, cand)) continue

    // 対応を持つ攻撃札は、攻撃の適正間合と一致している間合でしか使用できない
    let usableRanges = attackRanges
    let partialRangeNote: string | null = null
    if (cand.version.cardType === 'attack' && attackRanges.length > 0) {
      const candRanges = new Set(getVersionRanges(cand.version))
      if (candRanges.size > 0) {
        usableRanges = attackRanges.filter((r) => candRanges.has(r))
        if (usableRanges.length === 0) continue
        if (usableRanges.length < attackRanges.length) {
          partialRangeNote = `間合${usableRanges.join('・')}`
        }
      }
    }

    const override = catalog.counterOverrides.find(
      (o) => o.attackVersionId === attack.version.id && o.reactionVersionId === cand.version.id
    )
    if (override && override.outcome === 'ineffective') {
      continue
    }

    const perf = parseCardCounterPerf(cand.card.counterText)
    const negateTag = cand.tags.find((t) => t.tagCode === 'negate_attack')
    const shiftTag = cand.tags.find((t) => t.tagCode === 'shift_range')
    const reduceTag = cand.tags.find((t) => t.tagCode === 'reduce_damage')
    const reductionTag = cand.tags.find((t) => t.tagCode === 'reduction')
    const recoveryTag = cand.tags.find((t) => t.tagCode === 'recovery')

    const baseCond = formatConditionTags(cand.tags)
    const trumpNote = cand.version.flareCost !== null ? `フレア${cand.version.flareCost}` : null
    const buildCondText = (specificCond?: string | string[]) => {
      const lines = Array.isArray(specificCond)
        ? specificCond.map((s) => s.trim()).filter(Boolean)
        : specificCond?.trim()
          ? [specificCond.trim()]
          : baseCond !== 'なし'
            ? [baseCond]
            : []
      if (partialRangeNote) lines.push(partialRangeNote)
      if (trumpNote && !lines.some((p) => p.includes('フレア'))) lines.push(trumpNote)
      return lines.length > 0 ? lines.join('\n') : 'なし'
    }

    let addedAny = false

    // Level 1: 打ち消すことができる
    if (negateTag || perf.negate) {
      const hasDamageOnly = cand.tags.some((t) => t.tagCode === 'def_target_damage_only')
      const hasAfterOnly = cand.tags.some((t) => t.tagCode === 'def_target_after_only')
      const label = hasDamageOnly
        ? 'ダメージ打ち消し'
        : hasAfterOnly
          ? '【攻撃後】効果打ち消し'
          : '完全無効（攻撃を打ち消す）'
      rows.push({
        reaction: cand,
        counterLevel: 1,
        outcomeType: 'negate',
        conditionsText: buildCondText(perf.negate?.cond),
        resultText: override ? override.note : label,
        isOverride: Boolean(override),
        overrideNote: override?.note,
      })
      addedAny = true
    }

    // Level 2 & 3: ステップ対応（不可避を持つ攻撃には無効、前ステップ・後ステップのいずれか一方のみ使用可能）
    const hasStepPerf = Boolean(perf.forwardStep || perf.backwardStep)
    if (!isUnavoidable && attackRanges.length > 0 && (hasStepPerf || shiftTag)) {
      let fwd = perf.forwardStep?.num ?? 0
      let bwd = perf.backwardStep?.num ?? 0
      if (!hasStepPerf) {
        const dir = (shiftTag?.params.direction as 'away' | 'toward' | 'both') ?? 'away'
        const width = Number(shiftTag?.params.width ?? 1)
        if (dir === 'toward' || dir === 'both') fwd = width
        if (dir === 'away' || dir === 'both') bwd = width
      }

      const evadableByBwd: number[] = []
      const evadableByFwd: number[] = []
      const evadableAny: number[] = []

      for (const r of usableRanges) {
        const canBwd = bwd > 0 && !attackRangeSet.has(Math.min(10, r + bwd))
        const canFwd = fwd > 0 && !attackRangeSet.has(Math.max(0, r - fwd))
        if (canBwd) evadableByBwd.push(r)
        if (canFwd) evadableByFwd.push(r)
        if (canBwd || canFwd) evadableAny.push(r)
      }

      const stepCondLines: string[] = []
      if (perf.forwardStep && perf.backwardStep) {
        if (perf.forwardStep.cond || perf.backwardStep.cond) {
          stepCondLines.push(
            `前ステップ【${perf.forwardStep.raw}】${perf.forwardStep.cond ? `：${perf.forwardStep.cond}` : ''}`
          )
          stepCondLines.push(
            `後ステップ【${perf.backwardStep.raw}】${perf.backwardStep.cond ? `：${perf.backwardStep.cond}` : ''}`
          )
        }
      } else {
        const single = perf.forwardStep?.cond || perf.backwardStep?.cond
        if (single) stepCondLines.push(single)
      }

      const formatStepLine = (ranges: number[], dirLabel: string, width: number) => {
        const rangePrefix =
          ranges.length === attackRanges.length ? '全間合' : `間合${ranges.join('・')}`
        const stepTag = width > 1 ? `${dirLabel}${width}` : dirLabel
        return `${rangePrefix}：${stepTag}`
      }

      const stepResultLines: string[] = []
      if (evadableByBwd.length > 0) {
        stepResultLines.push(formatStepLine(evadableByBwd, '後ステップ', bwd))
      }
      if (evadableByFwd.length > 0) {
        stepResultLines.push(formatStepLine(evadableByFwd, '前ステップ', fwd))
      }

      if (evadableAny.length === attackRanges.length) {
        const text = stepResultLines.join('\n') || '全間合：ステップ回避'
        rows.push({
          reaction: cand,
          counterLevel: 2,
          outcomeType: 'evade',
          conditionsText: buildCondText(stepCondLines),
          resultText: override ? `${text}\n${override.note}` : text,
          isOverride: Boolean(override),
          overrideNote: override?.note,
        })
        addedAny = true
      } else if (evadableAny.length > 0 || override) {
        const text =
          stepResultLines.length > 0
            ? stepResultLines.join('\n')
            : '回避不可（移動幅では間合外に出ない）'
        rows.push({
          reaction: cand,
          counterLevel: 2,
          outcomeType: 'evade',
          conditionsText: buildCondText(stepCondLines),
          resultText: override ? `${text}\n${override.note}` : text,
          isOverride: Boolean(override),
          overrideNote: override?.note,
        })
        addedAny = true
      }
    }

    // Level 4 & 5: ダメージ軽減（0ダメージにできる / 軽減できる）
    const hasReducePerf = Boolean(perf.reduceAura || perf.reduceLife)
    if (hasReducePerf || reductionTag || reduceTag) {
      const auraDmg = attack.version.auraDamage
      const lifeDmg = attack.version.lifeDamage

      const rAura = perf.reduceAura
      const rLife = perf.reduceLife

      let canZero = false
      let canReduce = false
      const descParts: string[] = []
      const redConds: string[] = []

      if (hasReducePerf) {
        if (rAura && auraDmg !== null && auraDmg > 0) {
          canReduce = true
          if (rAura.num !== null) {
            const rem = Math.max(0, auraDmg - rAura.num)
            if (rem === 0) canZero = true
            descParts.push(`オーラ軽減-${rAura.num}（残${rem}）`)
          } else {
            descParts.push(`オーラ軽減-${rAura.raw}`)
          }
          if (rAura.cond) redConds.push(rAura.cond)
        }
        if (rLife && lifeDmg !== null && lifeDmg > 0) {
          canReduce = true
          if (rLife.num !== null) {
            const rem = Math.max(0, lifeDmg - rLife.num)
            if (rem === 0) canZero = true
            descParts.push(`ライフ軽減-${rLife.num}（残${rem}）`)
          } else {
            descParts.push(`ライフ軽減-${rLife.raw}`)
          }
          if (rLife.cond) redConds.push(rLife.cond)
        }
      } else {
        const target = String(reduceTag?.params.target ?? 'both')
        const amount = Number(reduceTag?.params.amount ?? 1)
        if ((target === 'both' || target === 'aura') && auraDmg !== null && auraDmg > 0) {
          canReduce = true
          if (auraDmg - amount <= 0) canZero = true
        }
        if ((target === 'both' || target === 'life') && lifeDmg !== null && lifeDmg > 0) {
          canReduce = true
          if (lifeDmg - amount <= 0) canZero = true
        }
        descParts.push(describeReduceOutcome(attack.version, target, amount))
      }

      if (canReduce) {
        const level: 4 | 5 = canZero ? 4 : 5
        const text = descParts.join('\n')
        const redCondLines: string[] = []
        if (
          hasReducePerf &&
          rAura &&
          auraDmg !== null &&
          auraDmg > 0 &&
          rLife &&
          lifeDmg !== null &&
          lifeDmg > 0 &&
          (rAura.cond || rLife.cond)
        ) {
          redCondLines.push(`オーラ軽減【${rAura.raw}】${rAura.cond ? `：${rAura.cond}` : ''}`)
          redCondLines.push(`ライフ軽減【${rLife.raw}】${rLife.cond ? `：${rLife.cond}` : ''}`)
        } else if (redConds.length > 0) {
          redCondLines.push([...new Set(redConds)].join(' / '))
        }
        rows.push({
          reaction: cand,
          counterLevel: level,
          outcomeType: 'reduce',
          conditionsText: buildCondText(redCondLines),
          resultText: override ? `${text}｜${override.note}` : text,
          isOverride: Boolean(override),
          overrideNote: override?.note,
        })
        addedAny = true
      }
    }

    // Level 6: 対応でオーラ・ライフの回復ができる
    if (perf.recoverAura || perf.recoverLife || recoveryTag) {
      const recParts: string[] = []
      const recConds: string[] = []
      if (perf.recoverAura) {
        recParts.push(`オーラ回復+${perf.recoverAura.raw}`)
        if (perf.recoverAura.cond) recConds.push(perf.recoverAura.cond)
      }
      if (perf.recoverLife) {
        recParts.push(`ライフ回復+${perf.recoverLife.raw}`)
        if (perf.recoverLife.cond) recConds.push(perf.recoverLife.cond)
      }
      if (recParts.length === 0) recParts.push('回復対応')
      const recCondLines: string[] = []
      if (perf.recoverAura && perf.recoverLife && (perf.recoverAura.cond || perf.recoverLife.cond)) {
        recCondLines.push(
          `オーラ回復【${perf.recoverAura.raw}】${perf.recoverAura.cond ? `：${perf.recoverAura.cond}` : ''}`
        )
        recCondLines.push(
          `ライフ回復【${perf.recoverLife.raw}】${perf.recoverLife.cond ? `：${perf.recoverLife.cond}` : ''}`
        )
      } else if (recConds.length > 0) {
        recCondLines.push([...new Set(recConds)].join(' / '))
      }
      rows.push({
        reaction: cand,
        counterLevel: 6,
        outcomeType: 'recover',
        conditionsText: buildCondText(recCondLines),
        resultText: recParts.join('\n'),
        isOverride: false,
      })
      addedAny = true
    }

    if (!addedAny && override) {
      rows.push({
        reaction: cand,
        outcomeType: 'override',
        conditionsText: buildCondText(),
        resultText: override.note,
        isOverride: true,
        overrideNote: override.note,
      })
    }
  }

  rows.sort((a, b) => {
    const la = a.counterLevel ?? 99
    const lb = b.counterLevel ?? 99
    if (la !== lb) return la - lb
    return a.reaction.megami.sortOrder - b.reaction.megami.sortOrder
  })

  return { unblockable: false, rows, attackNotes }
}

export function generateReactionNegations(
  reaction: ResolvedCard,
  availableCards: ResolvedCard[]
): ReactionNegationRow[] {
  const isReaction =
    reaction.version.subtypes.includes('reaction') ||
    reaction.tags.some((t) =>
      ['negate_attack', 'shift_range', 'reduce_damage'].includes(t.tagCode)
    )
  if (!isReaction) return []

  const hasFlareReq =
    reaction.tags.some((t) => t.tagCode === 'requires_flare_min') ||
    (reaction.version.flareCost !== null && reaction.version.flareCost >= 3)
  const hasAuraMax = reaction.tags.some(
    (t) => t.tagCode === 'requires_aura_max' || t.tagCode === 'hassou'
  )
  const hasStateReq = reaction.tags.some(
    (t) => t.tagCode === 'requires_state' || t.tagCode === 'kyouchi'
  )
  const hasConcReq = reaction.tags.some(
    (t) => t.tagCode === 'requires_concentration' || t.tagCode === 'self_conc_minus'
  )
  const hasHandReq = reaction.tags.some((t) => t.tagCode === 'requires_hand')
  const hasRangeReq = reaction.tags.some(
    (t) => t.tagCode === 'requires_range_in' || t.tagCode === 'range_restriction'
  )
  const hasShift = reaction.tags.some((t) => t.tagCode === 'shift_range')

  const rows: ReactionNegationRow[] = []
  const seen = new Set<string>()

  const pushRow = (
    cand: ResolvedCard,
    timing: TimingKind,
    reason: string,
    matchedCondition: string
  ) => {
    const key = `${cand.version.id}::${timing}::${matchedCondition}`
    if (seen.has(key)) return
    seen.add(key)
    rows.push({
      card: cand,
      timing,
      timingLabel: TIMING_LABELS[timing],
      reason,
      matchedCondition,
    })
  }

  const isPartsCard = (c: ResolvedCard) =>
    c.card.slot.startsWith('CP') || c.card.slot.startsWith('MP')

  for (const cand of availableCards) {
    if (cand.isBanned) continue
    if (cand.card.slug === reaction.card.slug) continue

    const isActionOrGrant =
      (cand.version.cardType === 'action' || cand.version.cardType === 'grant') &&
      cand.card.kind !== 'object'
    const canApplyUnblockable =
      isActionOrGrant && (!isPartsCard(cand) || isPartsCard(reaction))

    for (const tag of cand.tags) {
      const timing: TimingKind = tag.timing ?? 'before_attack'
      const p = tag.params
      const summary = typeof p.summary === 'string' ? p.summary : ''

      const matchesUnblockableTag =
        tag.tagCode === 'unblockable' ||
        (tag.tagCode === 'unblockable_normal' && reaction.card.kind === 'normal') ||
        (tag.tagCode === 'unblockable_trump' && reaction.card.kind === 'trump') ||
        (tag.tagCode === 'unblockable_attack' && reaction.version.cardType === 'attack') ||
        (tag.tagCode === 'unblockable_action' && reaction.version.cardType === 'action') ||
        (tag.tagCode === 'unblockable_grant' && reaction.version.cardType === 'grant')

      if (matchesUnblockableTag && canApplyUnblockable) {
        pushRow(
          cand,
          tag.timing ?? 'before_attack',
          summary || '対応不可により対応札を使用不能にする',
          '対応全般'
        )
      }

      if (tag.tagCode === 'range_adjust_other' && (hasShift || hasRangeReq)) {
        pushRow(
          cand,
          tag.timing ?? 'on_attack',
          summary || '距離拡大により間合回避をすり抜ける',
          hasShift ? '間合移動（ステップ対応）' : '間合条件'
        )
      }

      if ((tag.tagCode === 'opp_flare_minus' || tag.tagCode === 'destroy_flare') && hasFlareReq) {
        pushRow(
          cand,
          timing,
          summary || '相手のフレアを減らして発動条件を下回る',
          '必要フレア条件'
        )
      }

      if (tag.tagCode === 'opp_aura_plus' && hasAuraMax) {
        pushRow(
          cand,
          tag.timing ?? 'state',
          summary || '相手のオーラを増やして条件（八相等）を外す',
          'オーラ上限条件（八相）'
        )
      }

      if (tag.tagCode === 'grant_to_next_attack') {
        const grant = String(p.grant ?? '')
        if (grant === 'unblockable' && canApplyUnblockable) {
          pushRow(
            cand,
            tag.timing ?? 'before_attack',
            summary || '次の攻撃に対応不可を付与',
            '対応全般'
          )
        } else if (grant === 'range_expand' && (hasShift || hasRangeReq)) {
          pushRow(
            cand,
            tag.timing ?? 'on_attack',
            summary || '距離拡大により間合回避をすり抜ける',
            hasShift ? '間合移動（ステップ対応）' : '間合条件'
          )
        }
      }

      if (tag.tagCode === 'move_resource') {
        const from = String(p.from ?? '')
        const to = String(p.to ?? '')
        if (hasFlareReq && from === 'opp_flare') {
          pushRow(
            cand,
            timing,
            summary || '相手のフレアを減らして発動条件を下回る',
            '必要フレア条件'
          )
        }
        if (hasAuraMax && to === 'opp_aura') {
          pushRow(
            cand,
            tag.timing ?? 'state',
            summary || '相手のオーラを増やして条件（八相等）を外す',
            'オーラ上限条件（八相）'
          )
        }
      }

      if (tag.tagCode === 'modify_concentration' || tag.tagCode === 'opp_cower') {
        const target = String(p.target ?? 'opp')
        const delta = p.delta !== undefined ? Number(p.delta) : -1
        if ((hasConcReq || hasStateReq) && target === 'opp' && delta < 0) {
          pushRow(
            cand,
            tag.timing ?? 'state',
            summary || '集中力を奪い状態条件を崩す',
            '集中力・状態条件'
          )
        }
      }

      if ((tag.tagCode === 'hand_interference' || tag.tagCode === 'destroy_hand') && hasHandReq) {
        pushRow(
          cand,
          tag.timing ?? 'before_attack',
          summary || '手札枚数・内容を崩す',
          '手札条件'
        )
      }
    }
  }

  const timingOrder: Record<TimingKind, number> = {
    before_attack: 0,
    on_attack: 1,
    state: 2,
  }
  rows.sort((a, b) => {
    const tDiff = timingOrder[a.timing] - timingOrder[b.timing]
    if (tDiff !== 0) return tDiff
    return a.card.megami.sortOrder - b.card.megami.sortOrder
  })

  return rows
}

export function getVersionRanges(
  v: Pick<CardVersion, 'ranges' | 'rangeMin' | 'rangeMax'>
): number[] {
  if (Array.isArray(v.ranges) && v.ranges.length > 0) return v.ranges
  if (v.rangeMin !== null && v.rangeMax !== null) {
    const res: number[] = []
    for (let n = v.rangeMin; n <= v.rangeMax; n++) res.push(n)
    return res
  }
  return []
}

export function computeRangeMap(
  rangeMin: number | null,
  rangeMax: number | null,
  expandFar = 0,
  expandNear = 0,
  ranges?: number[]
): RangeMapCell[] {
  const baseList =
    ranges && ranges.length > 0
      ? ranges
      : rangeMin !== null && rangeMax !== null
        ? Array.from({ length: rangeMax - rangeMin + 1 }, (_, i) => rangeMin + i)
        : []
  if (baseList.length === 0) return []

  const baseSet = new Set(baseList)
  const expandedSet = new Set<number>()
  for (const b of baseList) {
    const lo = Math.max(0, b - expandNear)
    const hi = Math.min(10, b + expandFar)
    for (let n = lo; n <= hi; n++) expandedSet.add(n)
  }

  const cells: RangeMapCell[] = []
  for (let r = 0; r <= 10; r++) {
    const inBaseRange = baseSet.has(r)
    const inExpandedRange = expandedSet.has(r)
    const evadableByAway1 = inExpandedRange && !expandedSet.has(r + 1)
    const evadableByToward1 = inExpandedRange && !expandedSet.has(r - 1)

    let status: RangeMapCell['status'] = 'out'
    let symbol = '－'
    let label = '適正外'

    if (inExpandedRange) {
      if (!inBaseRange) {
        status = 'expanded_only'
        symbol = '◆'
        label = '距離拡大時のみ命中'
      } else if (evadableByAway1 || evadableByToward1) {
        status = 'evadable'
        symbol = '△'
        label =
          evadableByAway1 && evadableByToward1
            ? '離脱1・接近1どちらでも回避可'
            : evadableByAway1
              ? '離脱1ステップで回避可'
              : '接近1ステップで回避可'
      } else {
        status = 'locked'
        symbol = '●'
        label = '1歩ステップでは回避不可'
      }
    }

    cells.push({
      range: r,
      inBaseRange,
      inExpandedRange,
      evadableByAway1,
      evadableByToward1,
      status,
      symbol,
      label,
    })
  }
  return cells
}

export function evaluateBoardState(reaction: ResolvedCard, board: BoardState): BoardPlayability {
  const reasons: string[] = []

  if (reaction.version.flareCost !== null && board.opponentFlare < reaction.version.flareCost) {
    reasons.push(`フレア不足（必要${reaction.version.flareCost} / 現在${board.opponentFlare}）`)
  }

  for (const tag of reaction.tags) {
    const p = tag.params
    switch (tag.tagCode) {
      case 'requires_flare_min': {
        const min = Number(p.min ?? 0)
        if (board.opponentFlare < min) {
          reasons.push(`フレア条件未達（必要${min} / 現在${board.opponentFlare}）`)
        }
        break
      }
      case 'requires_aura_max':
      case 'hassou': {
        const max = Number(p.max ?? 1)
        if (board.opponentAura > max) {
          reasons.push(`オーラ条件外（${max}以下が必要 / 現在${board.opponentAura}）`)
        }
        break
      }
      case 'requires_life_max': {
        const max = Number(p.max ?? 0)
        if (board.opponentLife > max) {
          reasons.push(`ライフ条件外（${max}以下が必要 / 現在${board.opponentLife}）`)
        }
        break
      }
      case 'requires_range_in': {
        const min = Number(p.min ?? 0)
        const max = Number(p.max ?? 10)
        if (board.currentRange < min || board.currentRange > max) {
          reasons.push(`間合条件外（間合${min}〜${max}が必要 / 現在${board.currentRange}）`)
        }
        break
      }
      case 'requires_concentration': {
        const min = Number(p.min ?? 1)
        if (board.opponentConcentration < min) {
          reasons.push(`集中力不足（必要${min} / 現在${board.opponentConcentration}）`)
        }
        break
      }
      case 'requires_state': {
        const state = String(p.state ?? '')
        if (state === '境地' && board.opponentConcentration < 2) {
          reasons.push(`《境地》未達（集中力2以上が必要 / 現在${board.opponentConcentration}）`)
        }
        break
      }
      case 'requires_hand': {
        const min = Number(p.min ?? 1)
        if (board.opponentHandCount < min) {
          reasons.push(`手札不足（必要${min} / 現在${board.opponentHandCount}）`)
        }
        break
      }
      case 'shift_range': {
        const dir = String(p.direction ?? 'away')
        if (dir === 'away' && board.currentRange >= 10) {
          reasons.push('現在間合10のためこれ以上遠ざかれません')
        }
        break
      }
      default:
        break
    }
  }

  return {
    playable: reasons.length === 0,
    reasons,
  }
}

export function getEffectiveTagsForMode(
  tags: CardVersionTag[],
  mode?: string | null
): CardVersionTag[] {
  if (!mode) return tags
  return tags.filter((t) => !t.mode || t.mode === mode)
}

export function resolveCardForMode(resolved: ResolvedCard, modeCode: string): ResolvedCard {
  const m = resolved.version.modes?.find((x) => x.mode === modeCode)
  if (!m) return resolved
  return {
    ...resolved,
    version: {
      ...resolved.version,
      cardType: m.cardType ?? resolved.version.cardType,
      subtypes: m.subtypes ?? resolved.version.subtypes,
      ranges: m.ranges,
      rangeMin: m.rangeMin,
      rangeMax: m.rangeMax,
      auraDamage: m.auraDamage,
      lifeDamage: m.lifeDamage,
      chargeCost: m.chargeCost ?? resolved.version.chargeCost,
      effectText: m.effectText || resolved.version.effectText,
      modes: undefined,
    },
    tags: getEffectiveTagsForMode(resolved.tags, modeCode),
  }
}

export function searchCards(cards: ResolvedCard[], filter: CardSearchFilter): ResolvedCard[] {
  const queryTerms = (filter.query ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)

  const tagNameToCodes = new Map<string, Set<string>>()
  if (filter.availableTags && filter.availableTags.length > 0) {
    const childrenByParent = new Map<string, string[]>()
    for (const t of filter.availableTags) {
      if (t.parentCode) {
        const list = childrenByParent.get(t.parentCode) ?? []
        list.push(t.code)
        childrenByParent.set(t.parentCode, list)
      }
    }
    const collectDescendants = (code: string, acc: Set<string>) => {
      if (acc.has(code)) return
      acc.add(code)
      for (const child of childrenByParent.get(code) ?? []) {
        collectDescendants(child, acc)
      }
    }
    for (const t of filter.availableTags) {
      const key = t.name.trim().toLowerCase()
      if (!key) continue
      const set = tagNameToCodes.get(key) ?? new Set<string>()
      collectDescendants(t.code, set)
      tagNameToCodes.set(key, set)
    }
  }
  const rangeMinFilter = filter.rangeMin ?? null
  const rangeMaxFilter = filter.rangeMax ?? rangeMinFilter
  const filterRanges: number[] | null =
    filter.ranges && filter.ranges.length > 0
      ? filter.ranges
      : rangeMinFilter !== null && rangeMaxFilter !== null
        ? Array.from(
            {
              length:
                Math.max(rangeMinFilter, rangeMaxFilter) -
                Math.min(rangeMinFilter, rangeMaxFilter) +
                1,
            },
            (_, i) => Math.min(rangeMinFilter, rangeMaxFilter) + i
          )
        : null

  const kindFilters = new Set<string>([
    ...(filter.kinds ?? []),
    ...(filter.kind ? [filter.kind] : []),
  ])
  const cardTypeFilters = new Set<CardVersion['cardType']>([
    ...(filter.cardTypes ?? []),
    ...(filter.cardType ? [filter.cardType] : []),
  ])
  const subtypeFilters = new Set<string>([
    ...(filter.subtypes ?? []),
    ...(filter.subtype ? [filter.subtype] : []),
  ])
  const modeFilters = new Set<string>([
    ...(filter.modes ?? []),
    ...(filter.mode ? [filter.mode] : []),
  ])

  const matchesSlice = (
    item: ResolvedCard,
    slice: {
      cardType: CardVersion['cardType']
      subtypes: string[]
      ranges: number[]
      rangeMin: number | null
      rangeMax: number | null
      auraDamage: number | null
      lifeDamage: number | null
      chargeCost: number | null
      effectText: string
      tags: CardVersionTag[]
    }
  ): boolean => {
    if (cardTypeFilters.size > 0 && !cardTypeFilters.has(slice.cardType)) return false
    if (subtypeFilters.size > 0) {
      const hasSubtype =
        slice.subtypes.some((s) => subtypeFilters.has(s)) ||
        slice.tags.some((t) => subtypeFilters.has(t.tagCode))
      if (!hasSubtype) return false
    }

    if (filterRanges && filterRanges.length > 0) {
      const vRanges = getVersionRanges(slice)
      if (vRanges.length === 0) return false
      const rSet = new Set(vRanges)
      const mode = filter.rangeMode ?? 'contains'
      if (mode === 'contains') {
        if (!filterRanges.every((n) => rSet.has(n))) return false
      } else if (mode === 'overlaps') {
        if (!filterRanges.some((n) => rSet.has(n))) return false
      } else if (mode === 'exact') {
        if (vRanges.length !== filterRanges.length || !filterRanges.every((n) => rSet.has(n))) {
          return false
        }
      }
    }

    if (filter.minAuraDamage !== null && filter.minAuraDamage !== undefined) {
      if (slice.auraDamage === null || slice.auraDamage < filter.minAuraDamage) return false
    }
    if (filter.maxAuraDamage !== null && filter.maxAuraDamage !== undefined) {
      if (slice.auraDamage === null || slice.auraDamage > filter.maxAuraDamage) return false
    }
    if (filter.minLifeDamage !== null && filter.minLifeDamage !== undefined) {
      if (slice.lifeDamage === null || slice.lifeDamage < filter.minLifeDamage) return false
    }
    if (filter.maxLifeDamage !== null && filter.maxLifeDamage !== undefined) {
      if (slice.lifeDamage === null || slice.lifeDamage > filter.maxLifeDamage) return false
    }
    if (filter.minChargeCost !== null && filter.minChargeCost !== undefined) {
      if (slice.chargeCost === null || slice.chargeCost < filter.minChargeCost) return false
    }
    if (filter.maxChargeCost !== null && filter.maxChargeCost !== undefined) {
      if (slice.chargeCost === null || slice.chargeCost > filter.maxChargeCost) return false
    }

    if (filter.tagCodes && filter.tagCodes.length > 0) {
      const owned = new Set(slice.tags.map((t) => t.tagCode))
      for (const reqTag of filter.tagCodes) {
        if (!owned.has(reqTag)) return false
      }
    }

    if (queryTerms.length > 0) {
      const hay = [
        item.card.name,
        item.card.reading ?? '',
        item.megami.name,
        item.variant.title ?? '',
        item.version.effectText,
        slice.effectText,
      ]
        .join(' ')
        .toLowerCase()

      const matchesTerm = (term: string): boolean => {
        const statsMatch = term.match(/^(\d+|-)\/(\d+|-)$/)
        if (statsMatch) {
          if (slice.cardType !== 'attack') return false
          const auraReq = statsMatch[1] === '-' ? null : Number(statsMatch[1])
          const lifeReq = statsMatch[2] === '-' ? null : Number(statsMatch[2])
          return slice.auraDamage === auraReq && slice.lifeDamage === lifeReq
        }

        const rangeSpanMatch = term.match(/^(\d+)[-〜~](\d+)$/)
        if (rangeSpanMatch) {
          if (slice.cardType !== 'attack') return false
          const a = Number(rangeSpanMatch[1])
          const b = Number(rangeSpanMatch[2])
          const lo = Math.min(a, b)
          const hi = Math.max(a, b)
          if (lo < 0 || hi > 10) return false
          const vRanges = getVersionRanges(slice)
          if (vRanges.length !== hi - lo + 1) return false
          const rSet = new Set(vRanges)
          for (let n = lo; n <= hi; n++) {
            if (!rSet.has(n)) return false
          }
          return true
        }

        const rangeListMatch = term.match(/^(\d+(?:,\d+)+)$/)
        if (rangeListMatch) {
          if (slice.cardType !== 'attack') return false
          const expected = [...new Set(rangeListMatch[1].split(',').map(Number))]
          if (expected.some((n) => n < 0 || n > 10)) return false
          const vRanges = getVersionRanges(slice)
          if (vRanges.length !== expected.length) return false
          const rSet = new Set(vRanges)
          return expected.every((n) => rSet.has(n))
        }

        if (hay.includes(term)) return true
        const matchedTagCodes = tagNameToCodes.get(term)
        if (matchedTagCodes && slice.tags.some((t) => matchedTagCodes.has(t.tagCode))) {
          return true
        }
        return false
      }

      if (!queryTerms.every(matchesTerm)) return false
    }

    return true
  }

  const filtered = cards.filter((item) => {
    const v = item.version
    if (filter.variantSlugs && filter.variantSlugs.length > 0) {
      if (!filter.variantSlugs.some((vs) => cardHasVariant(item.card, vs))) return false
    } else if (filter.variantSlug && !cardHasVariant(item.card, filter.variantSlug)) {
      return false
    }
    if (
      !filter.includeObjects &&
      !kindFilters.has('object') &&
      item.card.kind === 'object'
    ) {
      return false
    }
    if (kindFilters.size > 0) {
      const matchKind =
        kindFilters.has(item.card.kind) ||
        (kindFilters.has('extra') && Boolean(item.card.isExtra || v.isExtra))
      if (!matchKind) return false
    }
    if (filter.minFlareCost !== null && filter.minFlareCost !== undefined) {
      if (v.flareCost === null || v.flareCost < filter.minFlareCost) return false
    }
    if (filter.maxFlareCost !== null && filter.maxFlareCost !== undefined) {
      if (v.flareCost === null || v.flareCost > filter.maxFlareCost) return false
    }

    const modes = v.modes ?? []
    if (modes.length > 0) {
      const targetModes =
        modeFilters.size > 0 ? modes.filter((m) => modeFilters.has(m.mode)) : modes
      if (targetModes.length === 0) return false
      return targetModes.some((m) =>
        matchesSlice(item, {
          cardType: m.cardType ?? v.cardType,
          subtypes: m.subtypes ?? v.subtypes,
          ranges: m.ranges,
          rangeMin: m.rangeMin,
          rangeMax: m.rangeMax,
          auraDamage: m.auraDamage,
          lifeDamage: m.lifeDamage,
          chargeCost: m.chargeCost ?? v.chargeCost,
          effectText: m.effectText,
          tags: getEffectiveTagsForMode(item.tags, m.mode),
        })
      )
    }

    if (modeFilters.size > 0) return false
    return matchesSlice(item, {
      cardType: v.cardType,
      subtypes: v.subtypes,
      ranges: v.ranges,
      rangeMin: v.rangeMin,
      rangeMax: v.rangeMax,
      auraDamage: v.auraDamage,
      lifeDamage: v.lifeDamage,
      chargeCost: v.chargeCost,
      effectText: v.effectText,
      tags: item.tags,
    })
  })

  const getMetric = (v: CardVersion, kind: 'rangeMin' | 'auraDamage' | 'lifeDamage'): number => {
    const modes = v.modes ?? []
    if (modes.length === 0) {
      if (kind === 'rangeMin') return v.rangeMin ?? 99
      if (kind === 'auraDamage') return v.auraDamage ?? -1
      return v.lifeDamage ?? -1
    }
    const targetModes =
      modeFilters.size > 0 ? modes.filter((m) => modeFilters.has(m.mode)) : modes
    if (kind === 'rangeMin') {
      const vals = targetModes.map((m) => m.rangeMin).filter((x): x is number => x !== null)
      return vals.length > 0 ? Math.min(...vals) : 99
    }
    if (kind === 'auraDamage') {
      const vals = targetModes.map((m) => m.auraDamage).filter((x): x is number => x !== null)
      return vals.length > 0 ? Math.max(...vals) : -1
    }
    const vals = targetModes.map((m) => m.lifeDamage).filter((x): x is number => x !== null)
    return vals.length > 0 ? Math.max(...vals) : -1
  }

  const sortBy = filter.sortBy ?? 'name'
  filtered.sort((a, b) => {
    if (sortBy === 'rangeMin') {
      return getMetric(a.version, 'rangeMin') - getMetric(b.version, 'rangeMin')
    }
    if (sortBy === 'auraDamage') {
      return getMetric(b.version, 'auraDamage') - getMetric(a.version, 'auraDamage')
    }
    if (sortBy === 'lifeDamage') {
      return getMetric(b.version, 'lifeDamage') - getMetric(a.version, 'lifeDamage')
    }
    if (sortBy === 'flareCost') {
      return (a.version.flareCost ?? 99) - (b.version.flareCost ?? 99)
    }
    if (a.megami.sortOrder !== b.megami.sortOrder) {
      return a.megami.sortOrder - b.megami.sortOrder
    }
    return a.card.slot.localeCompare(b.card.slot)
  })

  return filtered
}

function formatRangeList(list: number[]): string {
  if (list.length === 0) return '-'
  const parts: string[] = []
  let start = list[0]
  let end = list[0]
  for (let i = 1; i < list.length; i++) {
    if (list[i] === end + 1) {
      end = list[i]
    } else {
      parts.push(start === end ? `${start}` : `${start}-${end}`)
      start = list[i]
      end = list[i]
    }
  }
  parts.push(start === end ? `${start}` : `${start}-${end}`)
  return parts.join(', ')
}

export function formatRange(v: CardVersion): string {
  if (v.modes && v.modes.length > 0) {
    const parts = v.modes
      .map((m) => {
        const r = formatRangeList(getVersionRanges(m))
        return r === '-' ? null : `${m.modeLabel}:${r}`
      })
      .filter((x): x is string => x !== null)
    return parts.length > 0 ? parts.join(' / ') : '-'
  }
  return formatRangeList(getVersionRanges(v))
}

export function formatSimpleRange(v: CardVersion): string {
  const formatCompact = (list: number[]) => formatRangeList(list).replace(/,\s+/g, ',')
  if (v.modes && v.modes.length > 0) {
    const validModes = v.modes.filter(
      (m) => m.ranges.length > 0 || (m.rangeMin !== null && m.rangeMax !== null)
    )
    const allModesIdentical =
      validModes.length > 1 &&
      validModes.every((m) => {
        const a = getVersionRanges(validModes[0])
        const b = getVersionRanges(m)
        return a.length === b.length && a.every((val, idx) => val === b[idx])
      })
    if (allModesIdentical) {
      return formatCompact(getVersionRanges(validModes[0]))
    }
    const parts = validModes
      .map((m) => {
        const r = formatCompact(getVersionRanges(m))
        return r === '-' ? null : `${shortModeLabel(m.modeLabel)}:${r}`
      })
      .filter((x): x is string => x !== null)
    return parts.length > 0 ? parts.join(' / ') : '-'
  }
  return formatCompact(getVersionRanges(v))
}

export function shortModeLabel(modeLabel: string): string {
  return modeLabel === '全力化' ? '全力' : modeLabel
}

export function formatDamageParts(v: CardVersion): string[] {
  if (v.modes && v.modes.length > 0) {
    return v.modes
      .map((m) => {
        const ct = m.cardType ?? v.cardType
        if (ct !== 'attack') return null
        const a = m.auraDamage !== null ? String(m.auraDamage) : '-'
        const l = m.lifeDamage !== null ? String(m.lifeDamage) : '-'
        return `${shortModeLabel(m.modeLabel)}:${a}/${l}`
      })
      .filter((x): x is string => x !== null)
  }
  if (v.cardType !== 'attack') return []
  const a = v.auraDamage !== null ? String(v.auraDamage) : '-'
  const l = v.lifeDamage !== null ? String(v.lifeDamage) : '-'
  return [`${a}/${l}`]
}

export function formatDamage(v: CardVersion): string {
  const parts = formatDamageParts(v)
  return parts.length > 0 ? parts.join(' / ') : '-'
}

export function parseObtainFrom(obtainFrom: string | null | undefined): string[] {
  if (!obtainFrom) return []
  return obtainFrom
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function cardKindLabel(kind: Card['kind']): string {
  if (kind === 'normal') return '通常札'
  if (kind === 'trump') return '切札'
  if (kind === 'object') return '効果攻撃'
  return 'その他'
}

export function cardKindSimpleLabel(kind: Card['kind'], flareCost?: number | null): string {
  if (kind === 'normal') return '通常'
  if (kind === 'trump') {
    return flareCost !== null && flareCost !== undefined ? `切札：${flareCost}` : '切札'
  }
  if (kind === 'object') return '生成'
  return '他'
}

export function cardTypeLabel(type: CardVersion['cardType']): string {
  if (type === 'attack') return '攻撃'
  if (type === 'action') return '行動'
  if (type === 'grant') return '付与'
  if (type === 'variable') return '不定'
  return 'その他'
}

export function formatSimpleAttackSummary(v: CardVersion): string {
  const formatCompact = (list: number[]) => formatRangeList(list).replace(/,\s+/g, ',')
  const dmgOf = (aura: number | null, life: number | null) =>
    `${aura !== null ? String(aura) : '-'}/${life !== null ? String(life) : '-'}`

  if (v.modes && v.modes.length > 0) {
    const attackModes = v.modes.filter((m) => (m.cardType ?? v.cardType) === 'attack')
    if (attackModes.length > 0) {
      const modeRanges = attackModes.map((m) => formatCompact(getVersionRanges(m)))
      const allRangesIdentical =
        attackModes.length > 1 && modeRanges.every((r) => r === modeRanges[0])
      if (allRangesIdentical) {
        const sharedRange = modeRanges[0]
        const dmgParts = attackModes
          .map((m) => `${shortModeLabel(m.modeLabel)} ${dmgOf(m.auraDamage, m.lifeDamage)}`)
          .join(' ｜ ')
        return sharedRange !== '-' ? `${sharedRange} ${dmgParts}` : dmgParts
      }
      return attackModes
        .map((m, idx) => {
          const r = modeRanges[idx]
          const dmg = dmgOf(m.auraDamage, m.lifeDamage)
          const label = shortModeLabel(m.modeLabel)
          return r !== '-' ? `${label} ${r} ${dmg}` : `${label} ${dmg}`
        })
        .join(' ｜ ')
    }
  }

  const r = formatSimpleRange(v)
  const dmg = dmgOf(v.auraDamage, v.lifeDamage)
  return r !== '-' ? `${r} ${dmg}` : dmg
}

export function cardTypeSimpleLabel(
  type: CardVersion['cardType'],
  chargeCost?: number | null,
  rangeText?: string | null
): string {
  if (type === 'attack') {
    return rangeText && rangeText !== '-' ? `攻：${rangeText}` : '攻'
  }
  if (type === 'action') return '行'
  if (type === 'grant') {
    return chargeCost !== null && chargeCost !== undefined ? `付：${chargeCost}` : '付'
  }
  if (type === 'variable') return '不'
  return '他'
}

export function subtypeLabel(sub: string): string {
  const map: Record<string, string> = {
    reaction: '対応',
    full_power: '全力',
    variable: '不定',
    setup: '設置',
    unblockable: '対応不可',
    terminal: '終端',
  }
  return map[sub] ?? sub
}

export function subtypeSimpleLabel(sub: string): string {
  const map: Record<string, string> = {
    reaction: '対',
    full_power: '全',
    variable: '不',
  }
  return map[sub] ?? subtypeLabel(sub)
}

export function formatLabel(fmt: FormatCode): string {
  if (fmt === 'kigen') return '起源戦'
  if (fmt === 'kanzen') return '完全戦'
  return '古典戦'
}

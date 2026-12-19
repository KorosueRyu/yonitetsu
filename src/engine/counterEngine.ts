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

function describeRangeShiftOutcome(
  attackMin: number,
  attackMax: number,
  direction: 'away' | 'toward' | 'both',
  width: number
): { evadable: boolean; text: string } {
  const awayRanges: number[] = []
  const towardRanges: number[] = []

  for (let r = attackMin; r <= attackMax; r++) {
    if (direction === 'away' || direction === 'both') {
      const moved = Math.min(10, r + width)
      if (moved < attackMin || moved > attackMax) {
        awayRanges.push(r)
      }
    }
    if (direction === 'toward' || direction === 'both') {
      const moved = Math.max(0, r - width)
      if (moved < attackMin || moved > attackMax) {
        towardRanges.push(r)
      }
    }
  }

  const parts: string[] = []
  if (awayRanges.length > 0) {
    parts.push(`間合${awayRanges.join('・')}で打たれた場合のみ不発（離脱+${width}）`)
  }
  if (towardRanges.length > 0) {
    parts.push(`間合${towardRanges.join('・')}で打たれた場合のみ不発（接近-${width}）`)
  }

  if (parts.length === 0) {
    return {
      evadable: false,
      text: `回避不可（適正間合${attackMin}〜${attackMax}に対し移動幅${width}では外に出ない）`,
    }
  }

  return { evadable: true, text: parts.join(' / ') }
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

export function generateAttackCounters(
  catalog: CatalogData,
  attack: ResolvedCard,
  availableCards: ResolvedCard[],
  options?: { filterVariantSlugs?: string[]; rangeExpandFar?: number; rangeExpandNear?: number }
): AttackCountersResult {
  const isUnblockable =
    attack.version.subtypes.includes('unblockable') ||
    attack.tags.some((t) => t.tagCode === 'unblockable')

  const attackNotes = catalog.counterOverrides.filter(
    (o) => o.attackVersionId === attack.version.id && o.reactionVersionId === null
  )

  if (isUnblockable || attack.version.cardType !== 'attack') {
    return { unblockable: isUnblockable, rows: [], attackNotes }
  }

  const expandFar = options?.rangeExpandFar ?? 0
  const expandNear = options?.rangeExpandNear ?? 0
  const effectiveMin =
    attack.version.rangeMin !== null ? Math.max(0, attack.version.rangeMin - expandNear) : null
  const effectiveMax =
    attack.version.rangeMax !== null ? Math.min(10, attack.version.rangeMax + expandFar) : null

  const filterSet =
    options?.filterVariantSlugs && options.filterVariantSlugs.length > 0
      ? new Set(options.filterVariantSlugs)
      : null

  const rows: CounterTableRow[] = []

  for (const cand of availableCards) {
    if (cand.isBanned) continue
    if (
      filterSet &&
      !cand.card.appearances?.some((a) => filterSet.has(a.variantSlug)) &&
      !filterSet.has(cand.variant.slug)
    ) {
      continue
    }

    const spec = catalog.reactionSpecs?.find((s) => s.cardVersionId === cand.version.id)
    const isReaction =
      cand.version.subtypes.includes('reaction') ||
      Boolean(spec) ||
      cand.tags.some((t) =>
        ['negate_attack', 'shift_range', 'reduce_damage'].includes(t.tagCode)
      )
    if (!isReaction) continue

    const override = catalog.counterOverrides.find(
      (o) => o.attackVersionId === attack.version.id && o.reactionVersionId === cand.version.id
    )

    const negateTag = cand.tags.find((t) => t.tagCode === 'negate_attack')
    const shiftTag = cand.tags.find((t) => t.tagCode === 'shift_range')
    const reduceTag = cand.tags.find((t) => t.tagCode === 'reduce_damage')

    const baseCondRaw = formatConditionTags(cand.tags)
    const baseCond =
      baseCondRaw === 'なし' && spec?.conditionNote ? spec.conditionNote : baseCondRaw
    const trumpNote = cand.version.flareCost !== null ? `消費フレア${cand.version.flareCost}` : null
    const conditionsText =
      baseCond === 'なし'
        ? trumpNote ?? 'なし'
        : trumpNote && !baseCond.includes('フレア')
          ? `${baseCond}（${trumpNote}）`
          : baseCond

    if (override && override.outcome === 'ineffective') {
      continue
    }

    if (negateTag) {
      rows.push({
        reaction: cand,
        outcomeType: 'negate',
        conditionsText,
        resultText: override ? override.note : '完全無効（攻撃を打ち消す）',
        isOverride: Boolean(override),
        overrideNote: override?.note,
      })
      continue
    }

    if ((shiftTag || spec?.stepDirection) && effectiveMin !== null && effectiveMax !== null) {
      const dir =
        spec?.stepDirection ??
        (shiftTag?.params.direction as 'away' | 'toward' | 'both') ??
        'away'
      const width = spec?.stepWidth ?? Number(shiftTag?.params.width ?? 1)
      const shiftRes = describeRangeShiftOutcome(effectiveMin, effectiveMax, dir, width)
      if (shiftRes.evadable || override) {
        rows.push({
          reaction: cand,
          outcomeType: 'evade',
          conditionsText,
          resultText: override ? `${shiftRes.text} / ${override.note}` : shiftRes.text,
          isOverride: Boolean(override),
          overrideNote: override?.note,
        })
      }
      continue
    }

    const hasSpecReduce =
      spec && (spec.reduceAura !== null || spec.reduceLife !== null)
    if (reduceTag || hasSpecReduce) {
      let target = String(reduceTag?.params.target ?? 'both')
      let amount = Number(reduceTag?.params.amount ?? 1)
      if (hasSpecReduce && spec) {
        if (spec.reduceAura !== null && spec.reduceLife !== null) {
          target = 'both'
          amount = Math.min(spec.reduceAura, spec.reduceLife)
        } else if (spec.reduceAura !== null) {
          target = 'aura'
          amount = spec.reduceAura
        } else if (spec.reduceLife !== null) {
          target = 'life'
          amount = spec.reduceLife
        }
      }
      const text = describeReduceOutcome(attack.version, target, amount)
      rows.push({
        reaction: cand,
        outcomeType: 'reduce',
        conditionsText,
        resultText: override ? `${text}｜${override.note}` : text,
        isOverride: Boolean(override),
        overrideNote: override?.note,
      })
      continue
    }

    if (override) {
      rows.push({
        reaction: cand,
        outcomeType: 'override',
        conditionsText,
        resultText: override.note,
        isOverride: true,
        overrideNote: override.note,
      })
    }
  }

  const order: Record<CounterTableRow['outcomeType'], number> = {
    negate: 0,
    evade: 1,
    reduce: 2,
    override: 3,
  }
  rows.sort((a, b) => {
    const diff = order[a.outcomeType] - order[b.outcomeType]
    if (diff !== 0) return diff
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

  for (const cand of availableCards) {
    if (cand.isBanned) continue
    if (cand.card.slug === reaction.card.slug) continue

    for (const tag of cand.tags) {
      const timing: TimingKind = tag.timing ?? 'before_attack'
      const p = tag.params
      const summary = typeof p.summary === 'string' ? p.summary : ''

      if (
        [
          'unblockable',
          'unblockable_normal',
          'unblockable_trump',
          'unblockable_attack',
          'unblockable_action',
          'unblockable_grant',
        ].includes(tag.tagCode)
      ) {
        pushRow(
          cand,
          tag.timing ?? 'before_attack',
          summary || '対応不可により対応札を使用不能にする',
          '対応全般'
        )
      }

      if ((tag.tagCode === 'expand_range_far' || tag.tagCode === 'expand_range_near') && (hasShift || hasRangeReq)) {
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
        if (grant === 'unblockable') {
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
    if (filter.minLifeDamage !== null && filter.minLifeDamage !== undefined) {
      if (slice.lifeDamage === null || slice.lifeDamage < filter.minLifeDamage) return false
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

        return hay.includes(term)
      }

      if (!queryTerms.every(matchesTerm)) return false
    }

    return true
  }

  const filtered = cards.filter((item) => {
    const v = item.version
    if (filter.variantSlug && !cardHasVariant(item.card, filter.variantSlug)) return false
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
    if (filter.maxFlareCost !== null && filter.maxFlareCost !== undefined) {
      if (v.flareCost !== null && v.flareCost > filter.maxFlareCost) return false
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

export function cardTypeLabel(type: CardVersion['cardType']): string {
  if (type === 'attack') return '攻撃'
  if (type === 'action') return '行動'
  if (type === 'grant') return '付与'
  if (type === 'variable') return '不定'
  return 'その他'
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

export function formatLabel(fmt: FormatCode): string {
  if (fmt === 'kigen') return '起源戦'
  if (fmt === 'kanzen') return '完全戦'
  return '古典戦'
}

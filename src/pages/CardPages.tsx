import { useEffect, useMemo, useState } from 'react'
import { AttackCounterTable, ReactionNegationTable } from '../components/CounterTables'
import { FormatUnavailableBanner } from '../components/FormatUnavailableBanner'
import { KeywordText } from '../components/KeywordText'
import { Layout } from '../components/Layout'
import { RangeMapBar } from '../components/RangeMapBar'
import { useApp } from '../context/AppContext'
import {
  cardHasVariant,
  cardKindLabel,
  cardTypeLabel,
  formatConditionTags,
  formatDamage,
  formatLabel,
  formatMegamiDisplayName,
  formatRange,
  generateAttackCounters,
  generateReactionNegations,
  getResolvedCards,
  isVariantAvailable,
  parseObtainFrom,
  resolveCardForMode,
  searchCards,
  subtypeLabel,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type { CardKind, CardSearchFilter, CardType, RangeMatchMode } from '../types/domain'

export function CardListPage() {
  const { catalog, format, seasonCode, resolvedCards } = useApp()
  const { params } = useRouter()

  const [query, setQuery] = useState(params.get('q') ?? '')
  const [variantSlug, setVariantSlug] = useState(params.get('v') ?? '')
  const [kind, setKind] = useState<CardKind | ''>((params.get('kind') as CardKind) ?? '')
  const [cardType, setCardType] = useState<CardType | ''>((params.get('type') as CardType) ?? '')
  const [subtype, setSubtype] = useState(params.get('sub') ?? '')
  const [rangeMode, setRangeMode] = useState<RangeMatchMode>(
    (params.get('rmode') as RangeMatchMode) ?? 'contains'
  )
  const [rangeMinStr, setRangeMinStr] = useState(params.get('rmin') ?? '')
  const [rangeMaxStr, setRangeMaxStr] = useState(params.get('rmax') ?? '')
  const [minAuraStr, setMinAuraStr] = useState(params.get('aura') ?? '')
  const [minLifeStr, setMinLifeStr] = useState(params.get('life') ?? '')
  const [maxFlareStr, setMaxFlareStr] = useState(params.get('flare') ?? '')
  const [selectedTags, setSelectedTags] = useState<string[]>(() => {
    const raw = params.get('tags')
    return raw ? raw.split(',').filter(Boolean) : []
  })
  const [sortBy, setSortBy] = useState<NonNullable<CardSearchFilter['sortBy']>>(
    (params.get('sort') as NonNullable<CardSearchFilter['sortBy']>) ?? 'name'
  )
  const [modeFilter, setModeFilter] = useState(params.get('mode') ?? '')
  const [includeObjects, setIncludeObjects] = useState(params.get('obj') === '1')
  const [filtersOpen, setFiltersOpen] = useState(true)

  useEffect(() => {
    document.title = 'カード図鑑・詳細検索｜ふるよに徹底攻略'
  }, [])

  useEffect(() => {
    const p = new URLSearchParams()
    if (query.trim()) p.set('q', query.trim())
    if (variantSlug) p.set('v', variantSlug)
    if (kind) p.set('kind', kind)
    if (cardType) p.set('type', cardType)
    if (subtype) p.set('sub', subtype)
    if (rangeMinStr) {
      p.set('rmode', rangeMode)
      p.set('rmin', rangeMinStr)
      if (rangeMaxStr) p.set('rmax', rangeMaxStr)
    }
    if (minAuraStr) p.set('aura', minAuraStr)
    if (minLifeStr) p.set('life', minLifeStr)
    if (maxFlareStr) p.set('flare', maxFlareStr)
    if (selectedTags.length > 0) p.set('tags', selectedTags.join(','))
    if (modeFilter) p.set('mode', modeFilter)
    if (includeObjects) p.set('obj', '1')
    if (sortBy !== 'name') p.set('sort', sortBy)
    const qs = p.toString()
    const nextUrl = qs ? `/card/?${qs}` : '/card/'
    if (window.location.pathname + window.location.search !== nextUrl) {
      navigate(nextUrl, { replace: true })
    }
  }, [
    query,
    variantSlug,
    kind,
    cardType,
    subtype,
    rangeMode,
    rangeMinStr,
    rangeMaxStr,
    minAuraStr,
    minLifeStr,
    maxFlareStr,
    selectedTags,
    modeFilter,
    includeObjects,
    sortBy,
  ])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )

  const results = useMemo(() => {
    const rMin = rangeMinStr !== '' ? Number(rangeMinStr) : null
    const rMax = rangeMaxStr !== '' ? Number(rangeMaxStr) : rMin
    return searchCards(resolvedCards, {
      query,
      variantSlug,
      kind,
      cardType,
      subtype,
      rangeMode,
      rangeMin: Number.isFinite(rMin) ? rMin : null,
      rangeMax: Number.isFinite(rMax) ? rMax : null,
      minAuraDamage: minAuraStr !== '' ? Number(minAuraStr) : null,
      minLifeDamage: minLifeStr !== '' ? Number(minLifeStr) : null,
      maxFlareCost: maxFlareStr !== '' ? Number(maxFlareStr) : null,
      tagCodes: selectedTags,
      mode: modeFilter || undefined,
      includeObjects,
      sortBy,
    })
  }, [
    resolvedCards,
    query,
    variantSlug,
    kind,
    cardType,
    subtype,
    rangeMode,
    rangeMinStr,
    rangeMaxStr,
    minAuraStr,
    minLifeStr,
    maxFlareStr,
    selectedTags,
    modeFilter,
    includeObjects,
    sortBy,
  ])

  const [tagFilterQuery, setTagFilterQuery] = useState('')

  const tagGroups = useMemo(() => {
    const isTagAvailable = (t: (typeof catalog.tags)[number]) => {
      if (!t.variantSlugs || t.variantSlugs.length === 0) return true
      return t.variantSlugs.some((vs) => isVariantAvailable(catalog, vs, format, seasonCode))
    }

    const parents = catalog.tags.filter((t) => !t.parentCode)
    const childrenByParent = new Map<string, typeof catalog.tags>()
    for (const t of catalog.tags) {
      if (!t.parentCode || !isTagAvailable(t)) continue
      const list = childrenByParent.get(t.parentCode)
      if (list) list.push(t)
      else childrenByParent.set(t.parentCode, [t])
    }

    const groups: Array<{
      code: string
      name: string
      tags: typeof catalog.tags
    }> = []

    for (const p of parents) {
      const children = childrenByParent.get(p.code) ?? []
      if (children.length === 0) continue
      groups.push({ code: p.code, name: p.name, tags: children })
    }
    return groups
  }, [catalog, format, seasonCode])

  const [openTagGroups, setOpenTagGroups] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {}
    if (selectedTags.length > 0) {
      const selectedSet = new Set(selectedTags)
      for (const t of catalog.tags) {
        if (selectedSet.has(t.code)) {
          init[t.parentCode ?? t.code] = true
        }
      }
    }
    return init
  })

  const toggleTagGroup = (groupCode: string) => {
    setOpenTagGroups((prev) => ({ ...prev, [groupCode]: !prev[groupCode] }))
  }

  const setAllTagGroups = (open: boolean) => {
    const next: Record<string, boolean> = {}
    for (const g of tagGroups) next[g.code] = open
    setOpenTagGroups(next)
  }

  const toggleTagGroupSelection = (codes: string[]) => {
    setSelectedTags((prev) => {
      const allSelected = codes.length > 0 && codes.every((c) => prev.includes(c))
      if (allSelected) {
        const removeSet = new Set(codes)
        return prev.filter((c) => !removeSet.has(c))
      }
      const next = new Set(prev)
      for (const c of codes) next.add(c)
      return Array.from(next)
    })
  }

  const toggleTag = (code: string) => {
    setSelectedTags((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    )
  }

  const resetAll = () => {
    setQuery('')
    setVariantSlug('')
    setKind('')
    setCardType('')
    setSubtype('')
    setRangeMode('contains')
    setRangeMinStr('')
    setRangeMaxStr('')
    setMinAuraStr('')
    setMinLifeStr('')
    setMaxFlareStr('')
    setSelectedTags([])
    setModeFilter('')
    setIncludeObjects(false)
    setSortBy('name')
  }

  const activeChips: { label: string; onClear: () => void }[] = []
  if (query.trim()) activeChips.push({ label: `語句: ${query}`, onClear: () => setQuery('') })
  if (variantSlug) activeChips.push({ label: `メガミ: ${variantSlug}`, onClear: () => setVariantSlug('') })
  if (kind) activeChips.push({ label: cardKindLabel(kind), onClear: () => setKind('') })
  if (cardType) activeChips.push({ label: cardTypeLabel(cardType), onClear: () => setCardType('') })
  if (subtype) activeChips.push({ label: subtypeLabel(subtype), onClear: () => setSubtype('') })
  if (modeFilter) {
    const modeLabels: Record<string, string> = {
      closed: '閉',
      open: '開',
      normal: '通常',
      full_power: '全力化',
    }
    activeChips.push({
      label: `状態: ${modeLabels[modeFilter] ?? modeFilter}`,
      onClear: () => setModeFilter(''),
    })
  }
  if (rangeMinStr !== '') {
    activeChips.push({
      label: `間合(${rangeMode}): ${rangeMinStr}${rangeMaxStr ? `〜${rangeMaxStr}` : ''}`,
      onClear: () => {
        setRangeMinStr('')
        setRangeMaxStr('')
      },
    })
  }
  selectedTags.forEach((tc) => {
    const def = catalog.tags.find((t) => t.code === tc)
    activeChips.push({
      label: `タグ: ${def?.name ?? tc}`,
      onClear: () => toggleTag(tc),
    })
  })

  return (
    <Layout breadcrumbs={[{ label: 'カード図鑑・詳細検索' }]}>
      <section className="panel">
        <div className="panel-header">
          <h1>カード図鑑・詳細検索（{formatLabel(format)}）</h1>
          <div className="inline-actions">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setFiltersOpen((v) => !v)}
            >
              {filtersOpen ? '条件を折りたたむ ▲' : '詳細条件を開く ▼'}
            </button>
            <button type="button" className="btn btn-sm" onClick={resetAll}>
              条件リセット
            </button>
          </div>
        </div>

        {/* 適用中条件チップ */}
        {activeChips.length > 0 && (
          <div className="chip-bar">
            <span className="muted">適用中：</span>
            {activeChips.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                className="active-chip"
                onClick={chip.onClear}
                title="クリックで解除"
              >
                {chip.label} ×
              </button>
            ))}
          </div>
        )}

        {filtersOpen && (
          <div className="search-filter-panel">
            <div className="filter-grid">
              <label>
                キーワード（カード名・効果）
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="月影落、フレア、打ち消す..."
                />
              </label>

              <label>
                所属メガミ
                <select value={variantSlug} onChange={(e) => setVariantSlug(e.target.value)}>
                  <option value="">すべて</option>
                  {availableVariants.map((v) => {
                    const m = megamiMap.get(v.megamiSlug)
                    return (
                      <option key={v.slug} value={v.slug}>
                        {m ? formatMegamiDisplayName(m.name, v) : v.slug}
                      </option>
                    )
                  })}
                </select>
              </label>

              <label>
                分類
                <select value={kind} onChange={(e) => setKind(e.target.value as CardKind | '')}>
                  <option value="">すべて</option>
                  <option value="normal">通常札</option>
                  <option value="trump">切札</option>
                  <option value="other">その他</option>
                  <option value="object">攻撃オブジェクト</option>
                </select>
              </label>

              <label>
                カードタイプ
                <select
                  value={cardType}
                  onChange={(e) => setCardType(e.target.value as CardType | '')}
                >
                  <option value="">すべて</option>
                  <option value="attack">攻撃</option>
                  <option value="action">行動</option>
                  <option value="grant">付与</option>
                  <option value="variable">不定</option>
                  <option value="other">その他</option>
                </select>
              </label>

              <label>
                サブタイプ
                <select value={subtype} onChange={(e) => setSubtype(e.target.value)}>
                  <option value="">すべて</option>
                  <option value="reaction">対応</option>
                  <option value="full_power">全力</option>
                  <option value="variable">不定</option>
                </select>
              </label>

              <label>
                状態（傘・全力化など）
                <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
                  <option value="">すべて</option>
                  <option value="closed">閉状態</option>
                  <option value="open">開状態</option>
                  <option value="normal">通常使用</option>
                  <option value="full_power">全力化使用</option>
                </select>
              </label>

              <label>
                並び順
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as NonNullable<CardSearchFilter['sortBy']>)
                  }
                >
                  <option value="name">メガミ・スロット順</option>
                  <option value="rangeMin">適正間合（近い順）</option>
                  <option value="auraDamage">オーラダメージ（高い順）</option>
                  <option value="lifeDamage">ライフダメージ（高い順）</option>
                  <option value="flareCost">消費フレア（軽い順）</option>
                </select>
              </label>
            </div>

            {/* 適正間合 3モード & 数値条件 */}
            <div className="filter-grid mt-sm">
              <label>
                適正間合モード
                <select
                  value={rangeMode}
                  onChange={(e) => setRangeMode(e.target.value as RangeMatchMode)}
                >
                  <option value="contains">含む（指定間合で打てる）</option>
                  <option value="overlaps">重なる（1マスでも重複）</option>
                  <option value="exact">完全一致</option>
                </select>
              </label>
              <label>
                間合（最小 / 単一）
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={rangeMinStr}
                  onChange={(e) => setRangeMinStr(e.target.value)}
                  placeholder="例: 3"
                />
              </label>
              <label>
                間合（最大・任意）
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={rangeMaxStr}
                  onChange={(e) => setRangeMaxStr(e.target.value)}
                  placeholder="例: 4"
                />
              </label>
              <label>
                最小オーラダメージ
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={minAuraStr}
                  onChange={(e) => setMinAuraStr(e.target.value)}
                  placeholder="例: 3"
                />
              </label>
              <label>
                最小ライフダメージ
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={minLifeStr}
                  onChange={(e) => setMinLifeStr(e.target.value)}
                  placeholder="例: 2"
                />
              </label>
              <label>
                最大消費フレア
                <input
                  type="number"
                  min={0}
                  max={12}
                  value={maxFlareStr}
                  onChange={(e) => setMaxFlareStr(e.target.value)}
                  placeholder="例: 5"
                />
              </label>
            </div>

            {/* 効果・対策タグフィルタ（AND検索） */}
            <div className="tag-filter-section mt-sm">
              <div className="tag-filter-toolbar">
                <span className="muted">効果・対応能力・条件タグ（AND検索）：</span>
                <input
                  type="text"
                  className="tag-filter-search"
                  value={tagFilterQuery}
                  onChange={(e) => setTagFilterQuery(e.target.value)}
                  placeholder="タグ名で絞り込み..."
                />
                <button
                  type="button"
                  className="btn-link btn-xs"
                  onClick={() => setAllTagGroups(true)}
                >
                  すべて開く
                </button>
                <button
                  type="button"
                  className="btn-link btn-xs"
                  onClick={() => setAllTagGroups(false)}
                >
                  すべて閉じる
                </button>
              </div>
              <div className="tag-group-list">
                {tagGroups.map((group) => {
                  const q = tagFilterQuery.trim().toLowerCase()
                  const visibleTags = q
                    ? group.tags.filter(
                        (t) =>
                          t.name.toLowerCase().includes(q) ||
                          t.code.toLowerCase().includes(q),
                      )
                    : group.tags
                  if (q && visibleTags.length === 0) return null

                  const selectedInGroup = group.tags.filter((t) =>
                    selectedTags.includes(t.code),
                  ).length
                  const visibleCodes = visibleTags.map((t) => t.code)
                  const allVisibleSelected =
                    visibleCodes.length > 0 &&
                    visibleCodes.every((c) => selectedTags.includes(c))
                  const isOpen = q ? true : Boolean(openTagGroups[group.code])

                  return (
                    <div key={group.code} className="tag-group-box">
                      <div className="tag-group-header-row">
                        <button
                          type="button"
                          className="tag-group-header"
                          onClick={() => toggleTagGroup(group.code)}
                          aria-expanded={isOpen}
                        >
                          <span className="tag-group-arrow">{isOpen ? '▼' : '▶'}</span>
                          <span className="tag-group-title">{group.name}</span>
                          <span className="tag-group-count">({visibleTags.length})</span>
                          {selectedInGroup > 0 && (
                            <span className="tag-group-badge">選択中: {selectedInGroup}</span>
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn-link btn-xs tag-group-select-all"
                          onClick={() => toggleTagGroupSelection(visibleCodes)}
                        >
                          {allVisibleSelected ? '全解除' : '全選択'}
                        </button>
                      </div>
                      {isOpen && (
                        <div className="tag-check-grid">
                          {visibleTags.map((t) => (
                            <label
                              key={t.code}
                              className="tag-check-pill"
                              title={t.description ?? ''}
                            >
                              <input
                                type="checkbox"
                                checked={selectedTags.includes(t.code)}
                                onChange={() => toggleTag(t.code)}
                              />
                              {t.name}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <label className="inline-check mt-sm">
              <input
                type="checkbox"
                checked={includeObjects || kind === 'object'}
                disabled={kind === 'object'}
                onChange={(e) => setIncludeObjects(e.target.checked)}
              />
              攻撃オブジェクトを含める
            </label>
          </div>
        )}

        <div className="results-bar mt-md">
          <strong>検索結果：{results.length}枚</strong>
          <span className="muted">（検索条件はURLに自動反映され、そのまま共有できます）</span>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>カード名</th>
                <th>メガミ</th>
                <th>分類</th>
                <th>カードタイプ</th>
                <th>サブタイプ</th>
                <th>適正間合</th>
                <th>ダメージ・納</th>
                <th>効果要約</th>
              </tr>
            </thead>
            <tbody>
              {results.map((item) => (
                <tr key={item.card.slug}>
                  <td>
                    <AppLink to={`/card/${item.card.slug}`} className="strong-link">
                      {item.card.name}
                    </AppLink>
                    {item.isBanned && <span className="mini-tag ban-tag">禁止</span>}
                  </td>
                  <td>
                    <AppLink to={`/megami/${item.variant.slug}`} className="megami-cell-link">
                      {item.variant.sdImagePath && (
                        <img src={item.variant.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                      )}
                      <span>
                        {formatMegamiDisplayName(item.megami.name, item.variant)}
                      </span>
                    </AppLink>
                  </td>
                  <td>
                    <span className={`kind-badge ${item.card.kind}`}>
                      {cardKindLabel(item.card.kind)}
                    </span>
                    {item.card.kind === 'trump' && (
                      <small className="mono">
                        {' '}
                        (消費{item.version.flareCost !== null ? item.version.flareCost : '-'})
                      </small>
                    )}
                  </td>
                  <td>{cardTypeLabel(item.version.cardType)}</td>
                  <td>
                    {item.version.subtypes.length === 0 ? (
                      <span className="muted">-</span>
                    ) : (
                      item.version.subtypes.map((s) => (
                        <span key={s} className="mini-tag">
                          {subtypeLabel(s)}
                        </span>
                      ))
                    )}
                  </td>
                  <td className="mono">{formatRange(item.version)}</td>
                  <td className="mono">
                    {item.version.cardType === 'attack'
                      ? formatDamage(item.version)
                      : item.version.chargeCost !== null
                        ? `納${item.version.chargeCost}`
                        : '-'}
                  </td>
                  <td>{item.version.effectText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  )
}

export function CardDetailPage({ slug }: { slug: string }) {
  const {
    catalog,
    format,
    seasonCode,
    resolvedCards,
    posts,
    getCardAdoptionRate,
  } = useApp()

  const [selfFilter1, setSelfFilter1] = useState('')
  const [selfFilter2, setSelfFilter2] = useState('')
  const [selectedMode, setSelectedMode] = useState('')

  const card = catalog.cards.find((c) => c.slug === slug)
  const variant = card ? catalog.variants.find((v) => v.slug === card.variantSlug) : undefined
  const megami = variant ? catalog.megami.find((m) => m.slug === variant.megamiSlug) : undefined

  useEffect(() => {
    if (card && megami) {
      document.title = `${card.name}の対策と使い方｜${megami.name}｜ふるよに徹底攻略`
    } else {
      document.title = 'カードが見つかりません｜ふるよに徹底攻略'
    }
  }, [card, megami])

  const allCardsIncludingUnavailable = useMemo(
    () => getResolvedCards(catalog, format, seasonCode, true),
    [catalog, format, seasonCode]
  )

  const resolved = allCardsIncludingUnavailable.find((c) => c.card.slug === slug)

  if (!card || !variant || !megami || !resolved) {
    return (
      <Layout breadcrumbs={[{ label: 'カード図鑑', to: '/card/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>指定されたカードは見つかりませんでした</h1>
          <p>
            <AppLink to="/card/">カード図鑑へ戻る</AppLink>
          </p>
        </section>
      </Layout>
    )
  }

  const available = isVariantAvailable(catalog, variant.slug, format, seasonCode)
  const editorial = catalog.cardEditorials.find(
    (e) => e.cardSlug === card.slug && e.seasonCode === seasonCode && e.status === 'published'
  )

  const modes = resolved.version.modes ?? []
  const activeModeCode =
    modes.length > 0
      ? modes.some((m) => m.mode === selectedMode)
        ? selectedMode
        : modes[0].mode
      : ''
  const activeResolved =
    activeModeCode ? resolveCardForMode(resolved, activeModeCode) : resolved

  const isReaction =
    activeResolved.version.subtypes.includes('reaction') ||
    activeResolved.tags.some((t) =>
      ['negate_attack', 'shift_range', 'reduce_damage'].includes(t.tagCode)
    )

  const filterSlugs = [selfFilter1, selfFilter2].filter(Boolean)
  const attackCounters = generateAttackCounters(catalog, activeResolved, resolvedCards, {
    filterVariantSlugs: filterSlugs,
  })
  const reactionNegations = generateReactionNegations(activeResolved, resolvedCards)

  const availableVariants = catalog.variants.filter((v) =>
    isVariantAvailable(catalog, v.slug, format, seasonCode)
  )
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))

  const adoption = getCardAdoptionRate(card.slug, variant.slug)
  const adoptingPosts = posts.filter(
    (p) =>
      p.format === format &&
      (p.deck?.normals.includes(card.slug) || p.deck?.trumps.includes(card.slug))
  )

  const siblingCards = catalog.cards.filter(
    (c) => cardHasVariant(c, variant.slug) && c.slug !== card.slug
  )

  return (
    <Layout
      breadcrumbs={[
        { label: 'カード図鑑', to: '/card/' },
        { label: megami.name, to: `/megami/${variant.slug}` },
        { label: card.name },
      ]}
    >
      {!available && (
        <FormatUnavailableBanner variantSlug={variant.slug} entityName={card.name} />
      )}

      {resolved.isBanned && (
        <div className="notice-box err-box" role="alert">
          <strong>【{formatLabel(format)} 禁止カード】</strong>{' '}
          {resolved.banReason ?? '現在選択中のフォーマットでは使用禁止に設定されています。'}
        </div>
      )}

      {/* 1. ヘッダー */}
      <section className="panel">
        <div className="entity-header">
          <div>
            <h1>
              {card.name}
              {card.reading && <span className="reading">（{card.reading}）</span>}
            </h1>
            <p className="muted card-meta-line">
              <span>所属：</span>
              {(card.appearances ?? [{ variantSlug: variant.slug, slot: card.slot }]).map(
                (app, idx) => {
                  const av = catalog.variants.find((v) => v.slug === app.variantSlug)
                  const am = av ? megamiMap.get(av.megamiSlug) : undefined
                  if (!av || !am) return null
                  return (
                    <span key={`${app.variantSlug}-${app.slot}`}>
                      {idx > 0 && '・'}
                      <AppLink to={`/megami/${av.slug}`} className="megami-cell-link">
                        {av.sdImagePath && (
                          <img src={av.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                        )}
                        <span>
                          {formatMegamiDisplayName(am.name, av)}
                          {card.appearances && card.appearances.length > 1 ? ` [${app.slot}]` : ''}
                        </span>
                      </AppLink>
                    </span>
                  )
                }
              )}
              <span> ／ </span>
              <AppLink to={`/card/?kind=${card.kind}`} className={`kind-badge ${card.kind}`}>
                {cardKindLabel(card.kind)}
              </AppLink>
              <span> ／ </span>
              <AppLink to={`/card/?type=${resolved.version.cardType}`}>
                {cardTypeLabel(resolved.version.cardType)}
              </AppLink>
              {resolved.version.subtypes.map((s) => (
                <AppLink key={s} to={`/card/?sub=${s}`} className="mini-tag">
                  {subtypeLabel(s)}
                </AppLink>
              ))}
            </p>
          </div>
        </div>

        <div className="entity-hero-grid mt-md">
          <div>
            <div className="table-wrap">
              <table className="kv-table kv-vertical">
                <tbody>
                  <tr>
                    <th>カードタイプ</th>
                    <td>
                      <AppLink to={`/card/?type=${resolved.version.cardType}`}>
                        {cardTypeLabel(resolved.version.cardType)}
                      </AppLink>
                    </td>
                  </tr>
                  <tr>
                    <th>サブタイプ</th>
                    <td>
                      {resolved.version.subtypes.length === 0 ? (
                        '-'
                      ) : (
                        resolved.version.subtypes.map((s) => (
                          <AppLink key={s} to={`/card/?sub=${s}`} className="mini-tag">
                            {subtypeLabel(s)}
                          </AppLink>
                        ))
                      )}
                    </td>
                  </tr>
                  {resolved.version.cardType === 'attack' && (
                    <>
                      <tr>
                        <th>適正間合</th>
                        <td className="mono">{formatRange(resolved.version)}</td>
                      </tr>
                      <tr>
                        <th>オーラ / ライフダメージ</th>
                        <td className="mono">{formatDamage(resolved.version)}</td>
                      </tr>
                    </>
                  )}
                  {card.kind === 'trump' && (
                    <>
                      <tr>
                        <th>消費フレア</th>
                        <td className="mono">
                          {resolved.version.flareCost !== null ? resolved.version.flareCost : '-'}
                        </td>
                      </tr>
                      <tr>
                        <th>再起条件</th>
                        <td>
                          {resolved.version.rechargeCondition ? (
                            <KeywordText text={resolved.version.rechargeCondition} />
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    </>
                  )}
                  {resolved.version.cardType === 'grant' && (
                    <tr>
                      <th>納</th>
                      <td className="mono">
                        {resolved.version.chargeCost !== null ? resolved.version.chargeCost : '-'}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <th>効果</th>
                    <td>
                      <KeywordText text={resolved.version.effectText} />
                    </td>
                  </tr>
                  {card.obtainFrom && (
                    <tr>
                      <th>取得元</th>
                      <td>
                        {parseObtainFrom(card.obtainFrom).map((ref, idx) => {
                          const target = catalog.cards.find(
                            (c) => c.slug === ref || c.name === ref
                          )
                          return (
                            <span key={`${ref}-${idx}`}>
                              {idx > 0 && '、'}
                              {target ? (
                                <AppLink to={`/card/${target.slug}`}>{target.name}</AppLink>
                              ) : (
                                ref
                              )}
                            </span>
                          )
                        })}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <aside className="entity-media-slot" aria-label="カード画像">
            {resolved.version.imagePath ? (
              <figure className="entity-media-frame">
                <img
                  src={resolved.version.imagePath}
                  alt={`${card.name} カード画像`}
                  className="card-img"
                />
                <figcaption className="media-caption">{card.name}</figcaption>
              </figure>
            ) : (
              <div className="entity-media-placeholder">
                <strong>カード画像枠（未登録）</strong>
                <span>
                  <code>public/images/cards/</code> に配置し CSV の <code>image_path</code> を指定してください
                </span>
              </div>
            )}
          </aside>
        </div>

        {modes.length > 0 && (
          <div className="mt-md">
            <h3>状態別ステータス</h3>
            <div className="table-wrap mt-xs">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>状態</th>
                    <th>タイプ</th>
                    <th>適正間合</th>
                    <th>ダメージ / 納</th>
                    <th>効果</th>
                  </tr>
                </thead>
                <tbody>
                  {modes.map((m) => {
                    const mVersion = resolveCardForMode(resolved, m.mode).version
                    return (
                      <tr key={m.mode}>
                        <td>
                          <strong>{m.modeLabel}</strong>
                        </td>
                        <td>{cardTypeLabel(mVersion.cardType)}</td>
                        <td className="mono">{formatRange(mVersion)}</td>
                        <td className="mono">
                          {mVersion.cardType === 'attack'
                            ? formatDamage(mVersion)
                            : mVersion.chargeCost !== null
                              ? `納${mVersion.chargeCost}`
                              : '-'}
                        </td>
                        <td>
                          <KeywordText text={m.effectText} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeResolved.version.cardType === 'attack' && (
          <div className="mt-md">
            {modes.length > 0 && (
              <div className="tab-row mb-sm">
                <span className="muted">間合マップ・対策表示：</span>
                {modes.map((m) => (
                  <button
                    key={m.mode}
                    type="button"
                    className={`pill-btn ${activeModeCode === m.mode ? 'active' : ''}`}
                    onClick={() => setSelectedMode(m.mode)}
                  >
                    {m.modeLabel}状態
                  </button>
                ))}
              </div>
            )}
            <RangeMapBar
              rangeMin={activeResolved.version.rangeMin}
              rangeMax={activeResolved.version.rangeMax}
              ranges={activeResolved.version.ranges}
            />
          </div>
        )}
      </section>

      {/* 3. 自分で使う場合 */}
      <section className="panel">
        <div className="panel-header">
          <h2>自分で使う場合</h2>
          <span className="mono">
            投稿採用率：{adoption.pct !== null ? `${adoption.pct}% (${adoption.count}/${adoption.total}件)` : 'データなし'}
          </span>
        </div>
        {editorial?.usageText ? (
          <p>{editorial.usageText}</p>
        ) : (
          <p className="muted">使い方の解説は準備中です。</p>
        )}
      </section>

      {/* 4. 対策（表が主、文章は補足） */}
      <section className="panel">
        <div className="panel-header">
          <h2>対策</h2>
        </div>

        {activeResolved.version.cardType === 'attack' && (
          <div className="mb-md">
            <div className="panel-header">
              <h3>この攻撃を打ち消せる・回避できる対応札</h3>
            </div>
            <div className="inline-filter-row">
              <span>自分のメガミで絞り込む：</span>
              <select
                value={selfFilter1}
                onChange={(e) => setSelfFilter1(e.target.value)}
                aria-label="自分のメガミ1柱目"
              >
                <option value="">指定なし（すべて）</option>
                {availableVariants.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {(() => {
                      const m = megamiMap.get(v.megamiSlug)
                      return m ? formatMegamiDisplayName(m.name, v) : v.slug
                    })()}
                  </option>
                ))}
              </select>
              <select
                value={selfFilter2}
                onChange={(e) => setSelfFilter2(e.target.value)}
                aria-label="自分のメガミ2柱目"
              >
                <option value="">指定なし</option>
                {availableVariants.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {(() => {
                      const m = megamiMap.get(v.megamiSlug)
                      return m ? formatMegamiDisplayName(m.name, v) : v.slug
                    })()}
                  </option>
                ))}
              </select>
            </div>
            <AttackCounterTable result={attackCounters} />
          </div>
        )}

        {isReaction && (
          <div className="mb-md">
            <h3>この対応札の有効条件と無効化手段（逆表）</h3>
            <p className="kv-inline">
              <strong>有効条件：</strong>{' '}
              {(() => {
                const condStr = formatConditionTags(resolved.tags)
                const hasTagCond = condStr !== 'なし' && condStr !== '有効条件なし'
                const hasFlare = resolved.version.flareCost !== null
                if (!hasTagCond && !hasFlare) {
                  return <span className="cond-pill">なし</span>
                }
                return (
                  <>
                    {hasTagCond && (
                      <span className="cond-pill">
                        <KeywordText text={condStr} />
                      </span>
                    )}
                    {hasFlare && (
                      <span className="cond-pill">消費フレア {resolved.version.flareCost}</span>
                    )}
                  </>
                )
              })()}
            </p>
            <ReactionNegationTable rows={reactionNegations} />
          </div>
        )}

        {card.counterText || editorial?.counterText ? (
          <div className="editorial-note mt-md">
            <h3>立ち回り・受け判断の補足</h3>
            {card.counterText && (
              <p>
                <KeywordText text={card.counterText} />
              </p>
            )}
            {editorial?.counterText && editorial.counterText !== card.counterText && (
              <p>
                <KeywordText text={editorial.counterText} />
              </p>
            )}
          </div>
        ) : (
          <p className="muted mt-sm">※補足コメントは準備中です。</p>
        )}
      </section>

      {/* 5. 自動欄（採用投稿） */}
      <section className="panel">
        <div className="panel-header">
          <h2>採用している投稿</h2>
          <span className="auto-label">自動集計</span>
        </div>
        {adoptingPosts.length === 0 ? (
          <p className="muted">このカードを採用している投稿はまだありません。</p>
        ) : (
          <ul className="compact-list">
            {adoptingPosts.map((p) => (
              <li key={p.id}>
                <span className="mini-tag">{p.postType === 'sanjitsu' ? '三拾一捨選出' : '構築案'}</span>{' '}
                <AppLink to={`/build/${p.id}`}>{p.title}</AppLink>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>{megami.name} の他のカード</h2>
        <div className="chip-bar">
          {siblingCards.map((sc) => (
            <AppLink key={sc.slug} to={`/card/${sc.slug}`} className="chip-link">
              {sc.name}
            </AppLink>
          ))}
        </div>
      </section>
    </Layout>
  )
}

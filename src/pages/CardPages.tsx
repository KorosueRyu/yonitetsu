import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { AttackCounterTable, ReactionNegationTable } from '../components/CounterTables'
import { FormatUnavailableBanner } from '../components/FormatUnavailableBanner'
import { KeywordText } from '../components/KeywordText'
import { Layout } from '../components/Layout'
import { CompactRangeMap, RangeMapBar } from '../components/RangeMapBar'
import { RechargeInfo, isEmptyAttackEffect } from '../components/RechargeInfo'
import { VariantCardGroupTables, resolveVariantCardList } from '../components/VariantCardTables'
import { useApp } from '../context/AppContext'
import {
  cardHasVariant,
  cardKindLabel,
  cardTypeLabel,
  formatConditionTags,
  formatDamage,
  formatDamageParts,
  formatLabel,
  formatMegamiDisplayName,
  formatRange,
  generateAttackCounters,
  generateReactionNegations,
  getResolvedCards,
  getVariantShortCode,
  isOriginCardUsableInAnother,
  isOriginVariant,
  isVariantAvailable,
  parseObtainFrom,
  resolveCardForMode,
  searchCards,
  subtypeLabel,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type { CardSearchFilter, CardType, RangeMatchMode } from '../types/domain'

export function CardListPage() {
  const { catalog, format, seasonCode, resolvedCards } = useApp()
  const { params } = useRouter()

  const urlQuery = params.get('q') ?? ''
  const [query, setQuery] = useState(urlQuery)
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery)
  if (urlQuery !== prevUrlQuery) {
    setPrevUrlQuery(urlQuery)
    if (urlQuery !== query.trim()) {
      setQuery(urlQuery)
    }
  }
  const [variantSlug, setVariantSlug] = useState(params.get('v') ?? '')
  const [selectedKinds, setSelectedKinds] = useState<string[]>(() => {
    const raw = params.get('kind')
    return raw ? raw.split(',').filter(Boolean) : []
  })
  const [selectedCardTypes, setSelectedCardTypes] = useState<CardType[]>(() => {
    const raw = params.get('type')
    return raw ? (raw.split(',').filter(Boolean) as CardType[]) : []
  })
  const [selectedSubtypes, setSelectedSubtypes] = useState<string[]>(() => {
    const raw = params.get('sub')
    return raw ? raw.split(',').filter(Boolean) : []
  })
  const [rangeMode, setRangeMode] = useState<RangeMatchMode>(
    (params.get('rmode') as RangeMatchMode) ?? 'contains'
  )
  const [rangesStr, setRangesStr] = useState(() => {
    const raw = params.get('ranges')
    if (raw !== null) return raw
    const rmin = params.get('rmin')
    const rmax = params.get('rmax')
    if (rmin && rmax) return `${rmin}-${rmax}`
    return rmin ?? ''
  })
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
  const [selectedModes, setSelectedModes] = useState<string[]>(() => {
    const raw = params.get('mode')
    return raw ? raw.split(',').filter(Boolean) : []
  })
  const [includeObjects, setIncludeObjects] = useState(params.get('obj') === '1')
  const [filtersOpen, setFiltersOpen] = useState(true)
  const [rangeFilterOpen, setRangeFilterOpen] = useState(() =>
    Boolean(rangesStr.trim() !== '')
  )
  const [damageFlareFilterOpen, setDamageFlareFilterOpen] = useState(() =>
    Boolean(minAuraStr || minLifeStr || maxFlareStr)
  )
  const [tagFilterOpen, setTagFilterOpen] = useState(() =>
    Boolean(
      selectedTags.length > 0 ||
      selectedKinds.length > 0 ||
      selectedCardTypes.length > 0 ||
      selectedSubtypes.length > 0 ||
      selectedModes.length > 0
    )
  )

  useEffect(() => {
    document.title = 'カード図鑑｜ふるよに徹底攻略'
  }, [])

  const parsedRanges = useMemo(() => {
    const nums = new Set<number>()
    for (const part of rangesStr.split(/[,|、\s]+/)) {
      const p = part.trim()
      if (!p) continue
      const rm = p.match(/^(-?\d+)\s*[-〜~]\s*(-?\d+)$/)
      if (rm) {
        const a = Number(rm[1])
        const b = Number(rm[2])
        for (let n = Math.min(a, b); n <= Math.max(a, b); n++) {
          if (n >= 0 && n <= 10) nums.add(n)
        }
      } else if (/^-?\d+$/.test(p)) {
        const n = Number(p)
        if (n >= 0 && n <= 10) nums.add(n)
      }
    }
    return [...nums].sort((a, b) => a - b)
  }, [rangesStr])

  const toggleRangeNum = useCallback(
    (n: number) => {
      const next = new Set(parsedRanges)
      if (next.has(n)) next.delete(n)
      else next.add(n)
      setRangesStr([...next].sort((a, b) => a - b).join(','))
    },
    [parsedRanges]
  )

  useEffect(() => {
    const p = new URLSearchParams()
    if (query.trim()) p.set('q', query.trim())
    if (variantSlug) p.set('v', variantSlug)
    if (selectedKinds.length > 0) p.set('kind', selectedKinds.join(','))
    if (selectedCardTypes.length > 0) p.set('type', selectedCardTypes.join(','))
    if (selectedSubtypes.length > 0) p.set('sub', selectedSubtypes.join(','))
    if (parsedRanges.length > 0) {
      p.set('rmode', rangeMode)
      p.set('ranges', parsedRanges.join(','))
    }
    if (minAuraStr) p.set('aura', minAuraStr)
    if (minLifeStr) p.set('life', minLifeStr)
    if (maxFlareStr) p.set('flare', maxFlareStr)
    if (selectedTags.length > 0) p.set('tags', selectedTags.join(','))
    if (selectedModes.length > 0) p.set('mode', selectedModes.join(','))
    if (includeObjects) p.set('obj', '1')
    if (sortBy !== 'name') p.set('sort', sortBy)
    const qs = p.toString()
    const nextUrl = qs ? `/card/?${qs}` : '/card/'
    if (window.location.pathname + window.location.search !== nextUrl) {
      navigate(nextUrl, { replace: true, scroll: false })
    }
  }, [
    query,
    variantSlug,
    selectedKinds,
    selectedCardTypes,
    selectedSubtypes,
    rangeMode,
    parsedRanges,
    minAuraStr,
    minLifeStr,
    maxFlareStr,
    selectedTags,
    selectedModes,
    includeObjects,
    sortBy,
  ])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const variantMap = useMemo(() => new Map(catalog.variants.map((v) => [v.slug, v])), [catalog.variants])
  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )

  const results = useMemo(() => {
    return searchCards(resolvedCards, {
      query,
      variantSlug,
      kinds: selectedKinds,
      cardTypes: selectedCardTypes,
      subtypes: selectedSubtypes,
      rangeMode,
      ranges: parsedRanges,
      minAuraDamage: minAuraStr !== '' ? Number(minAuraStr) : null,
      minLifeDamage: minLifeStr !== '' ? Number(minLifeStr) : null,
      maxFlareCost: maxFlareStr !== '' ? Number(maxFlareStr) : null,
      tagCodes: selectedTags,
      modes: selectedModes,
      includeObjects,
      sortBy,
    })
  }, [
    resolvedCards,
    query,
    variantSlug,
    selectedKinds,
    selectedCardTypes,
    selectedSubtypes,
    rangeMode,
    parsedRanges,
    minAuraStr,
    minLifeStr,
    maxFlareStr,
    selectedTags,
    selectedModes,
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
      if (!t.parentCode) continue
      const list = childrenByParent.get(t.parentCode)
      if (list) list.push(t)
      else childrenByParent.set(t.parentCode, [t])
    }

    const groups: Array<{
      code: string
      name: string
      rows: Array<{ key: string; label: string; tags: typeof catalog.tags }>
      allTags: typeof catalog.tags
    }> = []

    for (const p of parents) {
      const directChildren = childrenByParent.get(p.code) ?? []
      if (directChildren.length === 0) continue

      const rows: Array<{ key: string; label: string; tags: typeof catalog.tags }> = []
      const directLeafTags: typeof catalog.tags = []
      const allTags: typeof catalog.tags = []

      for (const child of directChildren) {
        const rawGrandChildren = childrenByParent.get(child.code) ?? []
        if (rawGrandChildren.length > 0) {
          const grandChildren = rawGrandChildren.filter(isTagAvailable)
          if (grandChildren.length > 0) {
            rows.push({ key: child.code, label: child.name, tags: grandChildren })
            allTags.push(...grandChildren)
          }
        } else if (isTagAvailable(child)) {
          directLeafTags.push(child)
          allTags.push(child)
        }
      }

      if (directLeafTags.length > 0) {
        rows.push({ key: '_default', label: '', tags: directLeafTags })
      }
      if (allTags.length === 0) continue
      groups.push({ code: p.code, name: p.name, rows, allTags })
    }
    return groups
  }, [catalog, format, seasonCode])

  const [openTagGroups, setOpenTagGroups] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {
      _core_attrs: true,
    }
    if (selectedTags.length > 0) {
      const tagByCode = new Map(catalog.tags.map((t) => [t.code, t]))
      const selectedSet = new Set(selectedTags)
      for (const t of catalog.tags) {
        if (selectedSet.has(t.code)) {
          let root = t
          while (root.parentCode && tagByCode.has(root.parentCode)) {
            root = tagByCode.get(root.parentCode)!
          }
          init[root.code] = true
        }
      }
    }
    return init
  })

  const toggleTagGroup = (groupCode: string) => {
    setOpenTagGroups((prev) => ({ ...prev, [groupCode]: !prev[groupCode] }))
  }

  const setAllTagGroups = (open: boolean) => {
    const next: Record<string, boolean> = { _core_attrs: open }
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

  const toggleInList = <T extends string>(
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    val: T
  ) => {
    setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]))
  }

  const resetAll = () => {
    setQuery('')
    setVariantSlug('')
    setSelectedKinds([])
    setSelectedCardTypes([])
    setSelectedSubtypes([])
    setRangeMode('contains')
    setRangesStr('')
    setMinAuraStr('')
    setMinLifeStr('')
    setMaxFlareStr('')
    setSelectedTags([])
    setSelectedModes([])
    setIncludeObjects(false)
    setSortBy('name')
  }

  const kindLabelMap: Record<string, string> = {
    normal: '通常札',
    trump: '切札',
    extra: '追加札',
    object: '効果攻撃',
    other: 'その他',
  }
  const modeLabelMap: Record<string, string> = {
    closed: '閉状態',
    open: '開状態',
    normal: '通常使用',
    full_power: '全力化使用',
  }

  const activeChips: { label: string; onClear: () => void }[] = []
  if (query.trim()) activeChips.push({ label: `語句: ${query}`, onClear: () => setQuery('') })
  if (variantSlug) activeChips.push({ label: `メガミ: ${variantSlug}`, onClear: () => setVariantSlug('') })
  selectedKinds.forEach((k) => {
    activeChips.push({
      label: `分類: ${kindLabelMap[k] ?? k}`,
      onClear: () => toggleInList(setSelectedKinds, k),
    })
  })
  selectedCardTypes.forEach((ct) => {
    activeChips.push({
      label: `タイプ: ${cardTypeLabel(ct)}`,
      onClear: () => toggleInList(setSelectedCardTypes, ct),
    })
  })
  selectedSubtypes.forEach((st) => {
    activeChips.push({
      label: `サブ: ${subtypeLabel(st)}`,
      onClear: () => toggleInList(setSelectedSubtypes, st),
    })
  })
  selectedModes.forEach((md) => {
    activeChips.push({
      label: `状態: ${modeLabelMap[md] ?? md}`,
      onClear: () => toggleInList(setSelectedModes, md),
    })
  })
  if (parsedRanges.length > 0) {
    activeChips.push({
      label: `間合(${rangeMode}): ${parsedRanges.join(',')}`,
      onClear: () => setRangesStr(''),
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
    <Layout breadcrumbs={[{ label: 'カード図鑑' }]}>
      <section className="panel">
        <div className="panel-header">
          <h1>カード図鑑（{formatLabel(format)}）</h1>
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
            </div>

            {/* 折りたたみ検索エリア（間合い・ダメージ/フレア・タグ） */}
            <div className="filter-sections mt-sm">
              {/* 間合い検索 */}
              <div className="tag-group-box">
                <div className="tag-group-header-row">
                  <button
                    type="button"
                    className="tag-group-header"
                    onClick={() => setRangeFilterOpen((v) => !v)}
                    aria-expanded={rangeFilterOpen}
                  >
                    <span className="tag-group-arrow">{rangeFilterOpen ? '▼' : '▶'}</span>
                    <span className="tag-group-title">間合い検索</span>
                    {parsedRanges.length > 0 && (
                      <span className="tag-group-badge">設定中: {parsedRanges.join(',')}</span>
                    )}
                  </button>
                </div>
                {rangeFilterOpen && (
                  <div className="filter-section-body">
                    <div className="range-filter-layout">
                      <label className="range-mode-field">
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
                      <div className="range-input-field">
                        <div className="range-input-label-row">
                          <span>適正間合（クリックまたはテキスト入力）</span>
                          <span
                            className="tooltip-hint"
                            tabIndex={0}
                            aria-label="入力例: 3,4 や 0-2（カンマ・スペース・ハイフン区切りに対応）"
                            data-tooltip="例: 3,4 や 0-2（カンマ・スペース・ハイフン区切り対応）"
                          >
                            ?
                          </span>
                        </div>
                        <div className="range-buttons-row">
                          {Array.from({ length: 11 }, (_, n) => {
                            const active = parsedRanges.includes(n)
                            return (
                              <button
                                key={n}
                                type="button"
                                className={`range-num-btn${active ? ' active' : ''}`}
                                onClick={() => toggleRangeNum(n)}
                              >
                                {n}
                              </button>
                            )
                          })}
                          <input
                            type="text"
                            className="range-text-input"
                            value={rangesStr}
                            onChange={(e) => setRangesStr(e.target.value)}
                            placeholder="例: 3,4 や 0-2"
                            title="例: 3,4 や 0-2（カンマ・スペース・ハイフン区切り対応）"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ダメージ・フレア検索 */}
              <div className="tag-group-box">
                <div className="tag-group-header-row">
                  <button
                    type="button"
                    className="tag-group-header"
                    onClick={() => setDamageFlareFilterOpen((v) => !v)}
                    aria-expanded={damageFlareFilterOpen}
                  >
                    <span className="tag-group-arrow">{damageFlareFilterOpen ? '▼' : '▶'}</span>
                    <span className="tag-group-title">ダメージ・フレア検索</span>
                    {(minAuraStr !== '' || minLifeStr !== '' || maxFlareStr !== '') && (
                      <span className="tag-group-badge">
                        設定中:{' '}
                        {[minAuraStr, minLifeStr, maxFlareStr].filter((s) => s !== '').length}
                      </span>
                    )}
                  </button>
                </div>
                {damageFlareFilterOpen && (
                  <div className="filter-section-body">
                    <div className="filter-grid">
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
                  </div>
                )}
              </div>

              {/* タグ検索 */}
              <div className="tag-group-box">
                <div className="tag-group-header-row">
                  <button
                    type="button"
                    className="tag-group-header"
                    onClick={() => setTagFilterOpen((v) => !v)}
                    aria-expanded={tagFilterOpen}
                  >
                    <span className="tag-group-arrow">{tagFilterOpen ? '▼' : '▶'}</span>
                    <span className="tag-group-title">タグ検索</span>
                    {selectedTags.length +
                      selectedKinds.length +
                      selectedCardTypes.length +
                      selectedSubtypes.length +
                      selectedModes.length >
                      0 && (
                        <span className="tag-group-badge">
                          選択中:{' '}
                          {selectedTags.length +
                            selectedKinds.length +
                            selectedCardTypes.length +
                            selectedSubtypes.length +
                            selectedModes.length}
                        </span>
                      )}
                  </button>
                </div>
                {tagFilterOpen && (
                  <div className="filter-section-body">
                    <div className="tag-filter-section">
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
                        {(() => {
                          const coreRows: Array<{
                            label: string
                            items: Array<{ code: string; name: string; checked: boolean; onToggle: () => void }>
                          }> = [
                              {
                                label: '分類',
                                items: (['normal', 'trump', 'extra', 'object', 'other'] as const).map((k) => ({
                                  code: k,
                                  name: kindLabelMap[k],
                                  checked: selectedKinds.includes(k),
                                  onToggle: () => toggleInList<string>(setSelectedKinds, k),
                                })),
                              },
                              {
                                label: 'カードタイプ',
                                items: (['attack', 'action', 'grant', 'variable', 'other'] as const).map((ct) => ({
                                  code: ct,
                                  name: cardTypeLabel(ct),
                                  checked: selectedCardTypes.includes(ct),
                                  onToggle: () => toggleInList(setSelectedCardTypes, ct),
                                })),
                              },
                              {
                                label: 'サブタイプ',
                                items: (['reaction', 'full_power', 'variable'] as const).map((st) => ({
                                  code: st,
                                  name: subtypeLabel(st),
                                  checked: selectedSubtypes.includes(st),
                                  onToggle: () => toggleInList<string>(setSelectedSubtypes, st),
                                })),
                              },
                              {
                                label: '状態',
                                items: (['closed', 'open', 'normal', 'full_power'] as const).map((md) => ({
                                  code: md,
                                  name: modeLabelMap[md],
                                  checked: selectedModes.includes(md),
                                  onToggle: () => toggleInList<string>(setSelectedModes, md),
                                })),
                              },
                            ]
                          const q = tagFilterQuery.trim().toLowerCase()
                          const visibleCoreRows = coreRows
                            .map((r) => ({
                              ...r,
                              items: q
                                ? r.items.filter(
                                  (it) =>
                                    it.name.toLowerCase().includes(q) ||
                                    it.code.toLowerCase().includes(q) ||
                                    r.label.toLowerCase().includes(q),
                                )
                                : r.items,
                            }))
                            .filter((r) => r.items.length > 0)
                          if (q && visibleCoreRows.length === 0) return null

                          const selectedCoreCount =
                            selectedKinds.length +
                            selectedCardTypes.length +
                            selectedSubtypes.length +
                            selectedModes.length
                          const isCoreOpen = q ? true : Boolean(openTagGroups._core_attrs)

                          return (
                            <div className="tag-group-box">
                              <div className="tag-group-header-row">
                                <button
                                  type="button"
                                  className="tag-group-header"
                                  onClick={() => toggleTagGroup('_core_attrs')}
                                  aria-expanded={isCoreOpen}
                                >
                                  <span className="tag-group-arrow">{isCoreOpen ? '▼' : '▶'}</span>
                                  <span className="tag-group-title">分類・カードタイプ・サブタイプ・状態</span>
                                  <span className="tag-group-count">
                                    ({visibleCoreRows.reduce((s, r) => s + r.items.length, 0)})
                                  </span>
                                  {selectedCoreCount > 0 && (
                                    <span className="tag-group-badge">選択中: {selectedCoreCount}</span>
                                  )}
                                </button>
                                {selectedCoreCount > 0 && (
                                  <button
                                    type="button"
                                    className="btn-link btn-xs tag-group-select-all"
                                    onClick={() => {
                                      setSelectedKinds([])
                                      setSelectedCardTypes([])
                                      setSelectedSubtypes([])
                                      setSelectedModes([])
                                    }}
                                  >
                                    全解除
                                  </button>
                                )}
                              </div>
                              {isCoreOpen && (
                                <div className="tag-check-rows">
                                  {visibleCoreRows.map((row) => (
                                    <div key={row.label} className="tag-check-grid">
                                      <span className="tag-row-label">{row.label}</span>
                                      {row.items.map((it) => (
                                        <label key={`${row.label}-${it.code}`} className="tag-check-pill">
                                          <input
                                            type="checkbox"
                                            checked={it.checked}
                                            onChange={it.onToggle}
                                          />
                                          {it.name}
                                        </label>
                                      ))}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                        })()}
                        {tagGroups.map((group) => {
                          const q = tagFilterQuery.trim().toLowerCase()
                          const visibleRows = group.rows
                            .map((row) => ({
                              ...row,
                              tags: q
                                ? row.label.toLowerCase().includes(q)
                                  ? row.tags
                                  : row.tags.filter(
                                    (t) =>
                                      t.name.toLowerCase().includes(q) ||
                                      t.code.toLowerCase().includes(q),
                                  )
                                : row.tags,
                            }))
                            .filter((row) => row.tags.length > 0)
                          const visibleTags = visibleRows.flatMap((row) => row.tags)
                          if (q && visibleTags.length === 0) return null

                          const selectedInGroup = group.allTags.filter((t) =>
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
                                <div className="tag-check-rows">
                                  {visibleRows.map((row) => (
                                    <div key={row.key} className="tag-check-grid">
                                      {row.label && <span className="tag-row-label">{row.label}</span>}
                                      {row.tags.map((t) => (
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
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <label className="inline-check mt-sm">
              <input
                type="checkbox"
                checked={includeObjects || selectedKinds.includes('object')}
                disabled={selectedKinds.includes('object')}
                onChange={(e) => setIncludeObjects(e.target.checked)}
              />
              効果攻撃を含める
            </label>
          </div>
        )}

        <div className="results-bar mt-md">
          <strong>検索結果：{results.length}枚</strong>
          <label className="results-sort">
            <span>並び順</span>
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

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>カード名</th>
                <th>メガミ</th>
                <th>種別</th>
                <th>消費</th>
                <th className="col-damage">ダメージ・納</th>
                <th>効果要約</th>
              </tr>
            </thead>
            <tbody>
              {results.map((item) => {
                const hasRange = formatRange(item.version) !== '-'
                return (
                  <Fragment key={item.card.slug}>
                    <tr className={`card-type-${item.version.cardType}`}>
                      <td data-label="カード名" rowSpan={hasRange ? 2 : undefined}>
                        <AppLink to={`/card/${item.card.slug}`} className="strong-link">
                          {item.card.name}
                        </AppLink>
                        {item.isBanned && <span className="mini-tag ban-tag">禁止</span>}
                      </td>
                      <td data-label="メガミ" rowSpan={hasRange ? 2 : undefined}>
                        {(() => {
                          const appearanceVariantSlugs = (item.card.appearances ?? [])
                            .map((a) => a.variantSlug)
                            .filter(
                              (vs) =>
                                vs !== item.variant.slug &&
                                isVariantAvailable(catalog, vs, format, seasonCode)
                            )
                          const inheritedAnotherSlugs = isOriginVariant(item.variant.variantType)
                            ? catalog.variants
                              .filter(
                                (av) =>
                                  av.megamiSlug === item.variant.megamiSlug &&
                                  !isOriginVariant(av.variantType) &&
                                  av.slug !== item.variant.slug &&
                                  isVariantAvailable(catalog, av.slug, format, seasonCode) &&
                                  isOriginCardUsableInAnother(
                                    catalog,
                                    item.card,
                                    item.variant.slug,
                                    av.slug
                                  )
                              )
                              .map((av) => av.slug)
                            : []
                          const otherVariants = [
                            ...new Set([...appearanceVariantSlugs, ...inheritedAnotherSlugs]),
                          ]
                            .map((vs) => variantMap.get(vs))
                            .filter((v): v is NonNullable<typeof v> => Boolean(v))

                          return (
                            <div className="megami-cell-stack">
                              <AppLink to={`/megami/${item.variant.slug}`} className="megami-cell-link">
                                {(() => {
                                  const label = formatMegamiDisplayName(
                                    item.megami.name,
                                    item.variant,
                                    false
                                  )
                                  const idx = label.indexOf('【')
                                  if (idx === -1) return <span>{label}</span>
                                  return (
                                    <span className="megami-name-wrap">
                                      <span className="nowrap">{label.slice(0, idx)}</span>
                                      <span className="nowrap">{label.slice(idx)}</span>
                                    </span>
                                  )
                                })()}
                              </AppLink>
                              {otherVariants.length > 0 && (
                                <div className="megami-also-variants">
                                  {otherVariants.map((av) => {
                                    const am = megamiMap.get(av.megamiSlug)
                                    const fullName = am ? formatMegamiDisplayName(am.name, av) : av.slug
                                    const shortLabel =
                                      av.megamiSlug === item.megami.slug
                                        ? av.weapon || getVariantShortCode(av) || av.title || av.slug
                                        : am
                                          ? formatMegamiDisplayName(am.name, av, false)
                                          : av.slug
                                    return (
                                      <AppLink
                                        key={av.slug}
                                        to={`/megami/${av.slug}`}
                                        className="variant-chip-link"
                                        title={fullName}
                                      >
                                        {shortLabel}
                                      </AppLink>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          )
                        })()}
                      </td>
                      <td data-label="種別">
                        <div className="badge-row">
                          <span className={`kind-badge ${item.card.kind}`}>
                            {cardKindLabel(item.card.kind)}
                          </span>
                          <span className={`type-badge type-${item.version.cardType}`}>
                            {cardTypeLabel(item.version.cardType)}
                          </span>
                          {item.version.subtypes.map((s) => (
                            <span key={s} className={`mini-tag sub-${s}`}>
                              {subtypeLabel(s)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td
                        data-label="消費"
                        className={`mono${item.card.kind !== 'trump' ? ' mobile-empty-hide' : ''}`}
                      >
                        {item.card.kind === 'trump'
                          ? item.version.flareCost !== null
                            ? item.version.flareCost
                            : '-'
                          : '-'}
                      </td>
                      <td
                        data-label={
                          item.version.cardType === 'attack'
                            ? 'ダメージ'
                            : item.version.cardType === 'grant'
                              ? '納'
                              : 'ダメージ・納'
                        }
                        className="mono col-damage"
                      >
                        {item.version.cardType === 'attack' ? (
                          (() => {
                            const parts = formatDamageParts(item.version)
                            if (parts.length === 0) return '-'
                            if (parts.length === 1) return <span className="nowrap">{parts[0]}</span>
                            return (
                              <span className="damage-mode-list">
                                {parts.map((part, idx) => (
                                  <span key={idx} className="damage-mode-item nowrap">
                                    {part}
                                    {idx < parts.length - 1 && (
                                      <span className="mobile-only-inline">{'\u00A0/\u00A0'}</span>
                                    )}
                                  </span>
                                ))}
                              </span>
                            )
                          })()
                        ) : item.version.chargeCost !== null ? (
                          <span className="nowrap">
                            <span className="desktop-only-inline">納</span>
                            {item.version.chargeCost}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td
                        data-label="適正間合"
                        className={`desktop-hide${!hasRange ? ' mobile-empty-hide' : ''}`}
                      >
                        <CompactRangeMap version={item.version} />
                      </td>
                      <td
                        data-label="効果要約"
                        rowSpan={hasRange ? 2 : undefined}
                        className={
                          isEmptyAttackEffect(item.version, item.tags) ? 'mobile-empty-hide' : undefined
                        }
                      >
                        <div className="effect-cell-stack">
                          <div>{item.version.effectText}</div>
                          <RechargeInfo
                            tags={item.tags}
                            rechargeCondition={item.version.rechargeCondition}
                            className="recharge-cell recharge-cell-below"
                          />
                        </div>
                      </td>
                    </tr>
                    {hasRange && (
                      <tr className={`card-type-${item.version.cardType} card-range-subrow`}>
                        <td colSpan={3} className="card-range-subcell">
                          <CompactRangeMap version={item.version} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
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
  const [includeGeneratedObjectCounters, setIncludeGeneratedObjectCounters] = useState(false)
  const [otherCardsOpen, setOtherCardsOpen] = useState(true)

  const card = catalog.cards.find((c) => c.slug === slug)
  const variant = card ? catalog.variants.find((v) => v.slug === card.variantSlug) : undefined
  const megami = variant ? catalog.megami.find((m) => m.slug === variant.megamiSlug) : undefined
  const originVariant =
    variant && !isOriginVariant(variant.variantType)
      ? catalog.variants.find(
        (v) => v.megamiSlug === variant.megamiSlug && isOriginVariant(v.variantType)
      )
      : undefined
  const replacedOriginCard =
    card && originVariant && !card.isExtra && card.kind !== 'object'
      ? catalog.cards.find(
        (c) =>
          cardHasVariant(c, originVariant.slug) &&
          c.slot === card.slot &&
          !c.isExtra &&
          c.kind !== 'object'
      )
      : undefined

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
    modes.length > 0 && modes.some((m) => m.mode === selectedMode) ? selectedMode : ''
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

  const rangeMapModeRows = modes
    .filter((m) => (m.cardType ?? resolved.version.cardType) === 'attack')
    .map((m) => ({
      mode: m.mode,
      label: m.modeLabel,
      rangeMin: m.rangeMin,
      rangeMax: m.rangeMax,
      ranges: m.ranges,
    }))
  const showRangeMap =
    modes.length > 0
      ? rangeMapModeRows.some((m) => m.ranges.length > 0 || (m.rangeMin !== null && m.rangeMax !== null))
      : resolved.version.cardType === 'attack'

  const attackModeEntries =
    modes.length > 0
      ? (activeModeCode
        ? modes.filter((m) => m.mode === activeModeCode)
        : modes
      )
        .map((m) => {
          const mr = resolveCardForMode(resolved, m.mode)
          return {
            mode: m,
            resolved: mr,
            counters: generateAttackCounters(catalog, mr, resolvedCards, {
              filterVariantSlugs: filterSlugs,
            }),
          }
        })
        .filter((e) => e.resolved.version.cardType === 'attack')
      : resolved.version.cardType === 'attack'
        ? [
          {
            mode: null,
            resolved,
            counters: attackCounters,
          },
        ]
        : []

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

  const otherVariantCards = resolveVariantCardList(catalog, variant, format, seasonCode).filter(
      (x) => x.card.slug !== card.slug
    )

  const generatedAttackObjects = allCardsIncludingUnavailable.filter(
    (c) => c.card.kind === 'object' && parseObtainFrom(c.card.obtainFrom).includes(card.slug)
  )

  const generatedAttackCounterEntries = includeGeneratedObjectCounters
    ? generatedAttackObjects.map((obj) => ({
      obj,
      counters: generateAttackCounters(catalog, obj, resolvedCards, {
        filterVariantSlugs: filterSlugs,
      }),
    }))
    : []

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
            </p>
          </div>
        </div>
        <div className="entity-hero-grid mt-md">
          <div>
            <div className="table-wrap">
              <table className="kv-table kv-vertical">
                <tbody>
                  {replacedOriginCard && (
                    <tr>
                      <th>差し替え元</th>
                      <td>
                        <AppLink to={`/card/${replacedOriginCard.slug}`} className="strong-link">
                          {replacedOriginCard.name}
                        </AppLink>
                      </td>
                    </tr>
                  )}
                  <tr>
                    <th>種別</th>
                    <td>
                      <div className="badge-row">
                        <AppLink to={`/card/?kind=${card.kind}`} className={`kind-badge ${card.kind}`}>
                          {cardKindLabel(card.kind)}
                        </AppLink>
                        <AppLink
                          to={`/card/?type=${resolved.version.cardType}`}
                          className={`type-badge type-${resolved.version.cardType}`}
                        >
                          {cardTypeLabel(resolved.version.cardType)}
                        </AppLink>
                        {resolved.version.subtypes.map((s) => (
                          <AppLink key={s} to={`/card/?sub=${s}`} className={`mini-tag sub-${s}`}>
                            {subtypeLabel(s)}
                          </AppLink>
                        ))}
                      </div>
                    </td>
                  </tr>
                  {resolved.version.cardType === 'attack' && (
                    <>
                      <tr>
                        <th>適正間合</th>
                        <td className="mono">{formatRange(resolved.version)}</td>
                      </tr>
                      <tr>
                        <th>ダメージ</th>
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
                          <RechargeInfo
                            tags={resolved.tags}
                            rechargeCondition={resolved.version.rechargeCondition}
                            emptyFallback="-"
                          />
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
                    <th>適正間合</th>
                    {resolved.version.cardType === 'attack' && <th>ダメージ</th>}
                    {resolved.version.cardType === 'grant' && <th>納</th>}
                    <th>効果</th>
                  </tr>
                </thead>
                <tbody>
                  {modes.map((m) => {
                    const mVersion = resolveCardForMode(resolved, m.mode).version
                    return (
                      <tr key={m.mode} className={`card-type-${mVersion.cardType}`}>
                        <td data-label="状態" className="nowrap">
                          <strong>{m.modeLabel}</strong>
                        </td>
                        <td
                          data-label="適正間合"
                          className={formatRange(mVersion) === '-' ? 'mobile-empty-hide' : undefined}
                        >
                          <CompactRangeMap version={mVersion} />
                        </td>
                        {resolved.version.cardType === 'attack' && (
                          <td data-label="ダメージ" className="mono">
                            {formatDamage(mVersion)}
                          </td>
                        )}
                        {resolved.version.cardType === 'grant' && (
                          <td data-label="納" className="mono">
                            {mVersion.chargeCost !== null ? mVersion.chargeCost : '-'}
                          </td>
                        )}
                        <td data-label="効果">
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

        {showRangeMap && (
          <div className="mt-md">
            <RangeMapBar
              rangeMin={resolved.version.rangeMin}
              rangeMax={resolved.version.rangeMax}
              ranges={resolved.version.ranges}
              modeRows={rangeMapModeRows}
              activeMode={activeModeCode}
            />
          </div>
        )}
      </section>

      {/* 2.5. 効果攻撃 */}
      {generatedAttackObjects.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <h2>効果攻撃</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {generatedAttackObjects.map((obj) => (
              <div
                key={obj.card.slug}
                style={{
                  paddingTop: 12,
                  borderTop: '1px solid var(--border)',
                }}
              >
                <div className="entity-header" style={{ marginBottom: 8 }}>
                  <h3 style={{ margin: 0 }}>
                    <AppLink to={`/card/${obj.card.slug}`} className="strong-link">
                      {obj.card.name}
                    </AppLink>
                  </h3>
                </div>

                <div className="table-wrap">
                  <table className="kv-table kv-vertical">
                    <tbody>
                      <tr>
                        <th>適正間合</th>
                        <td className="mono">{formatRange(obj.version)}</td>
                      </tr>
                      <tr>
                        <th>ダメージ</th>
                        <td className="mono">{formatDamage(obj.version)}</td>
                      </tr>
                      {obj.version.effectText && (
                        <tr>
                          <th>効果</th>
                          <td>
                            <KeywordText text={obj.version.effectText} />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-sm">
                  <RangeMapBar
                    rangeMin={obj.version.rangeMin}
                    rangeMax={obj.version.rangeMax}
                    ranges={obj.version.ranges}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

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
          {modes.length > 0 && (
            <div className="inline-actions" role="group" aria-label="表示状態の切り替え">
              {modes.map((m) => (
                <button
                  key={m.mode}
                  type="button"
                  className={`tab-btn ${activeModeCode === m.mode ? 'active' : ''}`}
                  onClick={() => setSelectedMode(m.mode)}
                >
                  {m.modeLabel}状態
                </button>
              ))}
              <button
                type="button"
                className={`tab-btn ${activeModeCode === '' ? 'active' : ''}`}
                onClick={() => setSelectedMode('')}
              >
                共通
              </button>
            </div>
          )}
        </div>

        {(attackModeEntries.length > 0 || generatedAttackObjects.length > 0) && (
          <div className="mb-md">
            <div className="panel-header">
              {generatedAttackObjects.length > 0 && (
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={includeGeneratedObjectCounters}
                    onChange={(e) => setIncludeGeneratedObjectCounters(e.target.checked)}
                  />
                  効果攻撃の対策を含む（{generatedAttackObjects.length}件）
                </label>
              )}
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
            {attackModeEntries.map((entry) => (
              <div key={entry.mode?.mode ?? 'base'} className="mt-sm">
                {entry.mode && activeModeCode === '' && (
                  <h4 className="mb-xs">{entry.mode.modeLabel}状態への対策</h4>
                )}
                <AttackCounterTable result={entry.counters} />
              </div>
            ))}
            {attackModeEntries.length === 0 && !includeGeneratedObjectCounters && (
              <p className="muted mt-sm">
                このカード自体は《攻撃》ではありません。「効果攻撃の対策を含む」にチェックを入れると、効果攻撃への対策を表示できます。
              </p>
            )}
            {generatedAttackCounterEntries.map(({ obj, counters }) => (
              <div key={obj.card.slug} className="mt-md">
                <h4 className="mb-xs">
                  <AppLink to={`/card/${obj.card.slug}`}>{obj.card.name}</AppLink> への対策
                </h4>
                <AttackCounterTable result={counters} />
              </div>
            ))}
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
          <div className="panel-header">
            <h2>{formatMegamiDisplayName(megami.name, variant)} の他のカード</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setOtherCardsOpen((prev) => !prev)}
              aria-expanded={otherCardsOpen}
            >
              {otherCardsOpen ? '閉じる' : '開く'}
            </button>
          </div>
          {otherCardsOpen && <VariantCardGroupTables items={otherVariantCards} catalog={catalog} />}
      </section>
    </Layout>
  )
}

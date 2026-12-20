import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../context/AppContext'
import type { Card, CardType, CardVersion, MegamiVariant, TagCategory, TagDef, TimingKind } from '../types/domain'

interface CsvTagRow {
  card_slug: string
  season_code: string
  pool_series: string
  tag_code: string
  params_json: string
  timing: string
  mode?: string
}

interface CardItem {
  version: CardVersion
  card: Card | undefined
  variant: MegamiVariant | undefined
  key: string
}

const CATEGORY_LABELS: Record<TagCategory, string> = {
  property: '特性 (property)',
  effect: '効果 (effect)',
  condition: '条件・参照 (condition)',
  after_attack: '攻撃後 (after_attack)',
  unique: '固有ギミック (unique)',
  style: 'スタイル (style)',
}

const COUNTER_NUMERIC_KEYS = [
  '前ステップ数',
  '後ステップ数',
  'オーラ軽減数',
  'ライフ軽減数',
  'オーラ回復数',
  'ライフ回復数',
] as const

type CounterNumericKey = (typeof COUNTER_NUMERIC_KEYS)[number]

interface CounterPerfState {
  values: Record<CounterNumericKey, { count: string; cond: string }>
  negateCond: string
  phaseEndCond: string
  extraLines: string
}

function emptyCounterPerf(): CounterPerfState {
  return {
    values: {
      前ステップ数: { count: '', cond: '' },
      後ステップ数: { count: '', cond: '' },
      オーラ軽減数: { count: '', cond: '' },
      ライフ軽減数: { count: '', cond: '' },
      オーラ回復数: { count: '', cond: '' },
      ライフ回復数: { count: '', cond: '' },
    },
    negateCond: '',
    phaseEndCond: '',
    extraLines: '',
  }
}

function parseCounterPerf(text: string): CounterPerfState {
  const state = emptyCounterPerf()
  const extra: string[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const negMatch = line.match(/^打ち消し\s*[：:]\s*(.*)$/)
    if (negMatch) {
      state.negateCond = negMatch[1].trim()
      continue
    }
    const phaseEndMatch = line.match(/^フェイズ終了\s*[：:]\s*(.*)$/)
    if (phaseEndMatch) {
      state.phaseEndCond = phaseEndMatch[1].trim()
      continue
    }
    let matchedKey = false
    for (const key of COUNTER_NUMERIC_KEYS) {
      const m = line.match(new RegExp(`^${key}\\s*[：:]\\s*([^：:]*?)(?:\\s*[：:]\\s*(.*))?$`))
      if (m) {
        state.values[key] = {
          count: (m[1] ?? '').trim(),
          cond: (m[2] ?? '').trim(),
        }
        matchedKey = true
        break
      }
    }
    if (!matchedKey) extra.push(line)
  }
  state.extraLines = extra.join('\n')
  return state
}

function serializeCounterPerf(state: CounterPerfState): string {
  const lines: string[] = []
  for (const key of COUNTER_NUMERIC_KEYS) {
    const { count, cond } = state.values[key]
    const c = count.trim()
    const cd = cond.trim()
    if (!c && !cd) continue
    lines.push(cd ? `${key}：${c}：${cd}` : `${key}：${c}`)
  }
  if (state.negateCond.trim()) {
    lines.push(`打ち消し：${state.negateCond.trim()}`)
  }
  if (state.phaseEndCond.trim()) {
    lines.push(`フェイズ終了：${state.phaseEndCond.trim()}`)
  }
  if (state.extraLines.trim()) {
    lines.push(state.extraLines.trim())
  }
  return lines.join('\n')
}

const TIMING_OPTIONS: Array<{ value: '' | TimingKind; label: string }> = [
  { value: '', label: '指定なし' },
  { value: 'before_attack', label: 'before_attack' },
  { value: 'on_attack', label: 'on_attack' },
  { value: 'state', label: 'state' },
]

function makeVersionKey(cardSlug: string, seasonCode: string, poolSeries: string): string {
  return `${cardSlug}::${seasonCode}::${poolSeries}`
}

function suggestTagCodes(item: CardItem, selectableTags: TagDef[]): string[] {
  const { version } = item
  const text = version.effectText || ''
  const suggested = new Set<string>()
  const validCodes = new Set(selectableTags.map((t) => t.code))
  const add = (code: string) => {
    if (validCodes.has(code)) suggested.add(code)
  }

  // Damage pattern
  if (version.cardType === 'attack') {
    if (version.auraDamage === 3 && version.lifeDamage === 1) add('dmg_3_1')
    if (version.auraDamage === 2 && version.lifeDamage === 2) add('dmg_2_2')
    if (version.auraDamage === 3 && version.lifeDamage === 2) add('dmg_3_2')
    if (version.auraDamage === null && version.lifeDamage !== null) add('no_aura_choice')
    if (version.lifeDamage === null && version.auraDamage !== null) add('no_life_choice')
    if (
      version.auraDamage !== null &&
      version.lifeDamage !== null &&
      version.auraDamage < version.lifeDamage
    ) {
      add('aura_less_than_life')
    }
  }

  // Keyword rules in effectText
  const keywordRules: Array<[RegExp, string]> = [
    [/終端/, 'terminal'],
    [/隙/, 'opening'],
    [/使用済/, 'used'],
    [/【常時】/, 'always_active'],
    [/【展開時】/, 'on_deploy'],
    [/【展開中】/, 'while_deployed'],
    [/【破棄時】/, 'on_discard'],
    [/【即再起】/, 'instant_reprise'],
    [/再構成/, 'reconstruct'],
    [/対応不可/, 'unblockable'],
    [/不可避/, 'unavoidable'],
    [/超克/, 'chokoku'],
    [/距離拡大（遠/, 'expand_range_far'],
    [/距離拡大（近/, 'expand_range_near'],
    [/距離縮小（遠/, 'shrink_range_far'],
    [/距離縮小（近/, 'shrink_range_near'],
    [/相手を畏縮|相手は畏縮/, 'opp_cower'],
    [/あなたは畏縮|自.*畏縮/, 'self_cower'],
    [/基本動作/, 'any_basic_action'],
    [/→/, 'arrow'],
    [/ダスト→/, 'dust_minus'],
    [/→ダスト/, 'dust_plus'],
    [/→自オーラ/, 'self_aura_plus'],
    [/自オーラ→/, 'self_aura_minus'],
    [/→自フレア/, 'self_flare_plus'],
    [/自フレア→/, 'self_flare_minus'],
    [/→自ライフ/, 'self_life_plus'],
    [/自ライフ→/, 'self_life_minus'],
    [/→相オーラ/, 'opp_aura_plus'],
    [/相オーラ→/, 'opp_aura_minus'],
    [/→相フレア/, 'opp_flare_plus'],
    [/相フレア→/, 'opp_flare_minus'],
    [/決死/, 'kesshi'],
    [/八相/, 'hassou'],
    [/連火/, 'renka'],
    [/境地/, 'kyouchi'],
    [/設置/, 'setup'],
    [/機巧/, 'karakuri'],
    [/燃焼/, 'nenshou'],
    [/騎動/, 'kidou'],
    [/凍結/, 'freeze'],
    [/開花/, 'kaika'],
    [/構想/, 'kousou'],
    [/禁忌/, 'kinki'],
    [/偽証/, 'gishou'],
    [/裂傷/, 'resshou'],
    [/纏い/, 'matoi'],
    [/宿し/, 'yadoshi'],
    [/前進/, 'zenshin'],
    [/離脱/, 'ridatsu'],
    [/後退/, 'koutai'],
  ]

  for (const [pattern, code] of keywordRules) {
    if (pattern.test(text)) add(code)
  }

  // Exact tag name match for 2+ char Japanese tag names
  for (const tag of selectableTags) {
    if (tag.name.length >= 2 && !tag.name.includes('（') && text.includes(tag.name)) {
      suggested.add(tag.code)
    }
  }

  return Array.from(suggested)
}

export function DevTaggerPage() {
  const { catalog } = useApp()

  const [rows, setRows] = useState<CsvTagRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [seedMessage, setSeedMessage] = useState<string | null>(null)
  const [rebuildingSeed, setRebuildingSeed] = useState(false)

  // Filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'untagged' | 'tagged'>('all')
  const [variantFilter, setVariantFilter] = useState<string>('all')
  const [cardSearch, setCardSearch] = useState('')
  const [filterTags, setFilterTags] = useState<string[]>([])
  const [tagFilterOpen, setTagFilterOpen] = useState(false)
  const [tagFilterSearch, setTagFilterSearch] = useState('')
  const [currentIndex, setCurrentIndex] = useState(0)
  const [activeMode, setActiveMode] = useState('')
  const [localVersionOverrides, setLocalVersionOverrides] = useState<Record<string, CardVersion>>({})
  const [localCounterOverrides, setLocalCounterOverrides] = useState<Record<string, string>>({})
  const [cardEditOpen, setCardEditOpen] = useState(true)
  const [editCardType, setEditCardType] = useState<CardType>('attack')
  const [editSubtypes, setEditSubtypes] = useState<string[]>([])
  const [editRangesStr, setEditRangesStr] = useState('')
  const [editAuraStr, setEditAuraStr] = useState('')
  const [editLifeStr, setEditLifeStr] = useState('')
  const [editFlareStr, setEditFlareStr] = useState('')
  const [editRechargeStr, setEditRechargeStr] = useState('')
  const [editChargeStr, setEditChargeStr] = useState('')
  const [editIsExtra, setEditIsExtra] = useState(false)
  const [editEffectText, setEditEffectText] = useState('')
  const [editCounterText, setEditCounterText] = useState('')
  const [cardSaveStatus, setCardSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [cardSaveError, setCardSaveError] = useState<string | null>(null)

  // Tag picker state
  const [tagDefs, setTagDefs] = useState<TagDef[]>(() => catalog.tags)
  const [tagSearch, setTagSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | TagCategory>('all')

  // Inline new tag creation state
  const [showNewTagForm, setShowNewTagForm] = useState(false)
  const [newTagCategory, setNewTagCategory] = useState<TagCategory>('effect')
  const [newTagParent, setNewTagParent] = useState<string>('')
  const [newTagCode, setNewTagCode] = useState('')
  const [newTagName, setNewTagName] = useState('')
  const [newTagDesc, setNewTagDesc] = useState('')
  const [attachNewTagToCard, setAttachNewTagToCard] = useState(true)
  const [newTagError, setNewTagError] = useState<string | null>(null)
  const [addingTag, setAddingTag] = useState(false)

  const tagSearchInputRef = useRef<HTMLInputElement | null>(null)
  const saveTimerRef = useRef<number | null>(null)

  // Load live CSV rows (and tags.csv) from Vite dev middleware
  useEffect(() => {
    let active = true
    fetch('/__dev/tagger/data')
      .then(async (res) => {
        if (!res.ok) throw new Error(await res.text())
        return res.json() as Promise<{
          rows: CsvTagRow[]
          tags?: Array<{
            category: string
            code: string
            parent_code: string
            name: string
            description: string
          }>
        }>
      })
      .then((data) => {
        if (!active) return
        setRows(data.rows)
        if (data.tags && data.tags.length > 0) {
          setTagDefs(
            data.tags.map((t) => ({
              category: t.category.trim() as TagCategory,
              code: t.code.trim(),
              parentCode: t.parent_code.trim() || null,
              name: t.name.trim(),
              description: t.description.trim() || null,
            })),
          )
        }
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setSaveStatus('error')
        setSaveError(String(err))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const persistRows = useCallback(async (nextRows: CsvTagRow[]) => {
    setSaveStatus('saving')
    setSaveError(null)
    try {
      const res = await fetch('/__dev/tagger/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: nextRows }),
      })
      if (!res.ok) throw new Error(await res.text())
      setSaveStatus('saved')
    } catch (err) {
      setSaveStatus('error')
      setSaveError(String(err))
    }
  }, [])

  const updateRowsAndSave = useCallback(
    (updater: (prev: CsvTagRow[]) => CsvTagRow[], debounceMs = 0) => {
      setRows((prev) => {
        const next = updater(prev)
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current)
          saveTimerRef.current = null
        }
        if (debounceMs > 0) {
          setSaveStatus('saving')
          saveTimerRef.current = window.setTimeout(() => {
            void persistRows(next)
          }, debounceMs)
        } else {
          void persistRows(next)
        }
        return next
      })
    },
    [persistRows],
  )

  // Maps for catalog lookup
  const cardBySlug = useMemo(() => {
    const map = new Map<string, Card>()
    for (const c of catalog.cards) map.set(c.slug, c)
    return map
  }, [catalog.cards])

  const variantBySlug = useMemo(() => {
    const map = new Map<string, MegamiVariant>()
    for (const v of catalog.variants) map.set(v.slug, v)
    return map
  }, [catalog.variants])

  const megamiOrderBySlug = useMemo(() => {
    const map = new Map<string, number>()
    for (const m of catalog.megami) map.set(m.slug, m.sortOrder)
    return map
  }, [catalog.megami])

  // Build sorted list of all CardVersions
  const allItems = useMemo<CardItem[]>(() => {
    return [...catalog.cardVersions]
      .map((baseVersion) => {
        const key = makeVersionKey(baseVersion.cardSlug, baseVersion.seasonCode, baseVersion.poolSeries)
        const version = localVersionOverrides[key] ?? baseVersion
        const card = cardBySlug.get(version.cardSlug)
        const vSlug = version.variantSlug ?? card?.variantSlug ?? ''
        const variant = variantBySlug.get(vSlug)
        return {
          version,
          card,
          variant,
          key,
        }
      })
      .sort((a, b) => {
        const moA = a.variant ? (megamiOrderBySlug.get(a.variant.megamiSlug) ?? 999) : 999
        const moB = b.variant ? (megamiOrderBySlug.get(b.variant.megamiSlug) ?? 999) : 999
        if (moA !== moB) return moA - moB
        const vA = a.variant?.slug ?? ''
        const vB = b.variant?.slug ?? ''
        if (vA !== vB) return vA.localeCompare(vB)
        const sA = a.version.slot ?? a.card?.slot ?? ''
        const sB = b.version.slot ?? b.card?.slot ?? ''
        return sA.localeCompare(sB)
      })
  }, [catalog.cardVersions, localVersionOverrides, cardBySlug, variantBySlug, megamiOrderBySlug])

  // Group CSV rows by card version key
  const rowsByKey = useMemo(() => {
    const map = new Map<string, CsvTagRow[]>()
    for (const r of rows) {
      const k = makeVersionKey(r.card_slug, r.season_code, r.pool_series)
      const list = map.get(k)
      if (list) list.push(r)
      else map.set(k, [r])
    }
    return map
  }, [rows])

  // Filtered card items
  const filteredItems = useMemo(() => {
    const q = cardSearch.trim().toLowerCase()
    return allItems.filter((item) => {
      const assigned = rowsByKey.get(item.key) ?? []
      if (statusFilter === 'untagged' && assigned.length > 0) return false
      if (statusFilter === 'tagged' && assigned.length === 0) return false
      if (variantFilter !== 'all' && item.variant?.slug !== variantFilter) return false
      if (filterTags.length > 0) {
        const assignedCodes = new Set(assigned.map((r) => r.tag_code))
        for (const reqTag of filterTags) {
          if (!assignedCodes.has(reqTag)) return false
        }
      }
      if (q) {
        const name = (item.version.name ?? item.card?.name ?? '').toLowerCase()
        const reading = (item.version.reading ?? item.card?.reading ?? '').toLowerCase()
        const effect = (item.version.effectText ?? '').toLowerCase()
        const slug = item.version.cardSlug.toLowerCase()
        if (!name.includes(q) && !reading.includes(q) && !effect.includes(q) && !slug.includes(q)) {
          return false
        }
      }
      return true
    })
  }, [allItems, rowsByKey, statusFilter, variantFilter, filterTags, cardSearch])

  const toggleFilterTag = useCallback((code: string) => {
    setFilterTags((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    )
    setCurrentIndex(0)
  }, [])

  const safeIndex = filteredItems.length > 0 ? Math.min(currentIndex, filteredItems.length - 1) : 0
  const currentItem = filteredItems[safeIndex]

  useEffect(() => {
    if (!currentItem) {
      if (activeMode !== '') setActiveMode('')
      return
    }
    const modes = currentItem.version.modes ?? []
    const hideCommon = modes.some((m) => m.mode === 'normal')
    if (hideCommon && (activeMode === '' || !modes.some((m) => m.mode === activeMode))) {
      setActiveMode(modes[0].mode)
      return
    }
    if (activeMode !== '' && !modes.some((m) => m.mode === activeMode)) {
      setActiveMode('')
    }
  }, [currentItem, activeMode])

  const effectiveCurrentItem = useMemo<CardItem | undefined>(() => {
    if (!currentItem) return undefined
    if (!activeMode) return currentItem
    const m = currentItem.version.modes?.find((x) => x.mode === activeMode)
    if (!m) return currentItem
    return {
      ...currentItem,
      version: {
        ...currentItem.version,
        cardType: m.cardType ?? currentItem.version.cardType,
        subtypes: m.subtypes ?? currentItem.version.subtypes,
        ranges: m.ranges,
        rangeMin: m.rangeMin,
        rangeMax: m.rangeMax,
        auraDamage: m.auraDamage,
        lifeDamage: m.lifeDamage,
        chargeCost: m.chargeCost ?? currentItem.version.chargeCost,
        effectText: m.effectText || currentItem.version.effectText,
      },
    }
  }, [currentItem, activeMode])

  useEffect(() => {
    if (!effectiveCurrentItem) return
    const v = effectiveCurrentItem.version
    setEditCardType(v.cardType)
    setEditSubtypes(v.subtypes ?? [])
    setEditRangesStr((v.ranges ?? []).join(','))
    setEditAuraStr(v.auraDamage !== null && v.auraDamage !== undefined ? String(v.auraDamage) : '')
    setEditLifeStr(v.lifeDamage !== null && v.lifeDamage !== undefined ? String(v.lifeDamage) : '')
    setEditFlareStr(v.flareCost !== null && v.flareCost !== undefined ? String(v.flareCost) : '')
    setEditRechargeStr(v.rechargeCondition ?? '')
    setEditChargeStr(v.chargeCost !== null && v.chargeCost !== undefined ? String(v.chargeCost) : '')
    setEditIsExtra(Boolean(v.isExtra ?? effectiveCurrentItem.card?.isExtra))
    setEditEffectText(v.effectText ?? '')
    setEditCounterText(
      localCounterOverrides[v.cardSlug] ?? effectiveCurrentItem.card?.counterText ?? ''
    )
    setCardSaveStatus('idle')
    setCardSaveError(null)
  }, [effectiveCurrentItem, activeMode, localCounterOverrides])

  const parsedEditRanges = useMemo(() => {
    const nums = new Set<number>()
    for (const part of editRangesStr.split(/[,|、\s]+/)) {
      const p = part.trim()
      if (!p) continue
      const rm = p.match(/^(-?\d+)\s*[-〜~]\s*(-?\d+)$/)
      if (rm) {
        const a = Number(rm[1])
        const b = Number(rm[2])
        for (let n = Math.min(a, b); n <= Math.max(a, b); n++) nums.add(n)
      } else if (/^-?\d+$/.test(p)) {
        nums.add(Number(p))
      }
    }
    return [...nums].sort((a, b) => a - b)
  }, [editRangesStr])

  const toggleEditRangeNum = useCallback(
    (n: number) => {
      const next = new Set(parsedEditRanges)
      if (next.has(n)) next.delete(n)
      else next.add(n)
      setEditRangesStr([...next].sort((a, b) => a - b).join(','))
    },
    [parsedEditRanges],
  )

  const toggleEditSubtype = useCallback((sub: string) => {
    setEditSubtypes((prev) => (prev.includes(sub) ? prev.filter((s) => s !== sub) : [...prev, sub]))
  }, [])

  const saveCardFields = useCallback(async () => {
    if (!currentItem) return
    const v = currentItem.version
    setCardSaveStatus('saving')
    setCardSaveError(null)
    const toNullInt = (s: string) => {
      const t = s.trim()
      if (t === '' || !/^-?\d+$/.test(t)) return null
      return Number(t)
    }
    const rangesCsv = parsedEditRanges.join(',')
    const subtypesCsv = editSubtypes.join('|')
    try {
      if (activeMode) {
        const res = await fetch('/__dev/tagger/save-mode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            card_slug: v.cardSlug,
            season_code: v.seasonCode,
            pool_series: v.poolSeries,
            mode: activeMode,
            card_type: editCardType,
            subtypes: subtypesCsv,
            ranges: rangesCsv,
            aura_damage: editAuraStr.trim(),
            life_damage: editLifeStr.trim(),
            charge_cost: editChargeStr.trim(),
            effect_text: editEffectText,
          }),
        })
        if (!res.ok) throw new Error(await res.text())
        const counterRes = await fetch('/__dev/tagger/save-card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: v.cardSlug,
            season_code: v.seasonCode,
            pool_series: v.poolSeries,
            counter_text: editCounterText,
          }),
        })
        if (!counterRes.ok) throw new Error(await counterRes.text())
        setLocalCounterOverrides((prev) => ({
          ...prev,
          [v.cardSlug]: editCounterText,
        }))
        setLocalVersionOverrides((prev) => ({
          ...prev,
          [currentItem.key]: {
            ...v,
            modes: (v.modes ?? []).map((m) =>
              m.mode === activeMode
                ? {
                    ...m,
                    cardType: editCardType,
                    subtypes: editSubtypes,
                    ranges: parsedEditRanges,
                    rangeMin: parsedEditRanges.length > 0 ? parsedEditRanges[0] : null,
                    rangeMax:
                      parsedEditRanges.length > 0
                        ? parsedEditRanges[parsedEditRanges.length - 1]
                        : null,
                    auraDamage: toNullInt(editAuraStr),
                    lifeDamage: toNullInt(editLifeStr),
                    chargeCost: toNullInt(editChargeStr),
                    effectText: editEffectText,
                  }
                : m,
            ),
          },
        }))
      } else {
        const res = await fetch('/__dev/tagger/save-card', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: v.cardSlug,
            season_code: v.seasonCode,
            pool_series: v.poolSeries,
            is_extra: editIsExtra ? '1' : '',
            card_type: editCardType,
            subtypes: subtypesCsv,
            ranges: rangesCsv,
            aura_damage: editAuraStr.trim(),
            life_damage: editLifeStr.trim(),
            flare_cost: editFlareStr.trim(),
            recharge_condition: editRechargeStr.trim(),
            charge_cost: editChargeStr.trim(),
            effect_text: editEffectText,
            counter_text: editCounterText,
          }),
        })
        if (!res.ok) throw new Error(await res.text())
        setLocalCounterOverrides((prev) => ({
          ...prev,
          [v.cardSlug]: editCounterText,
        }))
        setLocalVersionOverrides((prev) => ({
          ...prev,
          [currentItem.key]: {
            ...v,
            isExtra: editIsExtra,
            cardType: editCardType,
            subtypes: editSubtypes,
            ranges: parsedEditRanges,
            rangeMin: parsedEditRanges.length > 0 ? parsedEditRanges[0] : null,
            rangeMax:
              parsedEditRanges.length > 0 ? parsedEditRanges[parsedEditRanges.length - 1] : null,
            auraDamage: toNullInt(editAuraStr),
            lifeDamage: toNullInt(editLifeStr),
            flareCost: toNullInt(editFlareStr),
            rechargeCondition: editRechargeStr.trim() || null,
            chargeCost: toNullInt(editChargeStr),
            effectText: editEffectText,
          },
        }))
      }
      setCardSaveStatus('saved')
    } catch (err) {
      setCardSaveStatus('error')
      setCardSaveError(String(err))
    }
  }, [
    currentItem,
    activeMode,
    parsedEditRanges,
    editSubtypes,
    editCardType,
    editAuraStr,
    editLifeStr,
    editFlareStr,
    editRechargeStr,
    editChargeStr,
    editIsExtra,
    editEffectText,
    editCounterText,
  ])

  // Tag taxonomy helpers
  const parentCodesWithChildren = useMemo(() => {
    const set = new Set<string>()
    for (const t of tagDefs) {
      if (t.parentCode) set.add(t.parentCode)
    }
    return set
  }, [tagDefs])

  const tagByCode = useMemo(() => {
    const map = new Map<string, TagDef>()
    for (const t of tagDefs) map.set(t.code, t)
    return map
  }, [tagDefs])

  const selectableTags = useMemo(() => {
    return tagDefs.filter(
      (t) => !parentCodesWithChildren.has(t.code) || t.code === 'unblockable',
    )
  }, [tagDefs, parentCodesWithChildren])

  const parentCandidates = useMemo(() => {
    return tagDefs.filter((t) => {
      if (t.category !== newTagCategory) return false
      if (!t.parentCode) return true
      const parent = tagByCode.get(t.parentCode)
      return !parent?.parentCode
    })
  }, [tagDefs, newTagCategory, tagByCode])

  const availableCategories = useMemo(() => {
    const set = new Set<TagCategory>()
    for (const t of selectableTags) set.add(t.category)
    return Array.from(set)
  }, [selectableTags])

  const currentAllRows = useMemo(() => {
    if (!currentItem) return []
    return rowsByKey.get(currentItem.key) ?? []
  }, [currentItem, rowsByKey])

  const currentAssignedRows = useMemo(() => {
    return currentAllRows.filter((r) => (r.mode ?? '') === activeMode)
  }, [currentAllRows, activeMode])

  const currentAssignedCodes = useMemo(() => {
    return new Set(currentAssignedRows.map((r) => r.tag_code))
  }, [currentAssignedRows])

  const suggestedCodes = useMemo(() => {
    if (!effectiveCurrentItem) return []
    return suggestTagCodes(effectiveCurrentItem, selectableTags)
  }, [effectiveCurrentItem, selectableTags])

  const filteredGroupedTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase()
    const matching = selectableTags.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false
      if (!q) return true
      return (
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        (t.description ?? '').toLowerCase().includes(q)
      )
    })

    const groups = new Map<string, { groupLabel: string; tags: TagDef[] }>()
    for (const t of matching) {
      const parent = t.parentCode ? tagByCode.get(t.parentCode) : null
      const grandParent = parent?.parentCode ? tagByCode.get(parent.parentCode) : null
      const groupKey = `${t.category}::${t.parentCode ?? '_root'}`
      const groupLabel = grandParent && parent
        ? `${CATEGORY_LABELS[t.category] ?? t.category} / ${grandParent.name} / ${parent.name}`
        : parent
          ? `${CATEGORY_LABELS[t.category] ?? t.category} / ${parent.name}`
          : CATEGORY_LABELS[t.category] ?? t.category
      const existing = groups.get(groupKey)
      if (existing) existing.tags.push(t)
      else groups.set(groupKey, { groupLabel, tags: [t] })
    }
    return Array.from(groups.values())
  }, [selectableTags, categoryFilter, tagSearch, tagByCode])

  const toggleTag = useCallback(
    (tagCode: string) => {
      if (!currentItem) return
      const { cardSlug, seasonCode, poolSeries } = currentItem.version
      updateRowsAndSave((prev) => {
        const exists = prev.some(
          (r) =>
            r.card_slug === cardSlug &&
            r.season_code === seasonCode &&
            r.pool_series === poolSeries &&
            r.tag_code === tagCode &&
            (r.mode ?? '') === activeMode,
        )
        if (exists) {
          return prev.filter(
            (r) =>
              !(
                r.card_slug === cardSlug &&
                r.season_code === seasonCode &&
                r.pool_series === poolSeries &&
                r.tag_code === tagCode &&
                (r.mode ?? '') === activeMode
              ),
          )
        }
        return [
          ...prev,
          {
            card_slug: cardSlug,
            season_code: seasonCode,
            pool_series: poolSeries,
            tag_code: tagCode,
            params_json: '{}',
            timing: '',
            mode: activeMode,
          },
        ]
      })
    },
    [currentItem, activeMode, updateRowsAndSave],
  )

  const addAllSuggested = useCallback(() => {
    if (!currentItem) return
    const missing = suggestedCodes.filter((c) => !currentAssignedCodes.has(c))
    if (missing.length === 0) return
    const { cardSlug, seasonCode, poolSeries } = currentItem.version
    updateRowsAndSave((prev) => [
      ...prev,
      ...missing.map((code) => ({
        card_slug: cardSlug,
        season_code: seasonCode,
        pool_series: poolSeries,
        tag_code: code,
        params_json: '{}',
        timing: '',
        mode: activeMode,
      })),
    ])
  }, [currentItem, activeMode, suggestedCodes, currentAssignedCodes, updateRowsAndSave])

  const addFullNegateSet = useCallback(() => {
    if (!currentItem) return
    const fullNegateCodes = [
      'negate_attack',
      'def_target_all',
      'def_target_full',
      'def_target_non_full',
      'def_target_normal',
      'def_target_trump',
      'def_target_object',
    ]
    const valid = new Set(tagDefs.map((t) => t.code))
    const missing = fullNegateCodes.filter((c) => valid.has(c) && !currentAssignedCodes.has(c))
    if (missing.length === 0) return
    const { cardSlug, seasonCode, poolSeries } = currentItem.version
    updateRowsAndSave((prev) => [
      ...prev,
      ...missing.map((code) => ({
        card_slug: cardSlug,
        season_code: seasonCode,
        pool_series: poolSeries,
        tag_code: code,
        params_json: '{}',
        timing: '',
        mode: activeMode,
      })),
    ])
  }, [currentItem, activeMode, tagDefs, currentAssignedCodes, updateRowsAndSave])

  const updateTagMeta = useCallback(
    (tagCode: string, patch: { timing?: string; params_json?: string }, debounceMs = 0) => {
      if (!currentItem) return
      const { cardSlug, seasonCode, poolSeries } = currentItem.version
      updateRowsAndSave(
        (prev) =>
          prev.map((r) =>
            r.card_slug === cardSlug &&
            r.season_code === seasonCode &&
            r.pool_series === poolSeries &&
            r.tag_code === tagCode &&
            (r.mode ?? '') === activeMode
              ? { ...r, ...patch }
              : r,
          ),
        debounceMs,
      )
    },
    [currentItem, activeMode, updateRowsAndSave],
  )

  const goNextUntagged = useCallback(() => {
    if (filteredItems.length === 0) return
    for (let offset = 1; offset <= filteredItems.length; offset++) {
      const idx = (safeIndex + offset) % filteredItems.length
      if ((rowsByKey.get(filteredItems[idx].key) ?? []).length === 0) {
        setCurrentIndex(idx)
        return
      }
    }
  }, [filteredItems, safeIndex, rowsByKey])

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isEditing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')

      if (isEditing) return

      if (e.key === 'ArrowRight' || e.key === 'j') {
        e.preventDefault()
        setCurrentIndex((i) => Math.min(filteredItems.length - 1, i + 1))
      } else if (e.key === 'ArrowLeft' || e.key === 'k') {
        e.preventDefault()
        setCurrentIndex((i) => Math.max(0, i - 1))
      } else if (e.key === 'n') {
        e.preventDefault()
        goNextUntagged()
      } else if (e.key === '/') {
        e.preventDefault()
        tagSearchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [filteredItems.length, goNextUntagged])

  const handleRebuildSeed = async () => {
    setRebuildingSeed(true)
    setSeedMessage(null)
    try {
      const res = await fetch('/__dev/tagger/rebuild-seed', { method: 'POST' })
      const data = (await res.json()) as { ok?: boolean; stdout?: string; error?: string }
      if (!res.ok || !data.ok) {
        setSeedMessage(`失敗: ${data.error ?? 'unknown error'}`)
      } else {
        setSeedMessage('seedCatalog.json を再生成しました')
      }
    } catch (err) {
      setSeedMessage(`失敗: ${String(err)}`)
    } finally {
      setRebuildingSeed(false)
    }
  }

  const taggedCardCount = useMemo(() => {
    let count = 0
    for (const item of allItems) {
      if ((rowsByKey.get(item.key) ?? []).length > 0) count++
    }
    return count
  }, [allItems, rowsByKey])

  if (loading) {
    return (
      <div style={{ padding: 24, maxWidth: 1400, margin: '0 auto' }}>
        <p>CSVデータを読み込み中...</p>
      </div>
    )
  }

  return (
    <div style={{ padding: '14px 20px', maxWidth: 1480, margin: '0 auto' }}>
      {/* Top Header & Progress */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '10px 14px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          marginBottom: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 16 }}>カードタグ付けツール (Dev)</strong>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            進捗: <strong>{taggedCardCount}</strong> / {allItems.length} 枚 (
            {allItems.length > 0 ? Math.round((taggedCardCount / allItems.length) * 100) : 0}%)
          </span>
          <span
            style={{
              fontSize: 12,
              padding: '2px 8px',
              borderRadius: 4,
              background:
                saveStatus === 'saved'
                  ? 'var(--ok-bg)'
                  : saveStatus === 'saving'
                    ? 'var(--warn-bg)'
                    : 'var(--err-bg)',
              color:
                saveStatus === 'saved'
                  ? 'var(--ok-text)'
                  : saveStatus === 'saving'
                    ? 'var(--warn-text)'
                    : 'var(--err-text)',
            }}
          >
            {saveStatus === 'saved'
              ? 'CSV保存済み (UTF-8 BOM)'
              : saveStatus === 'saving'
                ? '保存中...'
                : `エラー: ${saveError}`}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {seedMessage && (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{seedMessage}</span>
          )}
          <button
            type="button"
            onClick={handleRebuildSeed}
            disabled={rebuildingSeed}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: '1px solid var(--border-strong)',
              background: 'var(--surface-alt)',
              color: 'var(--text)',
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            {rebuildingSeed ? '再生成中...' : 'seedCatalog.json 再生成'}
          </button>
        </div>
      </div>

      {/* Filters & Navigation Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 10,
          padding: '10px 14px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          marginBottom: 14,
        }}
      >
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'untagged' | 'tagged')
            setCurrentIndex(0)
          }}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid var(--border)',
            background: 'var(--surface-alt)',
            color: 'var(--text)',
          }}
        >
          <option value="all">すべて ({allItems.length})</option>
          <option value="untagged">未タグのみ ({allItems.length - taggedCardCount})</option>
          <option value="tagged">タグ済みのみ ({taggedCardCount})</option>
        </select>

        <select
          value={variantFilter}
          onChange={(e) => {
            setVariantFilter(e.target.value)
            setCurrentIndex(0)
          }}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid var(--border)',
            background: 'var(--surface-alt)',
            color: 'var(--text)',
            maxWidth: 240,
          }}
        >
          <option value="all">全メガミ</option>
          {catalog.variants.map((v) => {
            const m = catalog.megami.find((mg) => mg.slug === v.megamiSlug)
            return (
              <option key={v.slug} value={v.slug}>
                {m?.name ?? v.megamiSlug} {v.title ? `(${v.title})` : `(${v.variantType})`}
              </option>
            )
          })}
        </select>

        <input
          type="text"
          value={cardSearch}
          onChange={(e) => {
            setCardSearch(e.target.value)
            setCurrentIndex(0)
          }}
          placeholder="カード名・効果文で絞り込み..."
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid var(--border)',
            background: 'var(--surface-alt)',
            color: 'var(--text)',
            minWidth: 220,
            flex: 1,
          }}
        />

        <button
          type="button"
          onClick={() => setTagFilterOpen((v) => !v)}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: filterTags.length > 0 ? '1px solid var(--primary)' : '1px solid var(--border)',
            background: filterTags.length > 0 ? 'var(--primary-soft)' : 'var(--surface-alt)',
            color: 'var(--text)',
            cursor: 'pointer',
            fontWeight: filterTags.length > 0 ? 600 : 400,
          }}
        >
          タグ絞り込み{filterTags.length > 0 ? ` (${filterTags.length})` : ''}{' '}
          {tagFilterOpen ? '▲' : '▼'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
          <button
            type="button"
            disabled={safeIndex <= 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'var(--surface-alt)',
              color: 'var(--text)',
              cursor: safeIndex <= 0 ? 'not-allowed' : 'pointer',
            }}
          >
            ← 前へ (k)
          </button>
          <span style={{ fontSize: 13, minWidth: 72, textAlign: 'center' }}>
            {filteredItems.length > 0 ? `${safeIndex + 1} / ${filteredItems.length}` : '0 / 0'}
          </span>
          <button
            type="button"
            disabled={safeIndex >= filteredItems.length - 1}
            onClick={() => setCurrentIndex((i) => Math.min(filteredItems.length - 1, i + 1))}
            style={{
              padding: '6px 14px',
              borderRadius: 6,
              border: 'none',
              background: 'var(--primary)',
              color: '#fff',
              cursor: safeIndex >= filteredItems.length - 1 ? 'not-allowed' : 'pointer',
              fontWeight: 600,
            }}
          >
            次へ → (j)
          </button>
          <button
            type="button"
            onClick={goNextUntagged}
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'var(--surface-alt)',
              color: 'var(--text)',
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            次の未タグ (n)
          </button>
        </div>
      </div>

      {/* Selected filter tags & collapsible tag filter panel */}
      {(filterTags.length > 0 || tagFilterOpen) && (
        <div
          style={{
            padding: '10px 14px',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            marginBottom: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {filterTags.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
                絞り込み中（AND）:
              </span>
              {filterTags.map((tc) => {
                const td = tagByCode.get(tc)
                return (
                  <button
                    key={tc}
                    type="button"
                    onClick={() => toggleFilterTag(tc)}
                    style={{
                      padding: '2px 8px',
                      borderRadius: 4,
                      border: '1px solid var(--primary)',
                      background: 'var(--primary-soft)',
                      color: 'var(--text)',
                      fontSize: 12,
                      cursor: 'pointer',
                    }}
                    title="クリックで解除"
                  >
                    {td?.name ?? tc} ×
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => {
                  setFilterTags([])
                  setCurrentIndex(0)
                }}
                style={{
                  padding: '2px 8px',
                  borderRadius: 4,
                  border: '1px solid var(--border)',
                  background: 'var(--surface-alt)',
                  color: 'var(--text-muted)',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                すべて解除
              </button>
            </div>
          )}

          {tagFilterOpen && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="text"
                  value={tagFilterSearch}
                  onChange={(e) => setTagFilterSearch(e.target.value)}
                  placeholder="絞り込むタグ名・コードで検索..."
                  style={{
                    padding: '5px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-alt)',
                    color: 'var(--text)',
                    fontSize: 12,
                    minWidth: 220,
                  }}
                />
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  複数選択時はすべてを含むカードを表示します
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  maxHeight: 240,
                  overflowY: 'auto',
                }}
              >
                {(Object.keys(CATEGORY_LABELS) as TagCategory[]).map((cat) => {
                  const qTag = tagFilterSearch.trim().toLowerCase()
                  const tagsInCat = selectableTags.filter((t) => {
                    if (t.category !== cat) return false
                    if (!qTag) return true
                    return (
                      t.name.toLowerCase().includes(qTag) ||
                      t.code.toLowerCase().includes(qTag)
                    )
                  })
                  if (tagsInCat.length === 0) return null
                  return (
                    <div key={cat}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: 'var(--text-muted)',
                          marginBottom: 4,
                        }}
                      >
                        {CATEGORY_LABELS[cat]}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {tagsInCat.map((t) => (
                          <label key={t.code} className="tag-check-pill">
                            <input
                              type="checkbox"
                              checked={filterTags.includes(t.code)}
                              onChange={() => toggleFilterTag(t.code)}
                            />
                            <span>{t.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Main 2-Pane Workspace */}
      {!currentItem ? (
        <div
          style={{
            padding: 32,
            textAlign: 'center',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 8,
          }}
        >
          該当するカードがありません。フィルタ条件を変更してください。
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(360px, 440px) 1fr',
            gap: 16,
            alignItems: 'start',
          }}
        >
          {/* Left Pane: Card Info + Assigned Tags */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                padding: 16,
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 8,
              }}
            >
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                {currentItem.version.imagePath && (
                  <img
                    src={currentItem.version.imagePath}
                    alt={currentItem.version.name ?? currentItem.version.cardSlug}
                    style={{
                      width: 240,
                      height: 'auto',
                      borderRadius: 6,
                      border: '1px solid var(--border)',
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
                    {currentItem.variant?.slug ?? '-'} / {currentItem.version.slot ?? currentItem.card?.slot ?? '-'} /{' '}
                    {currentItem.version.seasonCode} ({currentItem.version.poolSeries})
                  </div>
                  <h2 style={{ margin: '0 0 2px', fontSize: 20 }}>
                    {currentItem.version.name ?? currentItem.card?.name ?? currentItem.version.cardSlug}
                  </h2>
                  {(currentItem.version.reading ?? currentItem.card?.reading) && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                      {currentItem.version.reading ?? currentItem.card?.reading}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                    slug: <code>{currentItem.version.cardSlug}</code>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 12 }}>
                    <span
                      style={{
                        padding: '2px 7px',
                        borderRadius: 4,
                        background: 'var(--surface-alt)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {currentItem.card?.kind ?? '-'} / {currentItem.version.cardType}
                    </span>
                    {currentItem.version.subtypes.map((st) => (
                      <span
                        key={st}
                        style={{
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: 'var(--info-bg)',
                          color: 'var(--info-text)',
                        }}
                      >
                        {st}
                      </span>
                    ))}
                    {(effectiveCurrentItem?.version.ranges.length ?? 0) > 0 && (
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: 'var(--surface-alt)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        間合: {effectiveCurrentItem!.version.ranges.join(',')}
                      </span>
                    )}
                    {(effectiveCurrentItem?.version.auraDamage !== null ||
                      effectiveCurrentItem?.version.lifeDamage !== null) && (
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: 'var(--surface-alt)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        {effectiveCurrentItem?.version.auraDamage ?? '-'} / {effectiveCurrentItem?.version.lifeDamage ?? '-'}
                      </span>
                    )}
                    {currentItem.version.flareCost !== null && (
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: 'var(--warn-bg)',
                          color: 'var(--warn-text)',
                        }}
                      >
                        消費: {currentItem.version.flareCost}
                      </span>
                    )}
                    {currentItem.version.chargeCost !== null && (
                      <span
                        style={{
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: 'var(--surface-alt)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        納: {currentItem.version.chargeCost}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {(currentItem.version.modes?.length ?? 0) > 0 && (
                <div
                  style={{
                    marginTop: 12,
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 6,
                    alignItems: 'center',
                  }}
                >
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>タグ対象状態：</span>
                  {[
                    ...((currentItem.version.modes ?? []).some((m) => m.mode === 'normal')
                      ? []
                      : [{ code: '', label: '共通' }]),
                    ...(currentItem.version.modes ?? []).map((m) => ({
                      code: m.mode,
                      label: `${m.modeLabel}状態`,
                    })),
                  ].map((opt) => {
                    const cnt = currentAllRows.filter((r) => (r.mode ?? '') === opt.code).length
                    const isSelected = activeMode === opt.code
                    return (
                      <button
                        key={opt.code || '_common'}
                        type="button"
                        onClick={() => setActiveMode(opt.code)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 6,
                          border: isSelected ? '1px solid var(--primary)' : '1px solid var(--border)',
                          background: isSelected ? 'var(--primary)' : 'var(--surface-alt)',
                          color: isSelected ? '#fff' : 'var(--text)',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label} ({cnt})
                      </button>
                    )
                  })}
                </div>
              )}

              <div
                style={{
                  marginTop: 14,
                  padding: 12,
                  background: 'var(--surface-alt)',
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  whiteSpace: 'pre-wrap',
                  fontSize: 14,
                  lineHeight: 1.6,
                }}
              >
                {effectiveCurrentItem?.version.effectText || '（効果テキストなし）'}
              </div>
            </div>

            {/* Card Status Editor (cards.csv / card_version_modes.csv) */}
            <div
              style={{
                padding: 14,
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 8,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  onClick={() => setCardEditOpen((o) => !o)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    fontSize: 14,
                    fontWeight: 700,
                    color: 'var(--text)',
                  }}
                >
                  {cardEditOpen ? '▼' : '▶'} カード情報登録（
                  {activeMode ? `${activeMode}状態 / card_version_modes.csv` : 'cards.csv'}）
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {cardSaveStatus === 'saved' && (
                    <span style={{ fontSize: 12, color: 'var(--ok-text, #16a34a)' }}>保存済み</span>
                  )}
                  {cardSaveStatus === 'error' && (
                    <span style={{ fontSize: 12, color: 'var(--err-text, #dc2626)' }}>
                      エラー: {cardSaveError}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={saveCardFields}
                    disabled={cardSaveStatus === 'saving'}
                    style={{
                      padding: '4px 12px',
                      borderRadius: 4,
                      border: 'none',
                      background: 'var(--primary)',
                      color: '#fff',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {cardSaveStatus === 'saving' ? '保存中...' : 'カード情報をCSV保存'}
                  </button>
                </div>
              </div>

              {cardEditOpen && (
                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                      gap: 8,
                    }}
                  >
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                      カードタイプ
                      <select
                        value={editCardType}
                        onChange={(e) => setEditCardType(e.target.value as CardType)}
                        style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)' }}
                      >
                        <option value="attack">攻撃 (attack)</option>
                        <option value="action">行動 (action)</option>
                        <option value="grant">付与 (grant)</option>
                        <option value="variable">不定 (variable)</option>
                        <option value="other">その他 (other)</option>
                      </select>
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                      オーラダメージ
                      <input
                        type="text"
                        value={editAuraStr}
                        onChange={(e) => setEditAuraStr(e.target.value)}
                        placeholder="例: 3 (空= -)"
                        style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)' }}
                      />
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                      ライフダメージ
                      <input
                        type="text"
                        value={editLifeStr}
                        onChange={(e) => setEditLifeStr(e.target.value)}
                        placeholder="例: 1 (空= -)"
                        style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)' }}
                      />
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                      納 (charge_cost)
                      <input
                        type="text"
                        value={editChargeStr}
                        onChange={(e) => setEditChargeStr(e.target.value)}
                        placeholder="例: 2"
                        style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)' }}
                      />
                    </label>

                    {!activeMode && (
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                        消費フレア
                        <input
                          type="text"
                          value={editFlareStr}
                          onChange={(e) => setEditFlareStr(e.target.value)}
                          placeholder="例: 3"
                          style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)' }}
                        />
                      </label>
                    )}
                  </div>

                  <div>
                    <div style={{ fontSize: 12, marginBottom: 4 }}>適正距離（クリックまたはカンマ/ハイフン入力）</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                      {Array.from({ length: 11 }, (_, n) => {
                        const active = parsedEditRanges.includes(n)
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => toggleEditRangeNum(n)}
                            style={{
                              width: 28,
                              height: 26,
                              borderRadius: 4,
                              border: active ? '1px solid var(--primary)' : '1px solid var(--border)',
                              background: active ? 'var(--primary)' : 'var(--surface-alt)',
                              color: active ? '#fff' : 'var(--text)',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            {n}
                          </button>
                        )
                      })}
                      <input
                        type="text"
                        value={editRangesStr}
                        onChange={(e) => setEditRangesStr(e.target.value)}
                        placeholder="例: 3,4 や 0-2"
                        style={{
                          flex: 1,
                          minWidth: 120,
                          padding: '4px 8px',
                          borderRadius: 4,
                          border: '1px solid var(--border)',
                          fontSize: 12,
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', fontSize: 12 }}>
                    <span>サブタイプ：</span>
                    {[
                      { code: 'full_power', label: '全力' },
                      { code: 'reaction', label: '対応' },
                      { code: 'setup', label: '設置' },
                      { code: 'unblockable', label: '対応不可' },
                      { code: 'terminal', label: '終端' },
                      { code: 'variable', label: '不定' },
                    ].map((st) => (
                      <label key={st.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <input
                          type="checkbox"
                          checked={editSubtypes.includes(st.code)}
                          onChange={() => toggleEditSubtype(st.code)}
                        />
                        {st.label}
                      </label>
                    ))}
                    {!activeMode && (
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          marginLeft: 'auto',
                          fontWeight: 600,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={editIsExtra}
                          onChange={(e) => setEditIsExtra(e.target.checked)}
                        />
                        追加札 (is_extra)
                      </label>
                    )}
                  </div>

                  {!activeMode && currentItem.card?.kind === 'trump' && (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                      再起条件 (recharge_condition)
                      <input
                        type="text"
                        value={editRechargeStr}
                        onChange={(e) => setEditRechargeStr(e.target.value)}
                        style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border)' }}
                      />
                    </label>
                  )}

                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    効果テキスト
                    <textarea
                      rows={3}
                      value={editEffectText}
                      onChange={(e) => setEditEffectText(e.target.value)}
                      style={{
                        padding: '6px 8px',
                        borderRadius: 4,
                        border: '1px solid var(--border)',
                        fontSize: 13,
                        lineHeight: 1.5,
                        resize: 'vertical',
                      }}
                    />
                  </label>

                  {(() => {
                    const perf = parseCounterPerf(editCounterText)
                    const hasShift =
                      currentAssignedCodes.has('shift_range') ||
                      Boolean(perf.values['前ステップ数'].count || perf.values['前ステップ数'].cond) ||
                      Boolean(perf.values['後ステップ数'].count || perf.values['後ステップ数'].cond)
                    const hasReduction =
                      currentAssignedCodes.has('reduction') ||
                      Boolean(perf.values['オーラ軽減数'].count || perf.values['オーラ軽減数'].cond) ||
                      Boolean(perf.values['ライフ軽減数'].count || perf.values['ライフ軽減数'].cond)
                    const hasRecovery =
                      currentAssignedCodes.has('recovery') ||
                      Boolean(perf.values['オーラ回復数'].count || perf.values['オーラ回復数'].cond) ||
                      Boolean(perf.values['ライフ回復数'].count || perf.values['ライフ回復数'].cond)
                    const hasNegate =
                      currentAssignedCodes.has('negate_attack') || Boolean(perf.negateCond)
                    const isReaction =
                      editSubtypes.includes('reaction') ||
                      Boolean(effectiveCurrentItem?.version.subtypes.includes('reaction'))
                    const hasPhaseEnd =
                      (isReaction && currentAssignedCodes.has('phase_end')) ||
                      Boolean(perf.phaseEndCond)

                    const visibleNumericKeys = COUNTER_NUMERIC_KEYS.filter((key) => {
                      if (key === '前ステップ数' || key === '後ステップ数') return hasShift
                      if (key === 'オーラ軽減数' || key === 'ライフ軽減数') return hasReduction
                      if (key === 'オーラ回復数' || key === 'ライフ回復数') return hasRecovery
                      return false
                    })

                    if (
                      visibleNumericKeys.length === 0 &&
                      !hasNegate &&
                      !hasPhaseEnd &&
                      !editCounterText
                    ) {
                      return null
                    }

                    const updatePerf = (updater: (prev: CounterPerfState) => CounterPerfState) => {
                      setEditCounterText(serializeCounterPerf(updater(parseCounterPerf(editCounterText))))
                    }

                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
                        <div style={{ fontWeight: 600 }}>対応性能 (counter_text)</div>
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 5,
                            padding: '8px 10px',
                            borderRadius: 6,
                            border: '1px solid var(--border)',
                            background: 'var(--surface-alt)',
                          }}
                        >
                          {visibleNumericKeys.map((key) => (
                            <div
                              key={key}
                              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                            >
                              <span style={{ width: 96, flexShrink: 0, fontWeight: 600 }}>{key}</span>
                              <input
                                type="text"
                                value={perf.values[key].count}
                                onChange={(e) => {
                                  const val = e.target.value
                                  updatePerf((prev) => ({
                                    ...prev,
                                    values: {
                                      ...prev.values,
                                      [key]: { ...prev.values[key], count: val },
                                    },
                                  }))
                                }}
                                placeholder="数値"
                                style={{
                                  width: 64,
                                  padding: '4px 6px',
                                  borderRadius: 4,
                                  border: '1px solid var(--border)',
                                  fontSize: 12,
                                }}
                              />
                              <span>：</span>
                              <input
                                type="text"
                                value={perf.values[key].cond}
                                onChange={(e) => {
                                  const val = e.target.value
                                  updatePerf((prev) => ({
                                    ...prev,
                                    values: {
                                      ...prev.values,
                                      [key]: { ...prev.values[key], cond: val },
                                    },
                                  }))
                                }}
                                placeholder="条件（任意）"
                                style={{
                                  flex: 1,
                                  minWidth: 120,
                                  padding: '4px 6px',
                                  borderRadius: 4,
                                  border: '1px solid var(--border)',
                                  fontSize: 12,
                                }}
                              />
                            </div>
                          ))}
                          {hasNegate && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ width: 96, flexShrink: 0, fontWeight: 600 }}>打ち消し</span>
                              <span>：</span>
                              <input
                                type="text"
                                value={perf.negateCond}
                                onChange={(e) => {
                                  const val = e.target.value
                                  updatePerf((prev) => ({
                                    ...prev,
                                    negateCond: val,
                                  }))
                                }}
                                placeholder="条件（例: なし / 決死 など）"
                                style={{
                                  flex: 1,
                                  minWidth: 120,
                                  padding: '4px 6px',
                                  borderRadius: 4,
                                  border: '1px solid var(--border)',
                                  fontSize: 12,
                                }}
                              />
                            </div>
                          )}
                          {hasPhaseEnd && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ width: 96, flexShrink: 0, fontWeight: 600 }}>
                                フェイズ終了
                              </span>
                              <span>：</span>
                              <input
                                type="text"
                                value={perf.phaseEndCond}
                                onChange={(e) => {
                                  const val = e.target.value
                                  updatePerf((prev) => ({
                                    ...prev,
                                    phaseEndCond: val,
                                  }))
                                }}
                                placeholder="条件（例: なし / オーラ0 など）"
                                style={{
                                  flex: 1,
                                  minWidth: 120,
                                  padding: '4px 6px',
                                  borderRadius: 4,
                                  border: '1px solid var(--border)',
                                  fontSize: 12,
                                }}
                              />
                            </div>
                          )}
                          {editCounterText && (
                            <pre
                              style={{
                                margin: '4px 0 0',
                                padding: '4px 6px',
                                borderRadius: 4,
                                background: 'var(--surface)',
                                border: '1px solid var(--border)',
                                fontSize: 11,
                                color: 'var(--text-muted)',
                                whiteSpace: 'pre-wrap',
                              }}
                            >
                              {editCounterText}
                            </pre>
                          )}
                        </div>
                      </div>
                    )
                  })()}
                </div>
              )}
            </div>

            {/* Assigned Tags Editor */}
            <div
              style={{
                padding: 14,
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 8,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 10,
                }}
              >
                <strong>付与済みタグ ({currentAssignedRows.length})</strong>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  ショートカット: `←/→` 移動, `n` 未タグ, `/` タグ検索
                </span>
              </div>

              {currentAssignedRows.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  まだタグが付いていません。右側からクリックして追加してください。
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {currentAssignedRows.map((row) => {
                    const def = tagByCode.get(row.tag_code)
                    let validJson = true
                    try {
                      JSON.parse(row.params_json || '{}')
                    } catch {
                      validJson = false
                    }
                    return (
                      <div
                        key={row.tag_code}
                        style={{
                          padding: 8,
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                          background: 'var(--surface-alt)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <strong style={{ fontSize: 13 }}>{def?.name ?? row.tag_code}</strong>
                          <code style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {row.tag_code}
                          </code>
                          <button
                            type="button"
                            onClick={() => toggleTag(row.tag_code)}
                            style={{
                              marginLeft: 'auto',
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--err-text)',
                              cursor: 'pointer',
                              fontWeight: 700,
                              fontSize: 14,
                            }}
                            title="削除"
                          >
                            ×
                          </button>
                        </div>

                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <select
                            value={row.timing}
                            onChange={(e) =>
                              updateTagMeta(row.tag_code, { timing: e.target.value })
                            }
                            style={{
                              padding: '3px 6px',
                              fontSize: 12,
                              borderRadius: 4,
                              border: '1px solid var(--border)',
                              background: 'var(--surface)',
                              color: 'var(--text)',
                            }}
                          >
                            {TIMING_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            value={row.params_json}
                            onChange={(e) =>
                              updateTagMeta(row.tag_code, { params_json: e.target.value }, 400)
                            }
                            placeholder="{}"
                            style={{
                              flex: 1,
                              padding: '3px 8px',
                              fontSize: 12,
                              fontFamily: 'monospace',
                              borderRadius: 4,
                              border: `1px solid ${validJson ? 'var(--border)' : 'var(--err-text)'}`,
                              background: 'var(--surface)',
                              color: 'var(--text)',
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Suggestions + Search + Categorized Tag Picker */}
          <div
            style={{
              padding: 16,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            {/* Suggested Tags */}
            {suggestedCodes.length > 0 && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 6,
                  background: 'var(--primary-soft)',
                  border: '1px solid var(--border)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                  }}
                >
                  <strong style={{ fontSize: 13 }}>テキスト・属性からのおすすめ候補</strong>
                  <button
                    type="button"
                    onClick={addAllSuggested}
                    style={{
                      padding: '4px 10px',
                      fontSize: 12,
                      borderRadius: 4,
                      border: '1px solid var(--primary)',
                      background: 'var(--primary)',
                      color: '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    未追加の候補をすべて追加
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {suggestedCodes.map((code) => {
                    const def = tagByCode.get(code)
                    const active = currentAssignedCodes.has(code)
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => toggleTag(code)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: 999,
                          fontSize: 12,
                          cursor: 'pointer',
                          border: active ? '1px solid var(--primary)' : '1px solid var(--border-strong)',
                          background: active ? 'var(--primary)' : 'var(--surface)',
                          color: active ? '#fff' : 'var(--text)',
                          fontWeight: active ? 600 : 400,
                        }}
                      >
                        {active ? '✓ ' : '+ '}
                        {def?.name ?? code}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Tag Search & Category Filter */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                ref={tagSearchInputRef}
                type="text"
                value={tagSearch}
                onChange={(e) => setTagSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setTagSearch('')
                    e.currentTarget.blur()
                  } else if (e.key === 'Enter') {
                    const first = filteredGroupedTags[0]?.tags[0]
                    if (first) {
                      e.preventDefault()
                      toggleTag(first.code)
                    }
                  }
                }}
                placeholder="タグ名 / code で検索... ( / でフォーカス, Enter で先頭をトグル)"
                style={{
                  flex: 1,
                  minWidth: 240,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--surface-alt)',
                  color: 'var(--text)',
                  fontSize: 13,
                }}
              />
              {tagSearch && (
                <button
                  type="button"
                  onClick={() => setTagSearch('')}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-alt)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                  }}
                >
                  クリア
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowNewTagForm((v) => !v)
                  setNewTagError(null)
                }}
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--primary)',
                  background: showNewTagForm ? 'var(--primary)' : 'var(--surface-alt)',
                  color: showNewTagForm ? '#fff' : 'var(--primary)',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {showNewTagForm ? '閉じる' : '＋ 新規タグ'}
              </button>
              {(currentItem.version.subtypes.includes('reaction') ||
                (currentItem.version.effectText || '').includes('打ち消')) && (
                <button
                  type="button"
                  onClick={addFullNegateSet}
                  title="打ち消し（negate_attack）と「全て」＋5種類の対応対象タグを一括追加します"
                  style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--border-strong)',
                    background: 'var(--surface-alt)',
                    color: 'var(--text)',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  ＋ 完全打ち消し一括
                </button>
              )}
            </div>

            {/* Inline New Tag Form */}
            {showNewTagForm && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 6,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--surface-alt)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700 }}>
                  tags.csv に新しいタグを追加（UTF-8 BOM付きで自動追記）
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <select
                    value={newTagCategory}
                    onChange={(e) => {
                      setNewTagCategory(e.target.value as TagCategory)
                      setNewTagParent('')
                    }}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 4,
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      fontSize: 12,
                    }}
                  >
                    {(Object.keys(CATEGORY_LABELS) as TagCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>

                  <select
                    value={newTagParent}
                    onChange={(e) => setNewTagParent(e.target.value)}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 4,
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      fontSize: 12,
                    }}
                  >
                    <option value="">（親グループなし）</option>
                    {parentCandidates.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} ({p.code})
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="表示名（例: 連撃）"
                    style={{
                      padding: '6px 8px',
                      borderRadius: 4,
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      fontSize: 12,
                    }}
                  />

                  <input
                    type="text"
                    value={newTagCode}
                    onChange={(e) => setNewTagCode(e.target.value)}
                    placeholder="code（例: rengeki / 半角英小文字_数字）"
                    style={{
                      padding: '6px 8px',
                      borderRadius: 4,
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--text)',
                      fontSize: 12,
                      fontFamily: 'monospace',
                    }}
                  />
                </div>

                <input
                  type="text"
                  value={newTagDesc}
                  onChange={(e) => setNewTagDesc(e.target.value)}
                  placeholder="説明（任意）"
                  style={{
                    padding: '6px 8px',
                    borderRadius: 4,
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text)',
                    fontSize: 12,
                  }}
                />

                {newTagError && (
                  <div style={{ fontSize: 12, color: 'var(--err-text)' }}>{newTagError}</div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={attachNewTagToCard}
                      onChange={(e) => setAttachNewTagToCard(e.target.checked)}
                    />
                    追加したらこのカードにもすぐ付ける
                  </label>
                  <button
                    type="button"
                    disabled={addingTag}
                    onClick={async () => {
                      setAddingTag(true)
                      setNewTagError(null)
                      try {
                        const res = await fetch('/__dev/tagger/add-tag', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            category: newTagCategory,
                            parent_code: newTagParent,
                            code: newTagCode,
                            name: newTagName,
                            description: newTagDesc,
                          }),
                        })
                        const rawText = await res.text()
                        if (!rawText) {
                          setNewTagError(
                            `サーバーから空の応答が返りました (HTTP ${res.status})。npm run dev を再起動してください。`,
                          )
                          return
                        }
                        const data = JSON.parse(rawText) as {
                          ok?: boolean
                          error?: string
                          tag?: { code: string }
                          tags?: Array<{
                            category: string
                            code: string
                            parent_code: string
                            name: string
                            description: string
                          }>
                        }
                        if (!res.ok || !data.ok) {
                          setNewTagError(data.error ?? '追加に失敗しました')
                        } else {
                          if (data.tags) {
                            setTagDefs(
                              data.tags.map((t) => ({
                                category: t.category.trim() as TagCategory,
                                code: t.code.trim(),
                                parentCode: t.parent_code.trim() || null,
                                name: t.name.trim(),
                                description: t.description.trim() || null,
                              })),
                            )
                          }
                          if (attachNewTagToCard && data.tag?.code && !currentAssignedCodes.has(data.tag.code)) {
                            toggleTag(data.tag.code)
                          }
                          setNewTagCode('')
                          setNewTagName('')
                          setNewTagDesc('')
                          setShowNewTagForm(false)
                        }
                      } catch (err) {
                        setNewTagError(String(err))
                      } finally {
                        setAddingTag(false)
                      }
                    }}
                    style={{
                      padding: '6px 14px',
                      borderRadius: 4,
                      border: 'none',
                      background: 'var(--primary)',
                      color: '#fff',
                      cursor: addingTag ? 'wait' : 'pointer',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {addingTag ? '追加中...' : 'tags.csv に追加'}
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                style={{
                  padding: '4px 10px',
                  borderRadius: 6,
                  fontSize: 12,
                  cursor: 'pointer',
                  border: '1px solid var(--border)',
                  background: categoryFilter === 'all' ? 'var(--primary)' : 'var(--surface-alt)',
                  color: categoryFilter === 'all' ? '#fff' : 'var(--text)',
                }}
              >
                すべて
              </button>
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    fontSize: 12,
                    cursor: 'pointer',
                    border: '1px solid var(--border)',
                    background: categoryFilter === cat ? 'var(--primary)' : 'var(--surface-alt)',
                    color: categoryFilter === cat ? '#fff' : 'var(--text)',
                  }}
                >
                  {CATEGORY_LABELS[cat] ?? cat}
                </button>
              ))}
            </div>

            {/* Grouped Tag List */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                maxHeight: '62vh',
                overflowY: 'auto',
                paddingRight: 4,
              }}
            >
              {filteredGroupedTags.map((group) => (
                <div key={group.groupLabel}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                      marginBottom: 6,
                      borderBottom: '1px solid var(--border)',
                      paddingBottom: 2,
                    }}
                  >
                    {group.groupLabel}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {group.tags.map((tag) => {
                      const active = currentAssignedCodes.has(tag.code)
                      return (
                        <button
                          key={tag.code}
                          type="button"
                          onClick={() => toggleTag(tag.code)}
                          title={`${tag.code}${tag.description ? ` — ${tag.description}` : ''}`}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 6,
                            fontSize: 12,
                            cursor: 'pointer',
                            border: active
                              ? '1px solid var(--primary)'
                              : '1px solid var(--border)',
                            background: active ? 'var(--primary)' : 'var(--surface-alt)',
                            color: active ? '#fff' : 'var(--text)',
                            fontWeight: active ? 600 : 400,
                          }}
                        >
                          {active ? '✓ ' : ''}
                          {tag.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

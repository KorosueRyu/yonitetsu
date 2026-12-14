import { useEffect, useMemo, useState } from 'react'
import { AttackCounterTable, ReactionNegationTable } from '../components/CounterTables'
import { FormatUnavailableBanner } from '../components/FormatUnavailableBanner'
import { Layout } from '../components/Layout'
import { RangeMapBar } from '../components/RangeMapBar'
import { useApp } from '../context/AppContext'
import {
  cardTypeLabel,
  formatConditionTags,
  formatDamage,
  formatLabel,
  formatRange,
  generateAttackCounters,
  generateReactionNegations,
  getResolvedCards,
  isVariantAvailable,
  resolveCardVersion,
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
  const [filtersOpen, setFiltersOpen] = useState(true)

  useEffect(() => {
    document.title = 'カード図鑑・詳細検索｜ふるよに徹底攻略（よに徹）'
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
    sortBy,
  ])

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
    setSortBy('name')
  }

  const activeChips: { label: string; onClear: () => void }[] = []
  if (query.trim()) activeChips.push({ label: `語句: ${query}`, onClear: () => setQuery('') })
  if (variantSlug) activeChips.push({ label: `メガミ: ${variantSlug}`, onClear: () => setVariantSlug('') })
  if (kind) activeChips.push({ label: kind === 'trump' ? '切札' : '通常札', onClear: () => setKind('') })
  if (cardType) activeChips.push({ label: cardTypeLabel(cardType), onClear: () => setCardType('') })
  if (subtype) activeChips.push({ label: subtypeLabel(subtype), onClear: () => setSubtype('') })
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
                        {m?.name}
                        {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                      </option>
                    )
                  })}
                </select>
              </label>

              <label>
                通常 / 切札
                <select value={kind} onChange={(e) => setKind(e.target.value as CardKind | '')}>
                  <option value="">すべて</option>
                  <option value="normal">通常札</option>
                  <option value="trump">切札</option>
                </select>
              </label>

              <label>
                カード種別
                <select
                  value={cardType}
                  onChange={(e) => setCardType(e.target.value as CardType | '')}
                >
                  <option value="">すべて</option>
                  <option value="attack">攻撃</option>
                  <option value="action">行動</option>
                  <option value="grant">付与</option>
                </select>
              </label>

              <label>
                サブタイプ
                <select value={subtype} onChange={(e) => setSubtype(e.target.value)}>
                  <option value="">すべて</option>
                  <option value="reaction">対応</option>
                  <option value="full_power">全力</option>
                  <option value="setup">設置</option>
                  <option value="unblockable">対応不可</option>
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
                最小オーラダメ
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
                最小ライフダメ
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
              <span className="muted">効果・対応能力・条件タグ（AND検索）：</span>
              <div className="tag-check-grid">
                {catalog.tags.map((t) => (
                  <label key={t.code} className="tag-check-pill" title={t.description ?? ''}>
                    <input
                      type="checkbox"
                      checked={selectedTags.includes(t.code)}
                      onChange={() => toggleTag(t.code)}
                    />
                    {t.name}
                  </label>
                ))}
              </div>
            </div>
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
                <th>枠・種別</th>
                <th>適正間合</th>
                <th>ダメ / 消費</th>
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
                    <AppLink to={`/megami/${item.variant.slug}`}>
                      {item.megami.name}
                      {item.variant.variantType !== 'origin' ? `（${item.variant.title}）` : ''}
                    </AppLink>
                  </td>
                  <td>
                    <span className={`kind-badge ${item.card.kind}`}>
                      {item.card.kind === 'trump' ? '切札' : '通常'}
                    </span>{' '}
                    <small>{cardTypeLabel(item.version.cardType)}</small>
                    {item.version.subtypes.map((s) => (
                      <span key={s} className="mini-tag">
                        {subtypeLabel(s)}
                      </span>
                    ))}
                  </td>
                  <td className="mono">{formatRange(item.version)}</td>
                  <td className="mono">
                    {item.version.cardType === 'attack'
                      ? formatDamage(item.version)
                      : item.version.flareCost !== null
                        ? `フレア${item.version.flareCost}`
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
    setSeasonCode,
    resolvedCards,
    posts,
    getCardAdoptionRate,
  } = useApp()

  const [selfFilter1, setSelfFilter1] = useState('')
  const [selfFilter2, setSelfFilter2] = useState('')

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

  const isReaction =
    resolved.version.subtypes.includes('reaction') ||
    resolved.tags.some((t) =>
      ['negate_attack', 'shift_range', 'reduce_damage'].includes(t.tagCode)
    )

  const filterSlugs = [selfFilter1, selfFilter2].filter(Boolean)
  const attackCounters = generateAttackCounters(catalog, resolved, resolvedCards, {
    filterVariantSlugs: filterSlugs,
  })
  const reactionNegations = generateReactionNegations(resolved, resolvedCards)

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
    (c) => c.variantSlug === variant.slug && c.slug !== card.slug
  )
  const cardRulings = catalog.rulings.filter((r) => r.cardSlug === card.slug)
  const cardUpdates = catalog.cardUpdates.filter((u) => u.cardSlug === card.slug)

  // 他シーズンとの比較
  const allVersionsForCard = catalog.seasons
    .map((s) => ({
      season: s,
      ver: resolveCardVersion(catalog, card, format, s.code),
    }))
    .filter((x): x is { season: typeof x.season; ver: NonNullable<typeof x.ver> } => Boolean(x.ver))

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
            <p className="muted">
              所属：<AppLink to={`/megami/${variant.slug}`}>{megami.name}{variant.variantType !== 'origin' ? `（${variant.title}）` : ''}</AppLink>
              {' ／ '}
              <span className={`kind-badge ${card.kind}`}>
                {card.kind === 'trump' ? '切札' : '通常札'}
              </span>
              {' ／ '}
              {cardTypeLabel(resolved.version.cardType)}
              {resolved.version.subtypes.map((s) => (
                <span key={s} className="mini-tag">
                  {subtypeLabel(s)}
                </span>
              ))}
            </p>
          </div>
          <div className="inline-actions">
            <AppLink to={`/tool/attack-check/?c=${card.slug}`} className="btn btn-sm">
              通り判定ツールで確認
            </AppLink>
          </div>
        </div>

        <div className="subtab-bar">
          <div className="tab-group">
            <span className="tab-label">シーズン：</span>
            {catalog.seasons.map((s) => (
              <button
                key={s.code}
                type="button"
                className={`tab-btn ${seasonCode === s.code ? 'active' : ''}`}
                onClick={() => setSeasonCode(s.code)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap mt-md">
          <table className="kv-table">
            <tbody>
              <tr>
                <th>カード種別</th>
                <td>
                  {cardTypeLabel(resolved.version.cardType)}
                  {resolved.version.subtypes.length > 0 &&
                    `（${resolved.version.subtypes.map(subtypeLabel).join('・')}）`}
                </td>
                <th>スロット</th>
                <td className="mono">{card.slot}</td>
              </tr>
              <tr>
                <th>適正間合</th>
                <td className="mono">{formatRange(resolved.version)}</td>
                <th>オーラ / ライフダメ</th>
                <td className="mono">{formatDamage(resolved.version)}</td>
              </tr>
              <tr>
                <th>消費フレア</th>
                <td className="mono">
                  {resolved.version.flareCost !== null ? resolved.version.flareCost : '-'}
                </td>
                <th>納 / 再起条件</th>
                <td>
                  {resolved.version.chargeCost !== null ? `納${resolved.version.chargeCost}` : '-'}
                  {resolved.version.rechargeCondition ? ` / ${resolved.version.rechargeCondition}` : ''}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <blockquote className="effect-quote mt-md">
          <p>{resolved.version.effectText}</p>
          <footer>
            出典：『桜降る代に決闘を』公式サイト（
            <a
              href={resolved.version.sourceRef ?? 'https://furuyoni.sekiseiro.com/'}
              target="_blank"
              rel="noreferrer"
            >
              {resolved.version.sourceRef ?? 'https://furuyoni.sekiseiro.com/'}
            </a>
            ）からの引用（※開発用暫定データを含む）
          </footer>
        </blockquote>

        {/* 2. 何が起きるか（最上部結論 / 空欄時は準備中＋画像なし） */}
        <div className="conclusion-box mt-md">
          <strong>何が起きるか：</strong>{' '}
          {editorial?.summary ?? '対策・解説は現在準備中です（数値・自動生成対策表のみ先行表示。コモンズ規約に配慮し解説未作成時はカード画像を表示しません）。'}
        </div>
      </section>

      {/* 3. 対策（表が主、文章は補足） */}
      <section className="panel">
        <div className="panel-header">
          <h2>対策（自動生成表 ＋ 補足）</h2>
          <span className="auto-label">タグから自動生成</span>
        </div>

        {resolved.version.cardType === 'attack' && (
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
                    {megamiMap.get(v.megamiSlug)?.name}
                    {v.variantType !== 'origin' ? `（${v.title}）` : ''}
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
                    {megamiMap.get(v.megamiSlug)?.name}
                    {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                  </option>
                ))}
              </select>
            </div>
            <AttackCounterTable result={attackCounters} />

            <div className="mt-md">
              <RangeMapBar
                rangeMin={resolved.version.rangeMin}
                rangeMax={resolved.version.rangeMax}
              />
            </div>
          </div>
        )}

        {isReaction && (
          <div className="mb-md">
            <h3>この対応札の有効条件と無効化手段（逆表）</h3>
            <p className="kv-inline">
              <strong>有効条件：</strong>{' '}
              <span className="cond-pill">{formatConditionTags(resolved.tags)}</span>
              {resolved.version.flareCost !== null && (
                <span className="cond-pill">消費フレア {resolved.version.flareCost}</span>
              )}
            </p>
            <ReactionNegationTable rows={reactionNegations} />
          </div>
        )}

        {editorial?.counterText ? (
          <div className="editorial-note mt-md">
            <h3>立ち回り・受け判断の補足</h3>
            <p>{editorial.counterText}</p>
          </div>
        ) : (
          <p className="muted mt-sm">※補足コメントは準備中です。</p>
        )}
      </section>

      {/* 4. 自分で使う場合 */}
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

      {/* 5. 自動欄（採用投稿・関連カード・更新履歴） */}
      <section className="grid-2">
        <div className="panel">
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
                  <span className="mini-tag">{p.postType}</span>{' '}
                  <AppLink to={`/build/${p.id}`}>{p.title}</AppLink>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>裁定Q&A・シーズン更新履歴</h2>
            <span className="auto-label">比較表示</span>
          </div>
          {cardRulings.length > 0 && (
            <div className="ruling-list">
              {cardRulings.map((r) => (
                <div key={r.id} className="ruling-item">
                  <p>
                    <strong>Q.</strong> {r.question}
                  </p>
                  <p>
                    <strong>A.</strong> {r.answer}
                  </p>
                </div>
              ))}
            </div>
          )}

          {allVersionsForCard.length > 1 && (
            <div className="table-wrap mt-sm">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>シーズン</th>
                    <th>間合</th>
                    <th>ダメ / 消費</th>
                  </tr>
                </thead>
                <tbody>
                  {allVersionsForCard.map(({ season, ver }) => (
                    <tr key={ver.id}>
                      <td>{season.name}</td>
                      <td className="mono">{formatRange(ver)}</td>
                      <td className="mono">
                        {ver.cardType === 'attack'
                          ? formatDamage(ver)
                          : ver.flareCost !== null
                            ? `フレア${ver.flareCost}`
                            : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {cardUpdates.length > 0 && (
            <ul className="compact-list mt-sm">
              {cardUpdates.map((u) => (
                <li key={u.id}>
                  <strong>{u.seasonCode}</strong>: {u.note}
                </li>
              ))}
            </ul>
          )}
          {cardRulings.length === 0 && cardUpdates.length === 0 && allVersionsForCard.length <= 1 && (
            <p className="muted">登録された裁定・更新履歴はありません。</p>
          )}
        </div>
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

import { useEffect, useMemo, useState } from 'react'
import { FormatUnavailableBanner } from '../components/FormatUnavailableBanner'
import { KeywordText } from '../components/KeywordText'
import { Layout } from '../components/Layout'
import { useApp } from '../context/AppContext'
import {
  cardHasVariant,
  cardKindLabel,
  cardTypeLabel,
  formatDamage,
  formatLabel,
  formatRange,
  getCurrentSeasonCode,
  getUnreleasedSeasonCodes,
  getVersionRanges,
  hasPrereleaseContent,
  isOriginVariant,
  isVariantAvailable,
  parseObtainFrom,
  resolveCardVersion,
  subtypeLabel,
  variantTypeLabel,
} from '../engine/counterEngine'
import { AppLink, useRouter } from '../router'
import type { CatalogData, FormatCode, MegamiVariant } from '../types/domain'

export function MegamiListPage() {
  const { catalog, format, seasonCode } = useApp()
  const { params } = useRouter()

  const [query, setQuery] = useState(params.get('q') ?? '')
  const [weaponFilter, setWeaponFilter] = useState('')
  const [setFilter, setSetFilter] = useState('')
  const [variantFilter, setVariantFilter] = useState<'' | 'origin' | 'another'>('')
  const [kigenOnly, setKigenOnly] = useState(false)

  useEffect(() => {
    document.title = 'メガミ図鑑一覧｜ふるよに徹底攻略（よに徹）'
  }, [])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const weapons = useMemo(
    () =>
      [
        ...new Set(
          catalog.variants
            .filter((v) => v.status !== 'lore_only')
            .map((v) => v.weapon)
            .filter((w): w is string => Boolean(w))
        ),
      ],
    [catalog.variants]
  )
  const sets = useMemo(
    () => [...new Set(catalog.variants.map((v) => v.setName).filter((s): s is string => Boolean(s)))],
    [catalog.variants]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return catalog.variants.filter((v) => {
      if (!isVariantAvailable(catalog, v.slug, format, seasonCode)) return false
      const m = megamiMap.get(v.megamiSlug)
      if (!m) return false
      const weapon = v.weapon ?? ''
      if (q) {
        const hay = `${m.name} ${weapon} ${v.title ?? ''} ${v.roleLabel ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (weaponFilter && weapon !== weaponFilter) return false
      if (setFilter && v.setName !== setFilter) return false
      if (variantFilter === 'origin' && !isOriginVariant(v.variantType)) return false
      if (variantFilter === 'another' && isOriginVariant(v.variantType)) return false
      if (kigenOnly && !isVariantAvailable(catalog, v.slug, 'kigen', seasonCode)) return false
      return true
    })
  }, [catalog, format, seasonCode, megamiMap, query, weaponFilter, setFilter, variantFilter, kigenOnly])

  return (
    <Layout breadcrumbs={[{ label: 'メガミ図鑑' }]}>
      <section className="panel">
        <div className="panel-header">
          <h1>メガミ図鑑（{formatLabel(format)}）</h1>
          <span className="muted">{filtered.length}柱表示中</span>
        </div>

        <div className="filter-grid">
          <label>
            キーワード
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="メガミ名・武器・戦術..."
            />
          </label>
          <label>
            象徴武器
            <select value={weaponFilter} onChange={(e) => setWeaponFilter(e.target.value)}>
              <option value="">すべて</option>
              {weapons.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
          <label>
            収録セット
            <select value={setFilter} onChange={(e) => setSetFilter(e.target.value)}>
              <option value="">すべて</option>
              {sets.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            オリジン／アナザー
            <select
              value={variantFilter}
              onChange={(e) => setVariantFilter(e.target.value as '' | 'origin' | 'another')}
            >
              <option value="">すべて</option>
              <option value="origin">オリジンのみ</option>
              <option value="another">アナザーのみ</option>
            </select>
          </label>
        </div>

        <label className="inline-check mt-sm">
          <input
            type="checkbox"
            checked={kigenOnly}
            onChange={(e) => setKigenOnly(e.target.checked)}
          />
          起源戦でも使用可能なメガミのみに絞る
        </label>

        <div className="table-wrap mt-md">
          <table className="data-table">
            <thead>
              <tr>
                <th>メガミ</th>
                <th>区分</th>
                <th>象徴武器</th>
                <th>得意間合</th>
                <th>戦術タイプ</th>
                <th>難易度</th>
                <th>収録</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => {
                const m = megamiMap.get(v.megamiSlug)!
                return (
                  <tr key={v.slug}>
                    <td>
                      <AppLink to={`/megami/${v.slug}`} className="strong-link megami-cell-link">
                        {v.sdImagePath && (
                          <img src={v.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                        )}
                        <span>
                          {m.name}
                          {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                        </span>
                      </AppLink>
                    </td>
                    <td>{variantTypeLabel(v.variantType)}</td>
                    <td>{v.weapon ?? '-'}</td>
                    <td className="mono">{v.bestRange ?? '-'}</td>
                    <td>{v.roleLabel ?? '-'}</td>
                    <td>{v.difficulty ?? '-'}</td>
                    <td>
                      {v.setName ? (
                        <AppLink to={`/set/#${encodeURIComponent(v.setName)}`}>
                          {v.setName}
                        </AppLink>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  )
}

const FORMAT_META: Record<FormatCode, { name: string; summary: string; rule: string }> = {
  kigen: {
    name: '起源戦',
    summary: '『再演』に登場するメガミのオリジン版のみを使用できる入門・基本フォーマット。',
    rule: '再演登場メガミのオリジンのみ使用可（アナザー・再演未登場メガミは使用不可）',
  },
  kanzen: {
    name: '完全戦',
    summary: '『再演』に登場する全メガミ（オリジン＋アナザー）を使用できる標準フォーマット。',
    rule: '再演登場メガミのオリジンおよびアナザーが使用可',
  },
  koten: {
    name: '古典戦',
    summary: '『再演』登場メガミに加え、再演未登場メガミを『新幕』カードプールで使用できるフォーマット。',
    rule: '完全戦のプール＋再演未登場メガミの新幕オリジン／アナザーが使用可',
  },
}

function isFormatCode(v: string | undefined): v is FormatCode {
  return v === 'kigen' || v === 'kanzen' || v === 'koten'
}

export function FormatPage({ formatSlug }: { formatSlug?: string }) {
  const { catalog, format } = useApp()
  const targetFormat: FormatCode = isFormatCode(formatSlug) ? formatSlug : format
  const latestSeasonCode = getCurrentSeasonCode(catalog)
  const meta = FORMAT_META[targetFormat]

  useEffect(() => {
    document.title = `${meta.name} 使用可能メガミ一覧｜ふるよに徹底攻略（よに徹）`
  }, [meta.name])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])

  const availableVariants = useMemo(
    () =>
      catalog.variants.filter((v) =>
        isVariantAvailable(catalog, v.slug, targetFormat, latestSeasonCode)
      ),
    [catalog, targetFormat, latestSeasonCode]
  )

  const bannedCards = useMemo(
    () =>
      catalog.cardBans.filter(
        (b) => b.format === targetFormat && b.seasonCode === latestSeasonCode
      ),
    [catalog.cardBans, targetFormat, latestSeasonCode]
  )

  const cardBySlug = useMemo(
    () => new Map(catalog.cards.map((c) => [c.slug, c])),
    [catalog.cards]
  )

  return (
    <Layout
      breadcrumbs={[
        { label: 'フォーマット', to: '/format/' },
        { label: meta.name },
      ]}
    >
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>{meta.name}（使用可能メガミ一覧）</h1>
            <p className="muted">{meta.summary}</p>
          </div>
          <span className="auto-label">{availableVariants.length}柱使用可</span>
        </div>

        <div className="subtab-bar">
          <div className="tab-group">
            <span className="tab-label">フォーマット：</span>
            {(['kigen', 'kanzen', 'koten'] as FormatCode[]).map((f) => (
              <AppLink
                key={f}
                to={`/format/${f}`}
                className={`tab-btn ${targetFormat === f ? 'active' : ''}`}
              >
                {FORMAT_META[f].name}
              </AppLink>
            ))}
          </div>
        </div>

        <div className="notice-box info-box mt-md">
          <strong>対象ルール：</strong> {meta.rule}
        </div>

        <div className="table-wrap mt-md">
          <table className="data-table">
            <thead>
              <tr>
                <th>メガミ</th>
                <th>区分</th>
                <th>象徴武器</th>
                <th>得意間合</th>
                <th>戦術タイプ</th>
                <th>収録セット</th>
                <th>カードプール</th>
              </tr>
            </thead>
            <tbody>
              {availableVariants.map((v) => {
                const m = megamiMap.get(v.megamiSlug)
                if (!m) return null
                return (
                  <tr key={v.slug}>
                    <td>
                      <AppLink to={`/megami/${v.slug}`} className="strong-link megami-cell-link">
                        {v.sdImagePath && (
                          <img src={v.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                        )}
                        <span>
                          {m.name}
                          {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                        </span>
                      </AppLink>
                    </td>
                    <td>{variantTypeLabel(v.variantType)}</td>
                    <td>{v.weapon ?? '-'}</td>
                    <td className="mono">{v.bestRange ?? '-'}</td>
                    <td>{v.roleLabel ?? '-'}</td>
                    <td>{v.setName ?? '-'}</td>
                    <td>{v.poolSeries === 'shinmaku' ? '新幕' : '再演'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {bannedCards.length > 0 && (
          <div className="mt-md">
            <h2>{meta.name}の禁止カード</h2>
            <ul className="compact-list">
              {bannedCards.map((b) => {
                const card = cardBySlug.get(b.cardSlug)
                return (
                  <li key={`${b.cardSlug}-${b.format}`}>
                    <AppLink to={`/card/${b.cardSlug}`}>{card?.name ?? b.cardSlug}</AppLink>
                    {b.banCondition && <span>（{b.banCondition}）</span>}
                    {b.reason && <span className="muted"> — {b.reason}</span>}
                    {b.sourceUrl && (
                      <>
                        {' '}
                        <a href={b.sourceUrl} target="_blank" rel="noopener noreferrer">
                          [更新記事 ↗]
                        </a>
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </section>
    </Layout>
  )
}

function resolveVariantCardList(
  catalog: CatalogData,
  variant: MegamiVariant,
  format: FormatCode,
  seasonCode: string
) {
  const resolveForVariant = (targetVariantSlug: string) =>
    catalog.cards
      .filter((c) => cardHasVariant(c, targetVariantSlug))
      .map((c) => {
        const version = resolveCardVersion(catalog, c, format, seasonCode, targetVariantSlug)
        if (!version) return null
        const appSlot = c.appearances?.find((a) => a.variantSlug === targetVariantSlug)?.slot
        return {
          card: {
            ...c,
            slot: version.slot ?? appSlot ?? c.slot,
            name: version.name ?? c.name,
            reading: version.reading !== undefined ? version.reading : c.reading,
            kind: version.kind ?? c.kind,
            isExtra: version.isExtra !== undefined ? version.isExtra : c.isExtra,
            obtainFrom: version.obtainFrom !== undefined ? version.obtainFrom : c.obtainFrom,
          },
          version,
          ban: catalog.cardBans.find(
            (b) => b.cardSlug === c.slug && b.seasonCode === seasonCode && b.format === format
          ),
        }
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))

  const ownItems = resolveForVariant(variant.slug)
  if (isOriginVariant(variant.variantType)) {
    return ownItems
  }

  const originVariant = catalog.variants.find(
    (v) => v.megamiSlug === variant.megamiSlug && isOriginVariant(v.variantType)
  )
  if (!originVariant) {
    return ownItems
  }

  const usedSlots = new Set(ownItems.map((x) => x.card.slot))
  const originItems = resolveForVariant(originVariant.slug).filter(
    (x) => !usedSlots.has(x.card.slot)
  )

  return [...ownItems, ...originItems].sort((a, b) =>
    a.card.slot.localeCompare(b.card.slot, undefined, { numeric: true })
  )
}

function MegamiRangeChart({ items }: { items: ReturnType<typeof resolveVariantCardList> }) {
  const [includeObjects, setIncludeObjects] = useState(true)
  const hasObjects = items.some((x) => x.card.kind === 'object')

  const buckets = useMemo(() => {
    const counts = Array.from({ length: 10 }, (_, idx) => ({
      range: idx + 1,
      normal: 0,
      trump: 0,
      other: 0,
      object: 0,
      total: 0,
      names: [] as string[],
    }))
    for (const { card, version } of items) {
      if (!includeObjects && card.kind === 'object') continue
      const rangeSet = new Set(getVersionRanges(version))
      for (const r of rangeSet) {
        if (r < 1 || r > 10) continue
        const bucket = counts[r - 1]
        bucket.total += 1
        bucket.names.push(card.name)
        if (card.kind === 'normal') bucket.normal += 1
        else if (card.kind === 'trump') bucket.trump += 1
        else if (card.kind === 'object') bucket.object += 1
        else bucket.other += 1
      }
    }
    return counts
  }, [items, includeObjects])

  const maxCount = Math.max(1, ...buckets.map((b) => b.total))
  const hasAnyRange = buckets.some((b) => b.total > 0)

  return (
    <div className="megami-range-chart mt-md">
      <div className="megami-range-chart-header">
        <h3>間合別カード枚数（1〜10）</h3>
        <div className="megami-range-legend">
          {hasObjects && (
            <label className="inline-check">
              <input
                type="checkbox"
                checked={includeObjects}
                onChange={(e) => setIncludeObjects(e.target.checked)}
              />
              攻撃オブジェクトを含める
            </label>
          )}
          <span>
            <span className="legend-dot normal" />
            通常札
          </span>
          <span>
            <span className="legend-dot trump" />
            切札
          </span>
          {buckets.some((b) => b.other > 0) && (
            <span>
              <span className="legend-dot other" />
              その他
            </span>
          )}
          {includeObjects && buckets.some((b) => b.object > 0) && (
            <span>
              <span className="legend-dot object" />
              攻撃オブジェクト
            </span>
          )}
        </div>
      </div>
      <div className="megami-range-bars" role="img" aria-label="間合1〜10ごとの保有カード枚数グラフ">
        {buckets.map((b) => {
          const title =
            b.total > 0
              ? `間合${b.range}（${b.total}枚）：${b.names.join('、')}`
              : `間合${b.range}：0枚`
          return (
            <div key={b.range} className="megami-range-col" title={title}>
              <span className={`megami-range-count mono ${b.total === 0 ? 'zero' : ''}`}>
                {b.total}
              </span>
              <div className="megami-range-track">
                {b.total > 0 && (
                  <div
                    className="megami-range-stack"
                    style={{ height: `${(b.total / maxCount) * 100}%` }}
                  >
                    {b.object > 0 && (
                      <div className="megami-range-seg object" style={{ flexGrow: b.object }} />
                    )}
                    {b.other > 0 && (
                      <div className="megami-range-seg other" style={{ flexGrow: b.other }} />
                    )}
                    {b.trump > 0 && (
                      <div className="megami-range-seg trump" style={{ flexGrow: b.trump }} />
                    )}
                    {b.normal > 0 && (
                      <div className="megami-range-seg normal" style={{ flexGrow: b.normal }} />
                    )}
                  </div>
                )}
              </div>
              <span className="megami-range-label mono">{b.range}</span>
            </div>
          )
        })}
      </div>
      {!hasAnyRange && (
        <p className="muted mt-xs" style={{ fontSize: '0.8rem', marginBottom: 0 }}>
          ※ 間合データが登録されているカードがないため、すべて0枚で表示されています。
        </p>
      )}
    </div>
  )
}

export function MegamiDetailPage({ slug }: { slug: string }) {
  const {
    catalog,
    format,
    posts,
    vsVotes,
  } = useApp()

  const latestSeasonCode = getCurrentSeasonCode(catalog)
  const [cardSeasonCode, setCardSeasonCode] = useState(latestSeasonCode)

  const variant = catalog.variants.find((v) => v.slug === slug)
  const megami = variant ? catalog.megami.find((m) => m.slug === variant.megamiSlug) : undefined

  useEffect(() => {
    setCardSeasonCode(latestSeasonCode)
  }, [slug, latestSeasonCode])

  useEffect(() => {
    if (megami && variant) {
      const label = variant.variantType === 'origin' ? megami.name : `${megami.name}（${variant.title}）`
      document.title = `${label}の対策と使い方｜ふるよに徹底攻略`
    } else {
      document.title = 'メガミが見つかりません｜ふるよに徹底攻略'
    }
  }, [megami, variant])

  if (!variant || !megami) {
    return (
      <Layout breadcrumbs={[{ label: 'メガミ図鑑', to: '/megami/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>指定されたメガミは見つかりませんでした</h1>
          <p>
            <AppLink to="/megami/">メガミ図鑑一覧へ戻る</AppLink>
          </p>
        </section>
      </Layout>
    )
  }

  const isLoreOnly = variant.status === 'lore_only'
  const unreleasedCodes = getUnreleasedSeasonCodes(catalog)
  const isPrerelease =
    !isLoreOnly && variant.releasedSeasonCode !== null && unreleasedCodes.has(variant.releasedSeasonCode)
  const effectiveLatestSeason = isPrerelease ? variant.releasedSeasonCode! : latestSeasonCode

  const available = isVariantAvailable(catalog, variant.slug, format, effectiveLatestSeason)
  const kigenAvailable = isVariantAvailable(catalog, variant.slug, 'kigen', effectiveLatestSeason)
  const kanzenAvailable = isVariantAvailable(catalog, variant.slug, 'kanzen', effectiveLatestSeason)
  const kotenAvailable = isVariantAvailable(catalog, variant.slug, 'koten', effectiveLatestSeason)
  const siblingVariants = catalog.variants.filter((v) => v.megamiSlug === megami.slug)

  // 対策・解説・警戒カードは最新シーズンのものを表示
  const editorial = catalog.megamiEditorials.find(
    (e) => e.variantSlug === variant.slug && e.seasonCode === effectiveLatestSeason && e.status === 'published'
  )

  const latestCards = resolveVariantCardList(catalog, variant, format, latestSeasonCode)

  // カードリストのみ選択中シーズンで切り替え
  const cardListItems = resolveVariantCardList(catalog, variant, format, cardSeasonCode)

  const relatedPosts = posts.filter(
    (p) => p.format === format && (p.selfVariants.includes(variant.slug) || p.opponentVariants.includes(variant.slug))
  )

  const relatedUpdates = catalog.cardUpdates.filter((u) =>
    latestCards.some((c) => c.card.slug === u.cardSlug)
  )

  const relatedVs = vsVotes.filter(
    (v) => v.variantA === variant.slug || v.variantB === variant.slug
  )

  const availablePool = catalog.variants.filter((v) =>
    isVariantAvailable(catalog, v.slug, format, latestSeasonCode)
  )
  const currentIdx = availablePool.findIndex((v) => v.slug === variant.slug)
  const prevVariant = currentIdx > 0 ? availablePool[currentIdx - 1] : null
  const nextVariant =
    currentIdx >= 0 && currentIdx < availablePool.length - 1 ? availablePool[currentIdx + 1] : null
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const formatNavVariantName = (v: MegamiVariant) => {
    const name = megamiMap.get(v.megamiSlug)?.name ?? v.slug
    if (isOriginVariant(v.variantType)) return name
    return `${name}（${variantTypeLabel(v.variantType)}${v.title ? `：${v.title}` : ''}）`
  }
  const cardMap = new Map(latestCards.map((c) => [c.card.slug, c]))

  const watchCards = latestCards.filter(({ version }) =>
    catalog.cardVersionTags.some(
      (t) => t.cardVersionId === version.id && t.tagCode === 'watch_card'
    )
  )

  return (
    <Layout
      breadcrumbs={[
        { label: 'メガミ図鑑', to: '/megami/' },
        { label: `${megami.name}${variant.variantType !== 'origin' ? `（${variant.title}）` : ''}` },
      ]}
    >
      {isLoreOnly ? (
        <div className="notice-box info-box" role="status">
          <strong>【設定・キーワードのみ公開（未実装）】</strong>{' '}
          このメガミは設定・キーワード能力のみ公開されており、カード未実装のためメガミ一覧等には表示されません。
        </div>
      ) : isPrerelease ? (
        <div className="notice-box info-box" role="status">
          <strong>【プレリリース（未実装環境）先行公開】</strong>{' '}
          このメガミは次期シーズン（{variant.releasedSeasonCode}）で登場予定の先行公開情報です。通常環境の図鑑・対戦ツールにはまだ含まれません。
        </div>
      ) : (
        !available && (
          <FormatUnavailableBanner
            variantSlug={variant.slug}
            entityName={`${megami.name}${variant.title ? `（${variant.title}）` : ''}`}
          />
        )
      )}

      {/* 1. ヘッダー */}
      <section className="panel">
        <div className="entity-header">
          <div className="entity-title-with-sd">
            {variant.sdImagePath && (
              <img
                src={variant.sdImagePath}
                alt={`${megami.name} ちびキャラ`}
                className="sd-avatar"
              />
            )}
            <div>
              <h1>
                {megami.name}
                {variant.variantType !== 'origin' && (
                  <span className="variant-sub">（{variantTypeLabel(variant.variantType)}：{variant.title}）</span>
                )}
              </h1>
              <p className="muted">
                象徴武器：{variant.weapon ?? '-'}
              </p>
            </div>
          </div>
          <div className="inline-actions">
            <AppLink to={`/quick/?o1=${variant.slug}`} className="btn btn-sm btn-primary">
              早見表で見る
            </AppLink>
            <AppLink to={`/tool/simulator/?s1=${variant.slug}`} className="btn btn-sm">
              シミュレータで組む
            </AppLink>
          </div>
        </div>

        {/* バリアントタブ（URL不変） */}
        {siblingVariants.length > 1 && (
          <div className="subtab-bar">
            <div className="tab-group">
              <span className="tab-label">版：</span>
              {siblingVariants.map((sv) => (
                <AppLink
                  key={sv.slug}
                  to={`/megami/${sv.slug}`}
                  className={`tab-btn ${sv.slug === variant.slug ? 'active' : ''}`}
                >
                  {sv.variantType === 'origin' ? 'オリジン' : sv.title ?? sv.variantType}
                </AppLink>
              ))}
            </div>
          </div>
        )}

        <div className="entity-hero-grid mt-md">
          <div className="table-wrap">
            <table className="kv-table kv-vertical">
              <tbody>
                <tr>
                  <th>得意間合</th>
                  <td className="mono">{variant.bestRange ?? '-'}</td>
                </tr>
                <tr>
                  <th>戦術タイプ</th>
                  <td>
                    {variant.roleLabel ? <KeywordText text={variant.roleLabel} /> : '-'}
                  </td>
                </tr>
                <tr>
                  <th>難易度</th>
                  <td>{variant.difficulty ?? '-'}</td>
                </tr>
                <tr>
                  <th>収録セット</th>
                  <td>
                    {variant.setName ? (
                      <AppLink to={`/set/#${encodeURIComponent(variant.setName)}`}>
                        {variant.setName}
                      </AppLink>
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
                <tr>
                  <th>使用可能フォーマット</th>
                  <td>
                    <div className="format-avail-list">
                      <AppLink to="/format/kigen" className={`format-avail-chip ${kigenAvailable ? 'ok' : 'ng'}`}>
                        起源戦：{kigenAvailable ? '〇' : '✕'}
                      </AppLink>
                      <AppLink to="/format/kanzen" className={`format-avail-chip ${kanzenAvailable ? 'ok' : 'ng'}`}>
                        完全戦：{kanzenAvailable ? '〇' : '✕'}
                      </AppLink>
                      <AppLink to="/format/koten" className={`format-avail-chip ${kotenAvailable ? 'ok' : 'ng'}`}>
                        古典戦：{kotenAvailable ? '〇' : '✕'}
                      </AppLink>
                    </div>
                  </td>
                </tr>
                <tr>
                  <th>キーワード能力</th>
                  <td>
                    {megami.keywordAbility ? (
                      <KeywordText text={megami.keywordAbility} />
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <aside className="entity-media-slot" aria-label="メガミタロット画像">
            {variant.tarotImagePath ? (
              <figure className="entity-media-frame">
                <img
                  src={variant.tarotImagePath}
                  alt={`${megami.name}${variant.variantType !== 'origin' ? `（${variant.title}）` : ''} メガミタロット`}
                  className="tarot-img"
                />
                <figcaption className="media-caption">メガミタロット</figcaption>
              </figure>
            ) : (
              <div className="entity-media-placeholder">
                <strong>タロット画像枠（未登録）</strong>
                <span>
                  <code>public/images/megami/tarot/</code> に配置し CSV の <code>tarot_image_path</code> を指定してください
                </span>
              </div>
            )}
          </aside>
        </div>
      </section>

      {/* 2. 自分で使うとき */}
      <section className="panel">
        <h2>自分で使うとき</h2>
        {editorial ? (
          <>
            {editorial.winCondition && (
              <p>
                <strong>主な勝ち筋：</strong> <KeywordText text={editorial.winCondition} />
              </p>
            )}
            {editorial.usageText && (
              <p>
                <KeywordText text={editorial.usageText} />
              </p>
            )}
            <p className="muted">
              具体的な2柱ペアの構築・対面別の細かな解説は{' '}
              <AppLink to={`/build/?v=${variant.slug}`}>このメガミを含む投稿一覧</AppLink> をご覧ください。
            </p>
          </>
        ) : (
          <p className="muted">使い方ガイドは準備中です。</p>
        )}
      </section>

      {/* 3. カード一覧（通常札・切札・その他 / シーズン選択はカードリストのみ反映） */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>カード一覧</h2>
          </div>
          <label className="inline-season-select">
            <span>表示シーズン：</span>
            <select
              value={cardSeasonCode}
              onChange={(e) => setCardSeasonCode(e.target.value)}
              aria-label="カード一覧の表示シーズン"
              className="select-compact"
            >
              {catalog.seasons.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <MegamiRangeChart items={cardListItems} />

        {(
          [
            {
              title: '通常札',
              items: cardListItems.filter((x) => !x.card.isExtra && x.card.kind === 'normal'),
              showKind: false,
              showObtainFrom: false,
              obtainFromLabel: '取得元',
              showFlare: false,
              alwaysShow: true,
            },
            {
              title: '切札',
              items: cardListItems.filter((x) => !x.card.isExtra && x.card.kind === 'trump'),
              showKind: false,
              showObtainFrom: false,
              obtainFromLabel: '取得元',
              showFlare: true,
              alwaysShow: true,
            },
            {
              title: 'その他',
              items: cardListItems.filter((x) => !x.card.isExtra && x.card.kind === 'other'),
              showKind: true,
              showObtainFrom: false,
              obtainFromLabel: '取得元',
              showFlare: false,
              alwaysShow: false,
            },
            {
              title: '追加札',
              items: cardListItems.filter((x) => Boolean(x.card.isExtra)),
              showKind: true,
              showObtainFrom: true,
              obtainFromLabel: '取得元',
              showFlare: true,
              alwaysShow: false,
            },
            {
              title: '攻撃オブジェクト',
              items: cardListItems.filter((x) => !x.card.isExtra && x.card.kind === 'object'),
              showKind: false,
              showObtainFrom: true,
              obtainFromLabel: '発生源',
              showFlare: false,
              alwaysShow: false,
            },
          ] as const
        )
          .filter((group) => group.alwaysShow || group.items.length > 0)
          .map((group) => (
            <div key={group.title} className="mt-md">
              <h3>
                {group.title}（{group.items.length}枚）
              </h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>カード名</th>
                      {group.showKind && <th>分類</th>}
                      {group.showObtainFrom && <th>{group.obtainFromLabel}</th>}
                      {group.showFlare && <th>消費フレア</th>}
                      <th>カードタイプ</th>
                      <th>サブタイプ</th>
                      <th>間合</th>
                      <th>ダメージ</th>
                      <th>納</th>
                      <th>効果</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map(({ card, version, ban }) => {
                      const obtainRefs = parseObtainFrom(card.obtainFrom).map((ref) => ({
                        ref,
                        target: catalog.cards.find((c) => c.slug === ref || c.name === ref),
                      }))
                      return (
                        <tr key={card.slug}>
                          <td className="mono">{card.slot}</td>
                          <td>
                            <AppLink to={`/card/${card.slug}`} className="strong-link">
                              {card.name}
                            </AppLink>
                            {ban && <span className="mini-tag ban-tag">禁止</span>}
                          </td>
                          {group.showKind && (
                            <td>
                              <span className={`kind-badge ${card.kind}`}>
                                {cardKindLabel(card.kind)}
                              </span>
                            </td>
                          )}
                          {group.showObtainFrom && (
                            <td>
                              {obtainRefs.length === 0 ? (
                                <span className="muted">-</span>
                              ) : (
                                obtainRefs.map((item, idx) => (
                                  <span key={`${item.ref}-${idx}`}>
                                    {idx > 0 && '、'}
                                    {item.target ? (
                                      <AppLink to={`/card/${item.target.slug}`}>
                                        {item.target.name}
                                      </AppLink>
                                    ) : (
                                      item.ref
                                    )}
                                  </span>
                                ))
                              )}
                            </td>
                          )}
                          {group.showFlare && (
                            <td className="mono">
                              {version.flareCost !== null ? version.flareCost : '-'}
                            </td>
                          )}
                          <td>{cardTypeLabel(version.cardType)}</td>
                          <td>
                            {version.subtypes.length === 0 ? (
                              <span className="muted">-</span>
                            ) : (
                              version.subtypes.map((s) => (
                                <span key={s} className="mini-tag">
                                  {subtypeLabel(s)}
                                </span>
                              ))
                            )}
                          </td>
                          <td className="mono">{formatRange(version)}</td>
                          <td className="mono">{formatDamage(version)}</td>
                          <td className="mono">
                            {version.chargeCost !== null ? version.chargeCost : '-'}
                          </td>
                          <td>
                            <KeywordText text={version.effectText} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
      </section>

      {/* 4. 相手にしたときの対策 */}
      <section className="panel">
        <h2>相手にしたときの対策</h2>
        {!editorial ? (
          <div className="notice-box info-box">
            <strong>対策は準備中：</strong> このメガミの編集対策欄は未作成です。下の「警戒カード」および各カードページから自動生成対策表を確認できます。
          </div>
        ) : (
          <>
            {editorial.counterText && (
              <p>
                <KeywordText text={editorial.counterText} />
              </p>
            )}
            {editorial.avoidActions.length > 0 && (
              <div className="mt-sm">
                <h3>やってはいけないこと</h3>
                <ul className="bullet-list">
                  {editorial.avoidActions.map((a, idx) => (
                    <li key={idx}>
                      <KeywordText text={a} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {editorial.deckCheck.length > 0 && (
              <div className="mt-sm">
                <h3>眼前構築チェック（積みたいカードの種類）</h3>
                <ul className="bullet-list">
                  {editorial.deckCheck.map((d, idx) => (
                    <li key={idx}>
                      <KeywordText text={d} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        <h3 className="mt-md">警戒すべきカード（警戒タグ付与）</h3>
        {watchCards.length === 0 ? (
          <p className="muted">警戒タグ（<code>watch_card</code>）が付与されたカードはまだありません。</p>
        ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>カード名</th>
                <th>枠</th>
                <th>間合</th>
                <th>ダメージ / 消費</th>
                <th>効果要約</th>
              </tr>
            </thead>
            <tbody>
              {watchCards.map(({ card, version }) => (
                <tr key={card.slug}>
                  <td>
                    <AppLink to={`/card/${card.slug}`} className="strong-link">
                      {card.name}
                    </AppLink>
                  </td>
                  <td>
                    <span className={`kind-badge ${card.kind}`}>
                      {cardKindLabel(card.kind)}
                    </span>
                  </td>
                  <td className="mono">{formatRange(version)}</td>
                  <td className="mono">
                    {version.cardType === 'attack'
                      ? formatDamage(version)
                      : version.flareCost !== null
                        ? `フレア${version.flareCost}`
                        : '-'}
                  </td>
                  <td>
                    <KeywordText text={version.effectText} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </section>

      {/* 6. 自動欄（関連投稿・相性投票・更新履歴） */}
      <section className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h2>関連投稿</h2>
            <span className="auto-label">自動集計</span>
          </div>
          {relatedPosts.length === 0 ? (
            <p className="muted">このフォーマットの関連投稿はまだありません。</p>
          ) : (
            <ul className="compact-list">
              {relatedPosts.map((p) => (
                <li key={p.id}>
                  <span className="mini-tag">{p.postType === 'combo' ? 'コンボレシピ' : 'デッキレシピ'}</span>{' '}
                  <AppLink to={`/build/${p.id}`}>{p.title}</AppLink>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>相性投票集計・更新履歴</h2>
            <span className="auto-label">自動集計</span>
          </div>
          {relatedVs.length > 0 && (
            <ul className="compact-list">
              {relatedVs.map((vs, idx) => {
                const isA = vs.variantA === variant.slug
                const otherSlug = isA ? vs.variantB : vs.variantA
                const other = catalog.variants.find((x) => x.slug === otherSlug)
                const otherMegami = other ? megamiMap.get(other.megamiSlug) : null
                const myWins = isA ? vs.aWins : vs.bWins
                const oppWins = isA ? vs.bWins : vs.aWins
                return (
                  <li key={idx}>
                    対 <AppLink to={`/megami/${otherSlug}`}>{otherMegami?.name ?? otherSlug}</AppLink>：
                    有利 {myWins} / 五分 {vs.even} / 不利 {oppWins}
                  </li>
                )
              })}
            </ul>
          )}
          {relatedUpdates.length > 0 && (
            <ul className="compact-list mt-sm">
              {relatedUpdates.map((u) => (
                <li key={u.id}>
                  <strong>{cardMap.get(u.cardSlug)?.card.name ?? u.cardSlug}</strong> ({u.seasonCode}):{' '}
                  {u.note}
                </li>
              ))}
            </ul>
          )}
          {relatedVs.length === 0 && relatedUpdates.length === 0 && (
            <p className="muted">集計データはまだありません。</p>
          )}
        </div>
      </section>

      {/* 6. 下部：紹介・前後リンク */}
      <section className="panel">
        <h2>紹介</h2>
        <p>{variant.loreIntro ?? '-'}</p>
        <div className="prev-next-nav mt-md">
          <div>
            {prevVariant && (
              <AppLink to={`/megami/${prevVariant.slug}`}>
                ← 前のメガミ：{formatNavVariantName(prevVariant)}
              </AppLink>
            )}
          </div>
          <div>
            {nextVariant && (
              <AppLink to={`/megami/${nextVariant.slug}`}>
                次のメガミ：{formatNavVariantName(nextVariant)} →
              </AppLink>
            )}
          </div>
        </div>
      </section>
    </Layout>
  )
}

export function SetListPage() {
  const { catalog } = useApp()
  const latestSeasonCode = getCurrentSeasonCode(catalog)

  useEffect(() => {
    document.title = '収録セット一覧｜ふるよに徹底攻略（よに徹）'
  }, [])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])

  const unreleasedCodes = getUnreleasedSeasonCodes(catalog)
  const groupedSets = useMemo(() => {
    const map = new Map<string, typeof catalog.variants>()
    for (const v of catalog.variants) {
      if (v.status === 'lore_only') continue
      if (v.releasedSeasonCode && unreleasedCodes.has(v.releasedSeasonCode)) continue
      const key = v.setName ?? 'その他・未分類'
      const list = map.get(key) ?? []
      list.push(v)
      map.set(key, list)
    }
    return [...map.entries()]
  }, [catalog.variants])

  return (
    <Layout breadcrumbs={[{ label: 'メガミ図鑑', to: '/megami/' }, { label: '収録セット一覧' }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>収録セット一覧</h1>
            <p className="muted">各セットに収録されているメガミ（オリジン・アナザー）の一覧です。</p>
          </div>
          <span className="auto-label">{groupedSets.length}セット</span>
        </div>

        <div className="subtab-bar">
          <div className="tab-group">
            <span className="tab-label">目次：</span>
            {groupedSets.map(([setName]) => (
              <a key={setName} href={`#${encodeURIComponent(setName)}`} className="tab-btn">
                {setName}
              </a>
            ))}
          </div>
        </div>
      </section>

      {groupedSets.map(([setName, variants]) => (
        <section key={setName} id={encodeURIComponent(setName)} className="panel">
          <div className="panel-header">
            <h2>{setName}</h2>
            <span className="auto-label">{variants.length}柱収録</span>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>メガミ</th>
                  <th>区分</th>
                  <th>象徴武器</th>
                  <th>得意間合</th>
                  <th>戦術タイプ</th>
                  <th>使用可能フォーマット</th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v) => {
                  const m = megamiMap.get(v.megamiSlug)
                  if (!m) return null
                  const kigenOk = isVariantAvailable(catalog, v.slug, 'kigen', latestSeasonCode)
                  const kanzenOk = isVariantAvailable(catalog, v.slug, 'kanzen', latestSeasonCode)
                  const kotenOk = isVariantAvailable(catalog, v.slug, 'koten', latestSeasonCode)
                  return (
                    <tr key={v.slug}>
                      <td>
                        <AppLink to={`/megami/${v.slug}`} className="strong-link megami-cell-link">
                          {v.sdImagePath && (
                            <img src={v.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                          )}
                          <span>
                            {m.name}
                            {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                          </span>
                        </AppLink>
                      </td>
                      <td>{variantTypeLabel(v.variantType)}</td>
                      <td>{v.weapon ?? '-'}</td>
                      <td className="mono">{v.bestRange ?? '-'}</td>
                      <td>{v.roleLabel ?? '-'}</td>
                      <td>
                        <div className="format-avail-list">
                          <AppLink to="/format/kigen" className={`format-avail-chip ${kigenOk ? 'ok' : 'ng'}`}>
                            起源：{kigenOk ? '〇' : '✕'}
                          </AppLink>
                          <AppLink to="/format/kanzen" className={`format-avail-chip ${kanzenOk ? 'ok' : 'ng'}`}>
                            完全：{kanzenOk ? '〇' : '✕'}
                          </AppLink>
                          <AppLink to="/format/koten" className={`format-avail-chip ${kotenOk ? 'ok' : 'ng'}`}>
                            古典：{kotenOk ? '〇' : '✕'}
                          </AppLink>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </Layout>
  )
}

export function PrereleasePage() {
  const { catalog } = useApp()
  const hasPrerelease = hasPrereleaseContent(catalog)

  useEffect(() => {
    document.title = hasPrerelease
      ? 'プレリリース（未実装環境先行公開）｜ふるよに徹底攻略（よに徹）'
      : 'ページが見つかりません｜ふるよに徹底攻略（よに徹）'
  }, [hasPrerelease])

  if (!hasPrerelease) {
    return (
      <Layout breadcrumbs={[{ label: '404' }]}>
        <section className="panel">
          <h1>プレリリース情報はありません</h1>
          <p className="muted">現在、未実装環境（次期シーズン）の先行公開メガミ・カード情報はありません。</p>
          <p>
            <AppLink to="/">トップページへ戻る</AppLink>
          </p>
        </section>
      </Layout>
    )
  }

  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const unreleasedSeasons = catalog.seasons.filter((s) => Boolean(s.isUnreleased))

  return (
    <Layout breadcrumbs={[{ label: 'プレリリース' }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>プレリリース（未実装環境・先行公開）</h1>
            <p className="muted">
              まだゲームに実装されていない次期シーズンで先行公開されているメガミ・カード情報です。
            </p>
          </div>
          <span className="auto-label">先行公開</span>
        </div>
      </section>

      {unreleasedSeasons.map((season) => {
        const prereleaseVariants = catalog.variants.filter(
          (v) => v.releasedSeasonCode === season.code
        )
        const prereleaseCards = catalog.cardVersions.filter((cv) => cv.seasonCode === season.code)
        if (prereleaseVariants.length === 0 && prereleaseCards.length === 0) return null

        return (
          <section key={season.code} className="panel">
            <h2>{season.name}</h2>

            {prereleaseVariants.length > 0 && (
              <div className="mt-sm">
                <h3>先行公開メガミ（{prereleaseVariants.length}柱）</h3>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>メガミ</th>
                        <th>区分</th>
                        <th>象徴武器</th>
                        <th>得意間合</th>
                        <th>戦術タイプ</th>
                        <th>キーワード能力</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prereleaseVariants.map((v) => {
                        const m = megamiMap.get(v.megamiSlug)
                        if (!m) return null
                        return (
                          <tr key={v.slug}>
                            <td>
                              <AppLink to={`/megami/${v.slug}`} className="strong-link megami-cell-link">
                                {v.sdImagePath && (
                                  <img src={v.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                                )}
                                <span>
                                  {m.name}
                                  {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                                </span>
                              </AppLink>
                            </td>
                            <td>{variantTypeLabel(v.variantType)}</td>
                            <td>{v.weapon ?? '-'}</td>
                            <td className="mono">{v.bestRange ?? '-'}</td>
                            <td>{v.roleLabel ?? '-'}</td>
                            <td>
                              {m.keywordAbility ? <KeywordText text={m.keywordAbility} /> : '-'}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {prereleaseCards.length > 0 && (
              <div className="mt-md">
                <h3>先行公開カード（{prereleaseCards.length}枚）</h3>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>カード名</th>
                        <th>分類</th>
                        <th>カードタイプ</th>
                        <th>間合</th>
                        <th>ダメージ</th>
                        <th>効果</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prereleaseCards.map((cv) => (
                        <tr key={cv.id}>
                          <td>
                            <AppLink to={`/card/${cv.cardSlug}`} className="strong-link">
                              {cv.name ?? cv.cardSlug}
                            </AppLink>
                          </td>
                          <td>{cv.kind ? cardKindLabel(cv.kind) : '-'}</td>
                          <td>{cardTypeLabel(cv.cardType)}</td>
                          <td className="mono">{formatRange(cv)}</td>
                          <td className="mono">{formatDamage(cv)}</td>
                          <td>
                            <KeywordText text={cv.effectText} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )
      })}
    </Layout>
  )
}

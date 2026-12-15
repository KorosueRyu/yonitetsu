import { useEffect, useMemo, useState } from 'react'
import { KeywordText } from '../components/KeywordText'
import { Layout } from '../components/Layout'
import { useApp } from '../context/AppContext'
import {
  cardKindLabel,
  formatConditionTags,
  formatDamage,
  formatLabel,
  formatRange,
  generateAttackCounters,
  generateReactionNegations,
  isVariantAvailable,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type { ResolvedCard } from '../types/domain'

function ConditionCell({ card }: { card: ResolvedCard }) {
  const condStr = formatConditionTags(card.tags)
  const hasTagCond = condStr !== 'なし' && condStr !== '有効条件なし'
  const hasFlare = card.version.flareCost !== null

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
      {hasFlare && <span className="cond-pill">フレア{card.version.flareCost}</span>}
    </>
  )
}

export function QuickRefPage() {
  const {
    catalog,
    format,
    seasonCode,
    resolvedCards,
    theme,
    toggleTheme,
    recentQuickPairs,
    recordQuickPair,
  } = useApp()
  const { params } = useRouter()

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])

  const [opp1, setOpp1] = useState(params.get('o1') ?? availableVariants[0]?.slug ?? 'yurina')
  const [opp2, setOpp2] = useState(params.get('o2') ?? availableVariants[3]?.slug ?? 'tokoyo')
  const [self1, setSelf1] = useState(params.get('s1') ?? '')
  const [self2, setSelf2] = useState(params.get('s2') ?? '')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    document.title = '対戦中早見表｜ふるよに徹底攻略（よに徹）'
  }, [])

  useEffect(() => {
    if (opp1 && opp2 && opp1 !== opp2) {
      recordQuickPair(opp1, opp2)
    }
  }, [opp1, opp2, recordQuickPair])

  useEffect(() => {
    const p = new URLSearchParams()
    if (opp1) p.set('o1', opp1)
    if (opp2) p.set('o2', opp2)
    if (self1) p.set('s1', self1)
    if (self2) p.set('s2', self2)
    const nextUrl = `/quick/?${p.toString()}`
    if (window.location.pathname + window.location.search !== nextUrl) {
      navigate(nextUrl, { replace: true })
    }
  }, [opp1, opp2, self1, self2])

  const oppSlugs = useMemo(() => [opp1, opp2].filter(Boolean), [opp1, opp2])
  const selfSlugs = useMemo(() => [self1, self2].filter(Boolean), [self1, self2])

  const oppCards = useMemo(
    () => resolvedCards.filter((c) => oppSlugs.includes(c.variant.slug) && !c.isBanned),
    [resolvedCards, oppSlugs]
  )

  const selfCards = useMemo(
    () => resolvedCards.filter((c) => selfSlugs.includes(c.variant.slug) && !c.isBanned),
    [resolvedCards, selfSlugs]
  )

  const oppReactions = useMemo(
    () =>
      oppCards.filter(
        (c) =>
          c.version.subtypes.includes('reaction') ||
          c.tags.some((t) =>
            ['negate_attack', 'shift_range', 'reduce_damage'].includes(t.tagCode)
          )
      ),
    [oppCards]
  )

  const oppWatchCards = useMemo(
    () => oppCards.filter((c) => c.tags.some((t) => t.tagCode === 'watch_card')),
    [oppCards]
  )

  const selfReactions = useMemo(
    () =>
      selfCards.filter(
        (c) =>
          c.version.subtypes.includes('reaction') ||
          c.tags.some((t) =>
            ['negate_attack', 'shift_range', 'reduce_damage'].includes(t.tagCode)
          )
      ),
    [selfCards]
  )

  const oppTrumpAttacks = useMemo(
    () => oppCards.filter((c) => c.card.kind === 'trump' && c.version.cardType === 'attack'),
    [oppCards]
  )

  const copyShareUrl = () => {
    const url = new URL(window.location.href)
    url.searchParams.set('fmt', format)
    navigator.clipboard?.writeText(url.toString())
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const labelFor = (vSlug: string) => {
    const v = catalog.variants.find((x) => x.slug === vSlug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    if (!v || !m) return vSlug
    return v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`
  }

  return (
    <Layout breadcrumbs={[{ label: '対戦中早見表' }]}>
      <section className="panel quick-panel">
        <div className="panel-header">
          <div>
            <h1>対戦中早見表（{formatLabel(format)}）</h1>
            <p className="muted">相手の2柱を選ぶと、対応札と警戒カード（条件・対策）を1画面に表示します。</p>
          </div>
          <div className="inline-actions">
            <button type="button" className="btn btn-sm" onClick={toggleTheme}>
              {theme === 'dark' ? '☀ ライト' : '🌙 ダーク（推奨）'}
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={copyShareUrl}>
              {copied ? 'URLをコピーしました' : '共有URLをコピー'}
            </button>
          </div>
        </div>

        <div className="filter-grid">
          <label>
            相手メガミ 1柱目
            <select value={opp1} onChange={(e) => setOpp1(e.target.value)}>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            相手メガミ 2柱目
            <select value={opp2} onChange={(e) => setOpp2(e.target.value)}>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            自分メガミ 1柱目（任意）
            <select value={self1} onChange={(e) => setSelf1(e.target.value)}>
              <option value="">指定なし</option>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            自分メガミ 2柱目（任意）
            <select value={self2} onChange={(e) => setSelf2(e.target.value)}>
              <option value="">指定なし</option>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {recentQuickPairs.length > 0 && (
          <div className="chip-bar mt-sm">
            <span className="muted">最近の組み合わせ：</span>
            {recentQuickPairs.map((rp, idx) => (
              <button
                key={idx}
                type="button"
                className="chip-link"
                onClick={() => {
                  setOpp1(rp.v1)
                  setOpp2(rp.v2)
                }}
              >
                {labelFor(rp.v1)} × {labelFor(rp.v2)}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 相手の対応札一覧 */}
      <section className="panel quick-large">
        <h2>相手の対応札一覧（{oppReactions.length}枚）</h2>
        {oppReactions.length === 0 ? (
          <p className="muted">選択された組み合わせに対応札はありません。</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>カード名</th>
                  <th>分類</th>
                  <th>効果</th>
                  <th>有効条件</th>
                  <th>対策</th>
                </tr>
              </thead>
              <tbody>
                {oppReactions.map((rx) => {
                  const negations = generateReactionNegations(rx, resolvedCards)
                  const ownNegations =
                    selfSlugs.length > 0
                      ? negations.filter((n) => selfSlugs.includes(n.card.variant.slug))
                      : negations
                  return (
                    <tr key={rx.card.slug}>
                      <td>
                        <AppLink to={`/card/${rx.card.slug}`} className="strong-link">
                          {rx.card.name}
                        </AppLink>
                        <div className="muted small-text megami-cell-link">
                          {rx.variant.sdImagePath && (
                            <img src={rx.variant.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                          )}
                          <span>{rx.megami.name}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`kind-badge ${rx.card.kind}`}>
                          {cardKindLabel(rx.card.kind)}
                        </span>
                      </td>
                      <td>
                        <KeywordText text={rx.version.effectText} />
                      </td>
                      <td>
                        <ConditionCell card={rx} />
                      </td>
                      <td>
                        {ownNegations.length === 0 ? (
                          <span className="muted">
                            {selfSlugs.length > 0 ? '自ペアに直接手段なし' : '該当なし'}
                          </span>
                        ) : (
                          <ul className="mini-list">
                            {ownNegations.slice(0, 4).map((n, i) => (
                              <li key={i}>
                                <span className={`timing-badge timing-${n.timing}`}>
                                  {n.timingLabel}
                                </span>{' '}
                                <AppLink to={`/card/${n.card.card.slug}`}>{n.card.card.name}</AppLink>
                                <small>（{n.card.megami.name}）</small>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 相手の警戒カード一覧（手動 watch_card タグ付き） */}
      <section className="panel quick-large">
        <div className="panel-header">
          <h2>相手の警戒カード（{oppWatchCards.length}枚）</h2>
          <span className="auto-label">警戒タグ（watch_card）付与カード</span>
        </div>
        {oppWatchCards.length === 0 ? (
          <p className="muted">
            選択された組み合わせに警戒タグ（<code>watch_card</code>）が付与されたカードはありません。
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>カード名</th>
                  <th>分類</th>
                  <th>効果</th>
                  <th>有効条件</th>
                  <th>対策</th>
                </tr>
              </thead>
              <tbody>
                {oppWatchCards.map((wc) => {
                  const isAtk = wc.version.cardType === 'attack'
                  const atkCounters = isAtk
                    ? generateAttackCounters(catalog, wc, resolvedCards, {
                        filterVariantSlugs: selfSlugs,
                      })
                    : null
                  const negations = generateReactionNegations(wc, resolvedCards)
                  const ownNegations =
                    selfSlugs.length > 0
                      ? negations.filter((n) => selfSlugs.includes(n.card.variant.slug))
                      : negations

                  return (
                    <tr key={wc.card.slug}>
                      <td>
                        <AppLink to={`/card/${wc.card.slug}`} className="strong-link">
                          {wc.card.name}
                        </AppLink>
                        <div className="muted small-text megami-cell-link">
                          {wc.variant.sdImagePath && (
                            <img src={wc.variant.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                          )}
                          <span>{wc.megami.name}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`kind-badge ${wc.card.kind}`}>
                          {cardKindLabel(wc.card.kind)}
                        </span>
                      </td>
                      <td>
                        <KeywordText text={wc.version.effectText} />
                      </td>
                      <td>
                        <ConditionCell card={wc} />
                      </td>
                      <td>
                        {atkCounters ? (
                          atkCounters.unblockable ? (
                            <span className="muted">対応不可（オーラ受け・間合外へ）</span>
                          ) : atkCounters.rows.length === 0 ? (
                            <span className="muted">
                              {selfSlugs.length > 0 ? '自ペアに有効な対応なし' : '対応札なし'}
                            </span>
                          ) : (
                            <ul className="mini-list">
                              {atkCounters.rows.slice(0, 4).map((r) => (
                                <li key={r.reaction.version.id}>
                                  <AppLink to={`/card/${r.reaction.card.slug}`}>
                                    {r.reaction.card.name}
                                  </AppLink>
                                  <small>（{r.reaction.megami.name}）</small>：
                                  <KeywordText text={r.resultText} />
                                </li>
                              ))}
                            </ul>
                          )
                        ) : ownNegations.length > 0 ? (
                          <ul className="mini-list">
                            {ownNegations.slice(0, 4).map((n, i) => (
                              <li key={i}>
                                <span className={`timing-badge timing-${n.timing}`}>
                                  {n.timingLabel}
                                </span>{' '}
                                <AppLink to={`/card/${n.card.card.slug}`}>{n.card.card.name}</AppLink>
                                <small>（{n.card.megami.name}）</small>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="muted">カード個別ページで立ち回り確認</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 拡張：相手の大型攻撃切札 × 自分の対応札 マトリクス */}
      {selfSlugs.length > 0 && (
        <section className="panel">
          <h2>打ち消し可否マトリクス（相手攻撃切札 × 自分の対応札）</h2>
          {oppTrumpAttacks.length === 0 || selfReactions.length === 0 ? (
            <p className="muted">対象の攻撃切札または自分の対応札がありません。</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>相手切札 ＼ 自対応</th>
                    {selfReactions.map((sr) => (
                      <th key={sr.card.slug}>
                        <AppLink to={`/card/${sr.card.slug}`}>{sr.card.name}</AppLink>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {oppTrumpAttacks.map((atk) => {
                    const res = generateAttackCounters(catalog, atk, selfCards)
                    return (
                      <tr key={atk.card.slug}>
                        <td>
                          <AppLink to={`/card/${atk.card.slug}`} className="strong-link">
                            {atk.card.name}
                          </AppLink>
                          <div className="mono small-text">
                            間合{formatRange(atk.version)} / {formatDamage(atk.version)}
                          </div>
                        </td>
                        {selfReactions.map((sr) => {
                          if (res.unblockable) {
                            return (
                              <td key={sr.card.slug} className="muted">
                                × 対応不可
                              </td>
                            )
                          }
                          const matched = res.rows.find((r) => r.reaction.card.slug === sr.card.slug)
                          return (
                            <td key={sr.card.slug}>
                              {matched ? (
                                <span className={`outcome-badge outcome-${matched.outcomeType}`}>
                                  <KeywordText text={matched.resultText} />
                                </span>
                              ) : (
                                <span className="muted">× 不可</span>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </Layout>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Layout } from '../components/Layout'
import { useApp } from '../context/AppContext'
import {
  evaluateBoardState,
  formatConditionTags,
  formatDamage,
  formatLabel,
  formatRange,
  generateAttackCounters,
  generateReactionNegations,
  isVariantAvailable,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type { BoardState } from '../types/domain'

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
  const [showBoardSim, setShowBoardSim] = useState(true)
  const [copied, setCopied] = useState(false)

  const [board, setBoard] = useState<BoardState>({
    currentRange: 4,
    opponentAura: 2,
    opponentLife: 10,
    opponentFlare: 5,
    opponentConcentration: 1,
    opponentHandCount: 2,
    dust: 4,
  })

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

  const oppTrumps = useMemo(
    () => oppCards.filter((c) => c.card.kind === 'trump'),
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
    () => oppTrumps.filter((c) => c.version.cardType === 'attack'),
    [oppTrumps]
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
            <p className="muted">相手の2柱を選ぶと、対応札（条件・無効化手段）と大型切札を1画面に表示します。</p>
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

        {/* 盤面判定パラメータ */}
        <div className="board-sim-box mt-md">
          <div className="panel-header">
            <strong>盤面チェック（今の盤面で相手の対応は打てるか）</strong>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowBoardSim((v) => !v)}
            >
              {showBoardSim ? '隠す' : '開く'}
            </button>
          </div>
          {showBoardSim && (
            <div className="board-inputs">
              <label>
                現在間合
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={board.currentRange}
                  onChange={(e) => setBoard({ ...board, currentRange: Number(e.target.value) })}
                />
              </label>
              <label>
                相手オーラ
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={board.opponentAura}
                  onChange={(e) => setBoard({ ...board, opponentAura: Number(e.target.value) })}
                />
              </label>
              <label>
                相手フレア
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={board.opponentFlare}
                  onChange={(e) => setBoard({ ...board, opponentFlare: Number(e.target.value) })}
                />
              </label>
              <label>
                相手集中力
                <input
                  type="number"
                  min={0}
                  max={2}
                  value={board.opponentConcentration}
                  onChange={(e) =>
                    setBoard({ ...board, opponentConcentration: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                相手手札
                <input
                  type="number"
                  min={0}
                  max={7}
                  value={board.opponentHandCount}
                  onChange={(e) =>
                    setBoard({ ...board, opponentHandCount: Number(e.target.value) })
                  }
                />
              </label>
            </div>
          )}
        </div>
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
                  <th>対応札</th>
                  <th>枠</th>
                  <th>有効条件</th>
                  <th>現在盤面</th>
                  <th>無効化・すり抜け手段</th>
                </tr>
              </thead>
              <tbody>
                {oppReactions.map((rx) => {
                  const play = evaluateBoardState(rx, board)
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
                        <div className="muted small-text">
                          {rx.megami.name} / {rx.version.effectText}
                        </div>
                      </td>
                      <td>
                        <span className={`kind-badge ${rx.card.kind}`}>
                          {rx.card.kind === 'trump' ? '切札' : '通常'}
                        </span>
                      </td>
                      <td>
                        <span className="cond-pill">{formatConditionTags(rx.tags)}</span>
                        {rx.version.flareCost !== null && (
                          <span className="cond-pill">フレア{rx.version.flareCost}</span>
                        )}
                      </td>
                      <td>
                        {play.playable ? (
                          <span className="badge ok">○ 打てる</span>
                        ) : (
                          <div>
                            <span className="badge err">× 打てない</span>
                            <div className="small-text muted">{play.reasons.join(' / ')}</div>
                          </div>
                        )}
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

      {/* 相手の切札一覧 */}
      <section className="panel quick-large">
        <h2>相手の切札・大型カード一覧（{oppTrumps.length}枚）</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>切札名</th>
                <th>メガミ</th>
                <th>消費</th>
                <th>適正間合</th>
                <th>ダメ</th>
                <th>効果・警戒ポイント</th>
              </tr>
            </thead>
            <tbody>
              {oppTrumps.map((t) => (
                <tr key={t.card.slug}>
                  <td>
                    <AppLink to={`/card/${t.card.slug}`} className="strong-link">
                      {t.card.name}
                    </AppLink>
                  </td>
                  <td>{t.megami.name}</td>
                  <td className="mono">{t.version.flareCost ?? '-'}</td>
                  <td className="mono">{formatRange(t.version)}</td>
                  <td className="mono">{formatDamage(t.version)}</td>
                  <td>{t.version.effectText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
                                  {matched.resultText}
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

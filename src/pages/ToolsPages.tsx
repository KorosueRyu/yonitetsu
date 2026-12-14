import { useEffect, useMemo, useRef, useState } from 'react'
import { Layout } from '../components/Layout'
import { useApp } from '../context/AppContext'
import {
  computeRangeMap,
  evaluateBoardState,
  formatDamage,
  formatLabel,
  formatRange,
  generateAttackCounters,
  isVariantAvailable,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type { BoardState, DeckSelection, MatchupVariation, ResolvedCard } from '../types/domain'

export function ToolsIndexPage() {
  useEffect(() => {
    document.title = 'ツール一覧｜ふるよに徹底攻略（よに徹）'
  }, [])

  return (
    <Layout breadcrumbs={[{ label: 'ツール一覧' }]}>
      <section className="panel">
        <h1>対戦・構築支援ツール一覧</h1>
        <div className="grid-2 mt-md">
          <div className="panel feature-box">
            <h2>対戦中早見表 /quick/</h2>
            <p>相手2柱の対応札・有効条件・無効化手段・大型切札を1画面で素早く確認できます。</p>
            <AppLink to="/quick/" className="btn btn-primary btn-sm">
              開く
            </AppLink>
          </div>
          <div className="panel feature-box">
            <h2>眼前構築シミュレータ</h2>
            <p>2柱（または三柱）から通常7・切札3を選定。対面バリエーション管理・URL共有・PNG画像出力対応。</p>
            <AppLink to="/tool/simulator/" className="btn btn-primary btn-sm">
              開く
            </AppLink>
          </div>
          <div className="panel feature-box">
            <h2>三柱選出シミュレータ（三拾一捨）</h2>
            <p>3柱から1柱を宿し（除外）て2柱を選ぶ三拾一捨の選出練習ができます。</p>
            <AppLink to="/tool/tri/" className="btn btn-primary btn-sm">
              開く
            </AppLink>
          </div>
          <div className="panel feature-box">
            <h2>攻撃の通り判定</h2>
            <p>任意の攻撃カード・間合・対応札・距離拡大の有無を指定して命中/不発を判定します。</p>
            <AppLink to="/tool/attack-check/" className="btn btn-primary btn-sm">
              開く
            </AppLink>
          </div>
          <div className="panel feature-box">
            <h2>ランダムメガミ抽選</h2>
            <p>選択中フォーマットのプールから重複なしで2柱または3柱をランダム抽出します。</p>
            <AppLink to="/tool/random/" className="btn btn-primary btn-sm">
              開く
            </AppLink>
          </div>
        </div>
      </section>
    </Layout>
  )
}

export function SimulatorPage() {
  const {
    catalog,
    format,
    seasonCode,
    resolvedCards,
    setSimulatorHandoff,
  } = useApp()
  const { params } = useRouter()

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])

  const [self1, setSelf1] = useState(params.get('s1') ?? availableVariants[0]?.slug ?? 'yurina')
  const [self2, setSelf2] = useState(params.get('s2') ?? availableVariants[2]?.slug ?? 'saine')
  const [self3, setSelf3] = useState(params.get('s3') ?? '')
  const [opp1, setOpp1] = useState(params.get('o1') ?? '')
  const [opp2, setOpp2] = useState(params.get('o2') ?? '')

  const [variations, setVariations] = useState<MatchupVariation[]>(() => {
    const nParam = params.get('n')
    const tParam = params.get('t')
    return [
      {
        id: 'base',
        label: '基本構築',
        deck: {
          normals: nParam ? nParam.split(',').filter(Boolean).slice(0, 7) : [],
          trumps: tParam ? tParam.split(',').filter(Boolean).slice(0, 3) : [],
        },
      },
    ]
  })
  const [activeVarId, setActiveVarId] = useState('base')
  const [newVarLabel, setNewVarLabel] = useState('')
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [pngUrl, setPngUrl] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    document.title = '眼前構築シミュレータ｜ふるよに徹底攻略（よに徹）'
  }, [])

  const activeVar = variations.find((v) => v.id === activeVarId) ?? variations[0]
  const currentDeck: DeckSelection = activeVar.deck

  const selfPoolSlugs = useMemo(() => [self1, self2, self3].filter(Boolean), [self1, self2, self3])
  const poolCards = useMemo(
    () => resolvedCards.filter((c) => selfPoolSlugs.includes(c.variant.slug)),
    [resolvedCards, selfPoolSlugs]
  )
  const normalPool = useMemo(() => poolCards.filter((c) => c.card.kind === 'normal'), [poolCards])
  const trumpPool = useMemo(() => poolCards.filter((c) => c.card.kind === 'trump'), [poolCards])

  // URL共有同期
  useEffect(() => {
    const p = new URLSearchParams()
    if (self1) p.set('s1', self1)
    if (self2) p.set('s2', self2)
    if (self3) p.set('s3', self3)
    if (opp1) p.set('o1', opp1)
    if (opp2) p.set('o2', opp2)
    if (currentDeck.normals.length > 0) p.set('n', currentDeck.normals.join(','))
    if (currentDeck.trumps.length > 0) p.set('t', currentDeck.trumps.join(','))
    const nextUrl = `/tool/simulator/?${p.toString()}`
    if (window.location.pathname + window.location.search !== nextUrl) {
      navigate(nextUrl, { replace: true })
    }
  }, [self1, self2, self3, opp1, opp2, currentDeck])

  const updateDeck = (nextDeck: DeckSelection) => {
    setVariations((prev) =>
      prev.map((v) => (v.id === activeVar.id ? { ...v, deck: nextDeck } : v))
    )
  }

  const toggleCard = (card: ResolvedCard) => {
    if (card.isBanned) return
    if (card.card.kind === 'normal') {
      const exists = currentDeck.normals.includes(card.card.slug)
      if (exists) {
        updateDeck({
          ...currentDeck,
          normals: currentDeck.normals.filter((s) => s !== card.card.slug),
        })
      } else if (currentDeck.normals.length < 7) {
        updateDeck({ ...currentDeck, normals: [...currentDeck.normals, card.card.slug] })
      }
    } else {
      const exists = currentDeck.trumps.includes(card.card.slug)
      if (exists) {
        updateDeck({
          ...currentDeck,
          trumps: currentDeck.trumps.filter((s) => s !== card.card.slug),
        })
      } else if (currentDeck.trumps.length < 3) {
        updateDeck({ ...currentDeck, trumps: [...currentDeck.trumps, card.card.slug] })
      }
    }
  }

  const addVariation = () => {
    const label = newVarLabel.trim() || `対面案 ${variations.length + 1}`
    const id = `v-${Date.now()}`
    setVariations((prev) => [
      ...prev,
      {
        id,
        label,
        deck: { normals: [...currentDeck.normals], trumps: [...currentDeck.trumps] },
      },
    ])
    setActiveVarId(id)
    setNewVarLabel('')
  }

  const labelFor = (vSlug: string) => {
    const v = catalog.variants.find((x) => x.slug === vSlug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    if (!v || !m) return vSlug
    return v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`
  }

  const copyShareUrl = () => {
    const url = new URL(window.location.href)
    url.searchParams.set('fmt', format)
    navigator.clipboard?.writeText(url.toString())
    setCopiedUrl(true)
    setTimeout(() => setCopiedUrl(false), 2000)
  }

  const generateDeckPng = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const width = 900
    const height = 560
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, width, height)

    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = 3
    ctx.strokeRect(14, 14, width - 28, height - 28)

    const seasonName = catalog.seasons.find((s) => s.code === seasonCode)?.name ?? seasonCode
    const pairTitle = selfPoolSlugs.map(labelFor).join(' × ')

    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 24px sans-serif'
    ctx.fillText(`眼前構築レシピ：${pairTitle}`, 34, 58)

    ctx.fillStyle = '#94a3b8'
    ctx.font = '15px sans-serif'
    ctx.fillText(
      `フォーマット：${formatLabel(format)} ／ シーズン：${seasonName} ／ パターン：${activeVar.label}`,
      34,
      86
    )

    // 通常札7枚
    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText(`通常札 (${currentDeck.normals.length}/7)`, 34, 132)

    ctx.fillStyle = '#e2e8f0'
    ctx.font = '16px sans-serif'
    currentDeck.normals.forEach((slug, idx) => {
      const c = poolCards.find((x) => x.card.slug === slug)
      const y = 166 + idx * 38
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(34, y - 22, 400, 30)
      ctx.fillStyle = '#e2e8f0'
      ctx.fillText(
        `${idx + 1}. ${c?.card.name ?? slug} (${c?.megami.name ?? ''}) [${c ? formatRange(c.version) : '-'}]`,
        44,
        y - 2
      )
    })

    // 切札3枚
    ctx.fillStyle = '#f59e0b'
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText(`切札 (${currentDeck.trumps.length}/3)`, 466, 132)

    currentDeck.trumps.forEach((slug, idx) => {
      const c = poolCards.find((x) => x.card.slug === slug)
      const y = 166 + idx * 46
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(466, y - 22, 400, 36)
      ctx.fillStyle = '#fde68a'
      ctx.font = 'bold 16px sans-serif'
      ctx.fillText(
        `${idx + 1}. ${c?.card.name ?? slug} (${c?.megami.name ?? ''}) [消費${c?.version.flareCost ?? '-'}]`,
        476,
        y + 2
      )
    })

    // 設計書8章：クレジット2点セット＋サイト名焼き込み必須
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(24, height - 92, width - 48, 66)
    ctx.fillStyle = '#cbd5e1'
    ctx.font = '13px sans-serif'
    ctx.fillText(
      'ふるよに徹底攻略（よに徹・非公式ファンサイト）｜『桜降る代に決闘を』 https://furuyoni.sekiseiro.com/',
      36,
      height - 62
    )
    ctx.fillText(
      'ふるよに再演コモンズ / BakaFire, TOKIAME (https://furuyoni.sekiseiro.com/re/add-contents/commons/)',
      36,
      height - 40
    )

    setPngUrl(canvas.toDataURL('image/png'))
  }

  const sendToPost = () => {
    setSimulatorHandoff({
      format,
      seasonCode,
      selfVariants: selfPoolSlugs,
      opponentVariants: [opp1, opp2].filter(Boolean),
      deck: currentDeck,
      variations,
    })
    navigate('/build/new')
  }

  return (
    <Layout breadcrumbs={[{ label: 'ツール', to: '/tool/' }, { label: '眼前構築シミュレータ' }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>眼前構築シミュレータ（{formatLabel(format)}）</h1>
            <p className="muted">
              22枚（または三柱33枚）から通常7＋切札3を選定できます。公開前サポート相談前提のクレジット焼き込みPNG出力にも対応。
            </p>
          </div>
          <div className="inline-actions">
            <button type="button" className="btn btn-sm" onClick={copyShareUrl}>
              {copiedUrl ? '共有URLコピー完了' : '共有URLコピー'}
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={generateDeckPng}>
              構築PNG画像を生成
            </button>
            <button type="button" className="btn btn-sm" onClick={sendToPost}>
              このまま投稿を作成 →
            </button>
          </div>
        </div>

        <div className="filter-grid">
          <label>
            自メガミ 1柱目
            <select value={self1} onChange={(e) => setSelf1(e.target.value)}>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            自メガミ 2柱目
            <select value={self2} onChange={(e) => setSelf2(e.target.value)}>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            自メガミ 3柱目（三柱用・任意）
            <select value={self3} onChange={(e) => setSelf3(e.target.value)}>
              <option value="">なし（2柱22枚）</option>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            相手メガミ 1柱目（任意）
            <select value={opp1} onChange={(e) => setOpp1(e.target.value)}>
              <option value="">指定なし</option>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            相手メガミ 2柱目（任意）
            <select value={opp2} onChange={(e) => setOpp2(e.target.value)}>
              <option value="">指定なし</option>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* 選択枠ステータスバー（常時表示） */}
        <div className="sim-status-bar mt-md">
          <span className={`slot-counter ${currentDeck.normals.length === 7 ? 'full' : ''}`}>
            通常札：<strong>{currentDeck.normals.length} / 7</strong>
          </span>
          <span className={`slot-counter ${currentDeck.trumps.length === 3 ? 'full' : ''}`}>
            切札：<strong>{currentDeck.trumps.length} / 3</strong>
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => updateDeck({ normals: [], trumps: [] })}
          >
            選択クリア
          </button>
          {opp1 && (
            <AppLink to={`/quick/?o1=${opp1}${opp2 ? `&o2=${opp2}` : ''}&s1=${self1}&s2=${self2}`}>
              この対面を早見表で見る →
            </AppLink>
          )}
        </div>

        {/* 対面バリエーションタブ */}
        <div className="subtab-bar mt-sm">
          <div className="tab-group">
            <span className="tab-label">対面バリエーション：</span>
            {variations.map((v) => (
              <button
                key={v.id}
                type="button"
                className={`tab-btn ${v.id === activeVar.id ? 'active' : ''}`}
                onClick={() => setActiveVarId(v.id)}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="inline-actions">
            <input
              type="text"
              value={newVarLabel}
              onChange={(e) => setNewVarLabel(e.target.value)}
              placeholder="例：対 遠距離"
              className="input-compact"
            />
            <button type="button" className="btn btn-sm" onClick={addVariation}>
              + バリエーション追加
            </button>
          </div>
        </div>
      </section>

      {/* カード選択テーブル（通常14 / 切札8） */}
      <section className="grid-2">
        <div className="panel">
          <h2>通常札プール（{normalPool.length}枚から7枚選択）</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>選択</th>
                  <th>カード名</th>
                  <th>間合</th>
                  <th>ダメ</th>
                </tr>
              </thead>
              <tbody>
                {normalPool.map((c) => {
                  const selected = currentDeck.normals.includes(c.card.slug)
                  return (
                    <tr
                      key={c.card.slug}
                      className={selected ? 'row-selected' : ''}
                      onClick={() => toggleCard(c)}
                      style={{ cursor: c.isBanned ? 'not-allowed' : 'pointer' }}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={c.isBanned}
                          onChange={() => {}}
                          aria-label={`${c.card.name}を選択`}
                        />
                      </td>
                      <td>
                        <strong>{c.card.name}</strong>{' '}
                        <small className="muted">({c.megami.name})</small>
                        {c.isBanned && <span className="mini-tag ban-tag">禁止</span>}
                      </td>
                      <td className="mono">{formatRange(c.version)}</td>
                      <td className="mono">{formatDamage(c.version)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <h2>切札プール（{trumpPool.length}枚から3枚選択）</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>選択</th>
                  <th>カード名</th>
                  <th>消費</th>
                  <th>間合 / ダメ</th>
                </tr>
              </thead>
              <tbody>
                {trumpPool.map((c) => {
                  const selected = currentDeck.trumps.includes(c.card.slug)
                  return (
                    <tr
                      key={c.card.slug}
                      className={selected ? 'row-selected' : ''}
                      onClick={() => toggleCard(c)}
                      style={{ cursor: c.isBanned ? 'not-allowed' : 'pointer' }}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={c.isBanned}
                          onChange={() => {}}
                          aria-label={`${c.card.name}を選択`}
                        />
                      </td>
                      <td>
                        <strong>{c.card.name}</strong>{' '}
                        <small className="muted">({c.megami.name})</small>
                        {c.isBanned && <span className="mini-tag ban-tag">禁止</span>}
                      </td>
                      <td className="mono">{c.version.flareCost ?? '-'}</td>
                      <td className="mono">
                        {formatRange(c.version)} / {formatDamage(c.version)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* PNG出力プレビュー */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
      {pngUrl && (
        <section className="panel">
          <div className="panel-header">
            <h2>生成された構築画像（PNG）</h2>
            <a href={pngUrl} download={`yonitetsu-deck-${self1}-${self2}.png`} className="btn btn-sm btn-primary">
              PNGをダウンロード
            </a>
          </div>
          <p className="muted">
            設計書8章に基づき、原作表記およびコモンズクレジット2点セットを画像内に焼き込んで出力しています。
          </p>
          <img src={pngUrl} alt="眼前構築レシピ画像" className="generated-png-preview" />
        </section>
      )}
    </Layout>
  )
}

export function TriSelectPage() {
  const { catalog, format, seasonCode } = useApp()
  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])

  const [selfThree, setSelfThree] = useState<string[]>([
    availableVariants[0]?.slug ?? 'yurina',
    availableVariants[2]?.slug ?? 'saine',
    availableVariants[4]?.slug ?? 'tokoyo',
  ])
  const [oppThree, setOppThree] = useState<string[]>([
    availableVariants[3]?.slug ?? 'himika',
    availableVariants[5]?.slug ?? 'oboro',
    availableVariants[6]?.slug ?? 'hagane',
  ])
  const [bannedSelf, setBannedSelf] = useState<string>('')
  const [bannedOpp, setBannedOpp] = useState<string>('')

  useEffect(() => {
    document.title = '三柱選出シミュレータ（三拾一捨）｜ふるよに徹底攻略'
  }, [])

  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? (v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`) : slug
  }

  const finalSelf = selfThree.filter((s) => s !== bannedSelf)
  const finalOpp = oppThree.filter((s) => s !== bannedOpp)

  return (
    <Layout breadcrumbs={[{ label: 'ツール', to: '/tool/' }, { label: '三柱選出シミュレータ' }]}>
      <section className="panel">
        <h1>三柱選出シミュレータ（三拾一捨練習）</h1>
        <p className="muted">お互いの三柱を選び、1柱ずつ除外（宿し）して残る2柱の組み合わせを確認できます。</p>

        <div className="grid-2 mt-md">
          <div className="panel">
            <h2>自分の三柱（相手が1柱BANする候補）</h2>
            {selfThree.map((slug, idx) => (
              <div key={idx} className="tri-row">
                <select
                  value={slug}
                  onChange={(e) => {
                    const next = [...selfThree]
                    next[idx] = e.target.value
                    setSelfThree(next)
                    if (bannedSelf === slug) setBannedSelf('')
                  }}
                >
                  {availableVariants.map((v) => (
                    <option key={v.slug} value={v.slug}>
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`btn btn-sm ${bannedSelf === slug ? 'btn-danger' : ''}`}
                  onClick={() => setBannedSelf(bannedSelf === slug ? '' : slug)}
                >
                  {bannedSelf === slug ? '除外中（解除）' : 'この1柱を除外'}
                </button>
              </div>
            ))}
          </div>

          <div className="panel">
            <h2>相手の三柱（自分が1柱BANする候補）</h2>
            {oppThree.map((slug, idx) => (
              <div key={idx} className="tri-row">
                <select
                  value={slug}
                  onChange={(e) => {
                    const next = [...oppThree]
                    next[idx] = e.target.value
                    setOppThree(next)
                    if (bannedOpp === slug) setBannedOpp('')
                  }}
                >
                  {availableVariants.map((v) => (
                    <option key={v.slug} value={v.slug}>
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`btn btn-sm ${bannedOpp === slug ? 'btn-danger' : ''}`}
                  onClick={() => setBannedOpp(bannedOpp === slug ? '' : slug)}
                >
                  {bannedOpp === slug ? '除外中（解除）' : 'この1柱を除外'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="conclusion-box mt-md">
          <strong>選出結果：</strong> 自分：{finalSelf.map(labelFor).join(' × ')} ／ 相手：
          {finalOpp.map(labelFor).join(' × ')}
          {finalSelf.length === 2 && finalOpp.length === 2 && (
            <div className="inline-actions mt-sm">
              <AppLink
                to={`/tool/simulator/?s1=${finalSelf[0]}&s2=${finalSelf[1]}&o1=${finalOpp[0]}&o2=${finalOpp[1]}`}
                className="btn btn-sm btn-primary"
              >
                この対面で眼前構築へ →
              </AppLink>
              <AppLink
                to={`/quick/?o1=${finalOpp[0]}&o2=${finalOpp[1]}&s1=${finalSelf[0]}&s2=${finalSelf[1]}`}
                className="btn btn-sm"
              >
                この対面を早見表で見る →
              </AppLink>
            </div>
          )}
        </div>
      </section>
    </Layout>
  )
}

export function AttackCheckPage() {
  const { catalog, resolvedCards } = useApp()
  const { params } = useRouter()

  const attacks = useMemo(
    () => resolvedCards.filter((c) => c.version.cardType === 'attack'),
    [resolvedCards]
  )
  const reactions = useMemo(
    () =>
      resolvedCards.filter(
        (c) =>
          c.version.subtypes.includes('reaction') ||
          c.tags.some((t) =>
            ['negate_attack', 'shift_range', 'reduce_damage'].includes(t.tagCode)
          )
      ),
    [resolvedCards]
  )

  const [attackSlug, setAttackSlug] = useState(params.get('c') ?? 'tsukikage-otoshi')
  const [reactionSlug, setReactionSlug] = useState(reactions[0]?.card.slug ?? 'backstep')
  const [currentRange, setCurrentRange] = useState(4)
  const [expandFar, setExpandFar] = useState(0)
  const [expandNear, setExpandNear] = useState(0)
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
    document.title = '攻撃の通り判定｜ふるよに徹底攻略（よに徹）'
  }, [])

  const attackCard = attacks.find((a) => a.card.slug === attackSlug) ?? attacks[0]
  const reactionCard = reactions.find((r) => r.card.slug === reactionSlug) ?? reactions[0]

  const judgment = useMemo(() => {
    if (!attackCard || !reactionCard) return { headline: '-', detail: '' }
    const cells = computeRangeMap(
      attackCard.version.rangeMin,
      attackCard.version.rangeMax,
      expandFar,
      expandNear
    )
    const cell = cells.find((c) => c.range === currentRange)
    if (!cell || cell.status === 'out') {
      return {
        headline: '攻撃側が適正間合外（そもそも攻撃を打てません）',
        detail: `指定間合 ${currentRange} は適正間合（距離拡大込み）に含まれていません。`,
      }
    }

    const counters = generateAttackCounters(catalog, attackCard, [reactionCard], {
      rangeExpandFar: expandFar,
      rangeExpandNear: expandNear,
    })
    if (counters.unblockable) {
      return {
        headline: '攻撃命中（対応不可）',
        detail: 'この攻撃は《対応不可》のため、対応札は使用できません。',
      }
    }

    const playCheck = evaluateBoardState(reactionCard, { ...board, currentRange })
    if (!playCheck.playable) {
      return {
        headline: '対応不可（条件未達のため攻撃が通ります）',
        detail: playCheck.reasons.join(' / '),
      }
    }

    const matched = counters.rows[0]
    if (!matched) {
      return {
        headline: '回避・無効化不可（攻撃が通ります）',
        detail: `${reactionCard.card.name} ではこの位置・距離拡大込みの適正間合から回避できません。`,
      }
    }

    if (matched.outcomeType === 'evade') {
      const shiftTag = reactionCard.tags.find((t) => t.tagCode === 'shift_range')
      const dir = String(shiftTag?.params.direction ?? 'away')
      const width = Number(shiftTag?.params.width ?? 1)
      const expMin = Math.max(0, (attackCard.version.rangeMin ?? 0) - expandNear)
      const expMax = Math.min(10, (attackCard.version.rangeMax ?? 10) + expandFar)
      const movedAway = Math.min(10, currentRange + width)
      const movedToward = Math.max(0, currentRange - width)
      const awayMiss = (dir === 'away' || dir === 'both') && (movedAway < expMin || movedAway > expMax)
      const towardMiss =
        (dir === 'toward' || dir === 'both') && (movedToward < expMin || movedToward > expMax)

      if (awayMiss || towardMiss) {
        return {
          headline: '対応で回避成功（攻撃不発）',
          detail: `間合${currentRange}から${awayMiss ? `離脱(${movedAway})` : `接近(${movedToward})`}で適正間合（${expMin}〜${expMax}）の外に出ます。`,
        }
      }
      return {
        headline: '対応しても回避不可（攻撃が命中）',
        detail: `間合${currentRange}から移動しても適正間合（${expMin}〜${expMax}）内に留まります。`,
      }
    }

    return {
      headline: `対応成立：${matched.resultText}`,
      detail: `有効条件（${matched.conditionsText}）を満たしています。`,
    }
  }, [catalog, attackCard, reactionCard, currentRange, expandFar, expandNear, board])

  return (
    <Layout breadcrumbs={[{ label: 'ツール', to: '/tool/' }, { label: '攻撃の通り判定' }]}>
      <section className="panel">
        <h1>攻撃の通り判定シミュレータ</h1>
        <p className="muted">攻撃カード・現在間合・距離拡大・相手の対応札を指定して結果を即判定します。</p>

        <div className="filter-grid mt-md">
          <label>
            攻撃カード
            <select value={attackSlug} onChange={(e) => setAttackSlug(e.target.value)}>
              {attacks.map((a) => (
                <option key={a.card.slug} value={a.card.slug}>
                  {a.card.name}（{a.megami.name} / 間合{formatRange(a.version)} / {formatDamage(a.version)}）
                </option>
              ))}
            </select>
          </label>
          <label>
            相手の対応札
            <select value={reactionSlug} onChange={(e) => setReactionSlug(e.target.value)}>
              {reactions.map((r) => (
                <option key={r.card.slug} value={r.card.slug}>
                  {r.card.name}（{r.megami.name}）
                </option>
              ))}
            </select>
          </label>
          <label>
            現在間合 (0〜10)
            <input
              type="number"
              min={0}
              max={10}
              value={currentRange}
              onChange={(e) => setCurrentRange(Number(e.target.value))}
            />
          </label>
          <label>
            相手オーラ（八相判定用）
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
        </div>

        <div className="inline-actions mt-sm">
          <label className="inline-check">
            <input
              type="checkbox"
              checked={expandFar === 1}
              onChange={(e) => setExpandFar(e.target.checked ? 1 : 0)}
            />
            距離拡大（遠+1）あり（例：体捌き）
          </label>
          <label className="inline-check">
            <input
              type="checkbox"
              checked={expandNear === 1}
              onChange={(e) => setExpandNear(e.target.checked ? 1 : 0)}
            />
            距離拡大（近+1）あり
          </label>
        </div>

        <div className="conclusion-box mt-md">
          <strong>判定結果：{judgment.headline}</strong>
          <p>{judgment.detail}</p>
        </div>
      </section>
    </Layout>
  )
}

export function RandomMegamiPage() {
  const { catalog, format, seasonCode } = useApp()
  const [count, setCount] = useState<2 | 3>(2)
  const [picked, setPicked] = useState<string[]>([])

  useEffect(() => {
    document.title = 'ランダムメガミ抽選｜ふるよに徹底攻略（よに徹）'
  }, [])

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])

  const roll = () => {
    const pool = [...availableVariants]
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    setPicked(pool.slice(0, count).map((v) => v.slug))
  }

  return (
    <Layout breadcrumbs={[{ label: 'ツール', to: '/tool/' }, { label: 'ランダムメガミ抽選' }]}>
      <section className="panel">
        <h1>ランダムメガミ抽選（{formatLabel(format)}）</h1>
        <p className="muted">現在のフォーマットで使用可能なメガミから重複なしで抽選します。</p>

        <div className="inline-actions mt-md">
          <label className="inline-check">
            <input type="radio" checked={count === 2} onChange={() => setCount(2)} />
            2柱（双掌繚乱）
          </label>
          <label className="inline-check">
            <input type="radio" checked={count === 3} onChange={() => setCount(3)} />
            3柱（三拾一捨）
          </label>
          <button type="button" className="btn btn-primary" onClick={roll}>
            抽選する
          </button>
        </div>

        {picked.length > 0 && (
          <div className="conclusion-box mt-md">
            <strong>抽選結果：</strong>
            <ul>
              {picked.map((slug) => {
                const v = availableVariants.find((x) => x.slug === slug)
                const m = v ? megamiMap.get(v.megamiSlug) : undefined
                return (
                  <li key={slug}>
                    <AppLink to={`/megami/${slug}`} className="strong-link">
                      {m?.name}
                      {v && v.variantType !== 'origin' ? `（${v.title}）` : ''}
                    </AppLink>
                  </li>
                )
              })}
            </ul>
            {picked.length >= 2 && (
              <div className="inline-actions mt-sm">
                <AppLink
                  to={`/tool/simulator/?s1=${picked[0]}&s2=${picked[1]}${picked[2] ? `&s3=${picked[2]}` : ''}`}
                  className="btn btn-sm btn-primary"
                >
                  この組み合わせでシミュレータを開く
                </AppLink>
              </div>
            )}
          </div>
        )}
      </section>
    </Layout>
  )
}

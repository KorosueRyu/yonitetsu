import { useEffect, useMemo, useRef, useState } from 'react'
import { Layout } from '../components/Layout'
import { useApp } from '../context/AppContext'
import {
  formatDamage,
  formatLabel,
  formatRange,
  isVariantAvailable,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type { DeckSelection, MatchupVariation, ResolvedCard } from '../types/domain'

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
    <Layout breadcrumbs={[{ label: '眼前構築シミュレータ' }]}>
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
                  <th>ダメージ</th>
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
                          onChange={() => { }}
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
                  <th>間合 / ダメージ</th>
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
                          onChange={() => { }}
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

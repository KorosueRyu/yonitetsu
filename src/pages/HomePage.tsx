import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { NEWS_ITEMS } from '../data/communitySeed'
import { useApp } from '../context/AppContext'
import { formatDamage, formatLabel, formatRange, isVariantAvailable } from '../engine/counterEngine'
import { AppLink, navigate } from '../router'

export function HomePage() {
  const { catalog, format, seasonCode, resolvedCards, posts } = useApp()
  const [mode, setMode] = useState<'card' | 'megami' | 'build'>('card')
  const [query, setQuery] = useState('')

  useEffect(() => {
    document.title = 'ふるよに徹底攻略（よに徹）｜桜降る代に決闘を 非公式攻略図鑑'
  }, [])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )

  const liveHits = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return { cards: [], variants: [], posts: [] }
    return {
      cards: resolvedCards
        .filter(
          (c) =>
            c.card.name.toLowerCase().includes(q) ||
            (c.card.reading ?? '').toLowerCase().includes(q) ||
            c.megami.name.toLowerCase().includes(q)
        )
        .slice(0, 6),
      variants: availableVariants
        .filter((v) => {
          const m = megamiMap.get(v.megamiSlug)
          return (
            m?.name.toLowerCase().includes(q) ||
            (v.title ?? '').toLowerCase().includes(q) ||
            (v.weapon ?? '').toLowerCase().includes(q)
          )
        })
        .slice(0, 6),
      posts: posts
        .filter(
          (p) =>
            p.format === format &&
            (p.title.toLowerCase().includes(q) || p.body.toLowerCase().includes(q))
        )
        .slice(0, 4),
    }
  }, [query, resolvedCards, availableVariants, megamiMap, posts, format])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    if (mode === 'card') {
      navigate(q ? `/card/?q=${encodeURIComponent(q)}` : '/card/')
    } else if (mode === 'megami') {
      navigate(q ? `/megami/?q=${encodeURIComponent(q)}` : '/megami/')
    } else {
      navigate(q ? `/build/?q=${encodeURIComponent(q)}` : '/build/')
    }
  }

  const featuredCards = [
    'tsukikage-otoshi',
    'kuon-no-hana',
    'mikiri',
    'kanenarashi',
    'taisabaki',
    'yudou',
  ]
    .map((slug) => resolvedCards.find((c) => c.card.slug === slug))
    .filter((c): c is NonNullable<typeof c> => Boolean(c))

  const featuredPosts = posts.filter((p) => p.format === format).slice(0, 4)

  return (
    <Layout>
      {/* 最上部 検索ヒーロー（ポケ徹風の簡潔・実用中心） */}
      <section className="panel hero-search-panel">
        <div className="hero-head">
          <h1>ふるよに徹底攻略（よに徹）</h1>
          <p className="muted">
            『桜降る代に決闘を』のカード対策・対応表自動生成・眼前構築シミュレータ・対戦中早見表（現在表示：
            <strong>{formatLabel(format)}</strong>）
          </p>
        </div>

        <div className="search-mode-tabs" role="tablist" aria-label="検索対象切替">
          <button
            type="button"
            className={`tab-btn ${mode === 'card' ? 'active' : ''}`}
            onClick={() => setMode('card')}
          >
            カード図鑑
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'megami' ? 'active' : ''}`}
            onClick={() => setMode('megami')}
          >
            メガミ図鑑
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'build' ? 'active' : ''}`}
            onClick={() => setMode('build')}
          >
            構築・対策投稿
          </button>
        </div>

        <form className="hero-search-form" onSubmit={handleSubmit}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="困ったカード名・メガミ名で検索（例：月影落、久遠ノ花、見切り、ユリナ）"
            aria-label="困ったカード名・メガミ名で検索"
          />
          <button type="submit" className="btn btn-primary">
            検索する
          </button>
        </form>

        {query.trim() !== '' && (
          <div className="live-search-box">
            {mode === 'card' && (
              <div>
                <strong>カード候補：</strong>
                {liveHits.cards.length === 0 ? (
                  <span className="muted">該当なし</span>
                ) : (
                  <ul className="inline-hit-list">
                    {liveHits.cards.map((c) => (
                      <li key={c.card.slug}>
                        <AppLink to={`/card/${c.card.slug}`}>
                          {c.card.name}（{c.megami.name} / {formatRange(c.version)} / {formatDamage(c.version)}）
                        </AppLink>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {mode === 'megami' && (
              <div>
                <strong>メガミ候補：</strong>
                {liveHits.variants.length === 0 ? (
                  <span className="muted">該当なし</span>
                ) : (
                  <ul className="inline-hit-list">
                    {liveHits.variants.map((v) => {
                      const m = megamiMap.get(v.megamiSlug)
                      return (
                        <li key={v.slug}>
                          <AppLink to={`/megami/${v.slug}`}>
                            {m?.name}
                            {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                          </AppLink>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
            {mode === 'build' && (
              <div>
                <strong>投稿候補：</strong>
                {liveHits.posts.length === 0 ? (
                  <span className="muted">該当なし</span>
                ) : (
                  <ul className="inline-hit-list">
                    {liveHits.posts.map((p) => (
                      <li key={p.id}>
                        <AppLink to={`/build/${p.id}`}>{p.title}</AppLink>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        <div className="quick-chip-row">
          <span className="muted">よく検索される対策：</span>
          <AppLink to="/card/tsukikage-otoshi" className="chip-link">
            月影落
          </AppLink>
          <AppLink to="/card/kuon-no-hana" className="chip-link">
            久遠ノ花
          </AppLink>
          <AppLink to="/card/mikiri" className="chip-link">
            見切り
          </AppLink>
          <AppLink to="/megami/yurina" className="chip-link">
            ユリナ
          </AppLink>
          <AppLink to="/megami/tokoyo" className="chip-link">
            トコヨ
          </AppLink>
          <AppLink to="/card/" className="chip-link accent">
            適正間合・効果で詳細検索 →
          </AppLink>
        </div>
      </section>

      {/* 目玉ツール導線 */}
      <section className="grid-2">
        <div className="panel feature-box">
          <div className="panel-header">
            <h2>対戦中早見表 /quick/</h2>
            <span className="mini-tag">スマホ最適化</span>
          </div>
          <p>
            相手の2柱を選ぶだけで、<strong>対応札の有効条件・無効化手段</strong>と<strong>大型切札の数値</strong>を1画面に表示。盤面パラメータ（間合・オーラ・フレア）から「今打てるか」も即判定できます。
          </p>
          <AppLink to="/quick/" className="btn btn-primary btn-sm">
            早見表を開く
          </AppLink>
        </div>

        <div className="panel feature-box">
          <div className="panel-header">
            <h2>眼前構築シミュレータ</h2>
            <span className="mini-tag">目玉機能</span>
          </div>
          <p>
            2柱22枚から通常7＋切札3を選び、対面別バリエーション作成・URL共有・構築PNG画像出力（クレジット焼き込み対応）・構築投稿への連携が可能です。
          </p>
          <AppLink to="/tool/simulator/" className="btn btn-primary btn-sm">
            シミュレータを起動
          </AppLink>
        </div>
      </section>

      {/* ポケ徹風の情報密度高めテーブル群 */}
      <section className="panel">
        <div className="panel-header">
          <h2>対策がよく検索される主要カード（{formatLabel(format)}）</h2>
          <AppLink to="/card/">すべてのカードを見る →</AppLink>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>カード名</th>
                <th>メガミ</th>
                <th>枠</th>
                <th>間合</th>
                <th>ダメージ / 消費</th>
                <th>効果・対策の入口</th>
              </tr>
            </thead>
            <tbody>
              {featuredCards.map((item) => (
                <tr key={item.card.slug}>
                  <td>
                    <AppLink to={`/card/${item.card.slug}`} className="strong-link">
                      {item.card.name}
                    </AppLink>
                  </td>
                  <td>
                    <AppLink to={`/megami/${item.variant.slug}`}>{item.megami.name}</AppLink>
                  </td>
                  <td>
                    <span className={`kind-badge ${item.card.kind}`}>
                      {item.card.kind === 'trump' ? '切札' : '通常'}
                    </span>
                  </td>
                  <td className="mono">{formatRange(item.version)}</td>
                  <td className="mono">
                    {item.version.cardType === 'attack'
                      ? formatDamage(item.version)
                      : item.version.flareCost !== null
                        ? `フレア${item.version.flareCost}`
                        : '-'}
                  </td>
                  <td>{item.version.effectText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h2>注目の投稿（{formatLabel(format)}）</h2>
            <AppLink to="/build/">投稿一覧へ →</AppLink>
          </div>
          {featuredPosts.length === 0 ? (
            <p className="muted">このフォーマットの投稿はまだありません。</p>
          ) : (
            <ul className="compact-list">
              {featuredPosts.map((p) => (
                <li key={p.id}>
                  <span className="mini-tag">{p.postType === 'combo' ? 'コンボレシピ' : 'デッキレシピ'}</span>{' '}
                  <AppLink to={`/build/${p.id}`} className="strong-link">
                    {p.title}
                  </AppLink>
                  <div className="list-meta">
                    {p.authorName} / ★{p.ratingCount} / {p.createdAt}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>更新情報・お知らせ</h2>
            <AppLink to="/news/">一覧へ →</AppLink>
          </div>
          <ul className="compact-list">
            {NEWS_ITEMS.map((n) => (
              <li key={n.id}>
                <span className="mono muted">{n.date}</span>{' '}
                {n.link ? <AppLink to={n.link}>{n.title}</AppLink> : <span>{n.title}</span>}
                <div className="list-meta">{n.summary}</div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>メガミ一覧（{formatLabel(format)} 使用可能プール）</h2>
          <AppLink to="/megami/">絞り込み検索へ →</AppLink>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>メガミ</th>
                <th>象徴武器</th>
                <th>戦術タイプ</th>
                <th>得意間合</th>
                <th>収録</th>
                <th>関連</th>
              </tr>
            </thead>
            <tbody>
              {availableVariants.map((v) => {
                const m = megamiMap.get(v.megamiSlug)
                if (!m) return null
                return (
                  <tr key={v.slug}>
                    <td>
                      <AppLink to={`/megami/${v.slug}`} className="strong-link">
                        {m.name}
                        {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                      </AppLink>
                    </td>
                    <td>{v.weapon ?? '-'}</td>
                    <td>{v.roleLabel ?? '-'}</td>
                    <td className="mono">{v.bestRange ?? '-'}</td>
                    <td>{v.setName ?? '-'}</td>
                    <td>
                      <AppLink to={`/vs/${v.slug}`}>相性</AppLink>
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

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { RechargeInfo, isEmptyAttackEffect } from '../components/RechargeInfo'
import { CompactRangeMap } from '../components/RangeMapBar'
import { NEWS_ITEMS } from '../data/communitySeed'
import { useApp } from '../context/AppContext'
import { computeVariantBestRange, formatDamage, formatLabel, formatMegamiDisplayName, formatRange, isVariantAvailable } from '../engine/counterEngine'
import { AppLink, navigate } from '../router'

export function HomePage() {
  const { catalog, format, seasonCode, resolvedCards, posts, popularItems } = useApp()
  const [mode, setMode] = useState<'card' | 'megami' | 'build'>('card')
  const [query, setQuery] = useState('')

  useEffect(() => {
    document.title = 'ふるよに徹底攻略｜桜降る代に決闘を 非公式攻略図鑑'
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
          <h1>ふるよに徹底攻略</h1>
          <p className="muted">
            『桜降る代に決闘を』のカード対策・対応表自動生成・眼前構築シミュレータ・対戦早見表（現在表示：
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
            placeholder="カード名・メガミ名で検索（例：月影落、久遠ノ花、見切り、ユリナ）"
            aria-label="カード名・メガミ名で検索"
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
                            {m ? formatMegamiDisplayName(m.name, v) : v.slug}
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
          <span className="muted">よく表示される項目：</span>
          {popularItems.map((item) => (
            <AppLink key={`${item.itemType}:${item.slug}`} to={item.to} className="chip-link">
              {item.shortLabel}
            </AppLink>
          ))}
          <AppLink to="/card/" className="chip-link accent">
            適正間合・効果で詳細検索 →
          </AppLink>
        </div>
      </section>

      {/* 目玉ツール導線 */}
      <section className="grid-2">
        <div className="panel feature-box">
          <div className="panel-header">
            <h2>対戦早見表</h2>
          </div>
          <p>
            相手の2柱を選んで、<strong>相手の対応札</strong>と<strong>危険なカード</strong>を一目で確認！
          </p>
          <AppLink to="/quick/" className="btn btn-primary btn-sm">
            早見表を開く
          </AppLink>
        </div>

        <div className="panel feature-box">
          <div className="panel-header">
            <h2>構築作成・眼前構築</h2>
          </div>
          <p>
            2柱22枚から通常7＋切札3を選び、対面別バリエーション作成・URL共有・構築画像出力・公開投稿が可能です。三拾一捨選出の投稿にも対応。
          </p>
          <AppLink to="/build/new" className="btn btn-primary btn-sm">
            構築を作成する
          </AppLink>
        </div>
      </section>

      {/* ポケ徹風の情報密度高めテーブル群 */}
      <section className="panel">
        <div className="panel-header">
          <h2>よく表示されるカード（{formatLabel(format)}）</h2>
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
                <th>効果</th>
              </tr>
            </thead>
            <tbody>
              {featuredCards.map((item) => (
                <tr key={item.card.slug} className={`card-type-${item.version.cardType}`}>
                  <td data-label="カード名">
                    <AppLink to={`/card/${item.card.slug}`} className="strong-link">
                      {item.card.name}
                    </AppLink>
                  </td>
                  <td data-label="メガミ">
                    <AppLink to={`/megami/${item.variant.slug}`}>{item.megami.name}</AppLink>
                  </td>
                  <td data-label="枠">
                    <span className={`kind-badge ${item.card.kind}`}>
                      {item.card.kind === 'trump' ? '切札' : '通常'}
                    </span>
                  </td>
                  <td
                    data-label="間合"
                    className={formatRange(item.version) === '-' ? 'mobile-empty-hide' : undefined}
                  >
                    <CompactRangeMap version={item.version} />
                  </td>
                  <td
                    data-label={
                      item.version.cardType === 'attack'
                        ? 'ダメージ'
                        : item.version.flareCost !== null
                          ? '消費フレア'
                          : 'ダメージ / 消費'
                    }
                    className="mono"
                  >
                    {item.version.cardType === 'attack' ? (
                      formatDamage(item.version)
                    ) : item.version.flareCost !== null ? (
                      <>
                        <span className="desktop-only-inline">フレア</span>
                        {item.version.flareCost}
                      </>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td
                    data-label="効果"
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
                  <span className="mini-tag">{p.postType === 'sanjitsu' ? '三拾一捨' : '構築'}</span>{' '}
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
          <h2>メガミ一覧（{formatLabel(format)}）</h2>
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
                    <td data-label="メガミ">
                      <AppLink to={`/megami/${v.slug}`} className="strong-link megami-cell-link">
                        {v.sdImagePath && (
                          <img src={v.sdImagePath} alt="" className="sd-thumb" loading="lazy" />
                        )}
                        <span>{formatMegamiDisplayName(m.name, v)}</span>
                      </AppLink>
                    </td>
                    <td data-label="象徴武器">{v.weapon ?? '-'}</td>
                    <td data-label="戦術タイプ">{v.roleLabel ?? '-'}</td>
                    <td data-label="得意間合" className="mono">
                      {computeVariantBestRange(catalog, v, format, seasonCode)}
                    </td>
                    <td data-label="収録">{v.setName ?? '-'}</td>
                    <td data-label="関連">
                      <AppLink to={`/build/?v=${v.slug}`}>構築</AppLink>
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

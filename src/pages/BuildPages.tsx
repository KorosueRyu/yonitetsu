import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { useApp } from '../context/AppContext'
import { formatLabel, isVariantAvailable } from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type { PostType } from '../types/domain'

const POST_TYPE_LABELS: Record<PostType, string> = {
  build: '構築型',
  pair: 'ペア解説型',
  counter: '対策型',
  recipe: 'レシピ型',
}

export function BuildListPage() {
  const { catalog, format, seasonCode, posts, user } = useApp()
  const { params } = useRouter()

  const [query, setQuery] = useState(params.get('q') ?? '')
  const [postType, setPostType] = useState<PostType | ''>((params.get('type') as PostType) ?? '')
  const [variantFilter, setVariantFilter] = useState(params.get('v') ?? '')

  useEffect(() => {
    document.title = '投稿・構築（育成論・ペア解説・対策）｜ふるよに徹底攻略'
  }, [])

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? (v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`) : slug
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return posts.filter((p) => {
      if (p.format !== format) return false
      if (postType && p.postType !== postType) return false
      if (variantFilter && !p.selfVariants.includes(variantFilter) && !p.opponentVariants.includes(variantFilter)) {
        return false
      }
      if (q) {
        const hay = `${p.title} ${p.body}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [posts, format, postType, variantFilter, query])

  return (
    <Layout breadcrumbs={[{ label: '投稿・構築' }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>投稿・構築一覧（{formatLabel(format)}）</h1>
            <p className="muted">ペア・三柱の構築考察、ペア解説、対策記事、軽量レシピの投稿一覧です。</p>
          </div>
          <AppLink to="/build/new" className="btn btn-primary btn-sm">
            + 新規投稿を作成 {user ? '' : '（要ログイン）'}
          </AppLink>
        </div>

        <div className="filter-grid">
          <label>
            キーワード
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="タイトル・本文..."
            />
          </label>
          <label>
            投稿種別
            <select value={postType} onChange={(e) => setPostType(e.target.value as PostType | '')}>
              <option value="">すべて</option>
              <option value="build">構築型</option>
              <option value="pair">ペア解説型</option>
              <option value="counter">対策型</option>
              <option value="recipe">レシピ型</option>
            </select>
          </label>
          <label>
            関連メガミ
            <select value={variantFilter} onChange={(e) => setVariantFilter(e.target.value)}>
              <option value="">すべて</option>
              {availableVariants.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="table-wrap mt-md">
          <table className="data-table">
            <thead>
              <tr>
                <th>種別</th>
                <th>タイトル</th>
                <th>対象メガミ</th>
                <th>★</th>
                <th>投稿者</th>
                <th>日付</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    該当する投稿がありません。
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const pairSlug =
                    p.selfVariants.length >= 2
                      ? [...p.selfVariants.slice(0, 2)].sort().join('-')
                      : null
                  return (
                    <tr key={p.id}>
                      <td>
                        <span className="mini-tag">{POST_TYPE_LABELS[p.postType]}</span>
                      </td>
                      <td>
                        <AppLink to={`/build/${p.id}`} className="strong-link">
                          {p.title}
                        </AppLink>
                      </td>
                      <td>
                        {p.selfVariants.map(labelFor).join(' × ')}
                        {pairSlug && (
                          <div>
                            <AppLink to={`/pair/${pairSlug}`} className="small-text">
                              ペア集約を見る →
                            </AppLink>
                          </div>
                        )}
                      </td>
                      <td className="mono">{p.ratingCount}</td>
                      <td>{p.authorName}</td>
                      <td className="mono">{p.createdAt}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  )
}

export function BuildDetailPage({ id }: { id: string }) {
  const {
    catalog,
    posts,
    comments,
    addComment,
    bookmarks,
    toggleBookmark,
    ratedPostIds,
    toggleRating,
    user,
    loginAs,
  } = useApp()

  const [commentBody, setCommentBody] = useState('')
  const post = posts.find((p) => p.id === id)

  useEffect(() => {
    document.title = post ? `${post.title}｜ふるよに徹底攻略` : '投稿が見つかりません｜ふるよに徹底攻略'
  }, [post])

  if (!post) {
    return (
      <Layout breadcrumbs={[{ label: '投稿・構築', to: '/build/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>投稿が見つかりませんでした</h1>
          <AppLink to="/build/">一覧へ戻る</AppLink>
        </section>
      </Layout>
    )
  }

  const cardMap = new Map(catalog.cards.map((c) => [c.slug, c]))
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? (v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`) : slug
  }

  const postComments = comments.filter((c) => c.postId === post.id)
  const isBookmarked = bookmarks.includes(post.id)
  const isRated = ratedPostIds.includes(post.id)
  const pairSlug =
    post.selfVariants.length >= 2 ? [...post.selfVariants.slice(0, 2)].sort().join('-') : null

  const handleComment = (e: FormEvent) => {
    e.preventDefault()
    if (addComment(post.id, commentBody)) {
      setCommentBody('')
    }
  }

  return (
    <Layout breadcrumbs={[{ label: '投稿・構築', to: '/build/' }, { label: post.title }]}>
      <section className="panel">
        <div className="entity-header">
          <div>
            <div className="inline-actions">
              <span className="mini-tag">{POST_TYPE_LABELS[post.postType]}</span>
              <span className="mini-tag">{formatLabel(post.format)}</span>
              <span className="mono muted">{post.seasonCode}</span>
            </div>
            <h1 className="mt-sm">{post.title}</h1>
            <p className="muted">
              投稿者：{post.authorName} ／ 投稿日：{post.createdAt}
              {post.forkedFromId && (
                <>
                  {' ／ '}
                  <AppLink to={`/build/${post.forkedFromId}`}>フォーク元投稿を見る</AppLink>
                </>
              )}
            </p>
          </div>

          <div className="inline-actions">
            <button
              type="button"
              className={`btn btn-sm ${isRated ? 'btn-primary' : ''}`}
              disabled={!user}
              title={user ? '' : '評価するにはログインが必要です'}
              onClick={() => toggleRating(post.id)}
            >
              ★ 評価 ({post.ratingCount})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${isBookmarked ? 'btn-primary' : ''}`}
              disabled={!user}
              title={user ? '' : 'ブックマークするにはログインが必要です'}
              onClick={() => toggleBookmark(post.id)}
            >
              {isBookmarked ? 'ブックマーク済み' : 'ブックマーク'}
            </button>
            <AppLink to={`/build/new?fork=${post.id}`} className="btn btn-sm">
              フォークして改変版を投稿
            </AppLink>
          </div>
        </div>

        <div className="kv-inline mt-sm">
          <strong>対象メガミ：</strong>
          {post.selfVariants.map((s) => (
            <AppLink key={s} to={`/megami/${s}`} className="chip-link">
              {labelFor(s)}
            </AppLink>
          ))}
          {pairSlug && (
            <AppLink to={`/pair/${pairSlug}`} className="chip-link accent">
              このペアの自動集計ページへ →
            </AppLink>
          )}
        </div>
        {post.opponentVariants.length > 0 && (
          <div className="kv-inline mt-sm">
            <strong>想定相手：</strong>
            {post.opponentVariants.map((s) => (
              <AppLink key={s} to={`/megami/${s}`} className="chip-link">
                {labelFor(s)}
              </AppLink>
            ))}
          </div>
        )}
      </section>

      {post.deck && (
        <section className="panel">
          <h2>採用カード（通常{post.deck.normals.length}・切札{post.deck.trumps.length}）</h2>
          <div className="grid-2 mt-sm">
            <div>
              <h3>通常札</h3>
              <ul className="compact-list">
                {post.deck.normals.map((slug) => (
                  <li key={slug}>
                    <AppLink to={`/card/${slug}`}>{cardMap.get(slug)?.name ?? slug}</AppLink>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>切札</h3>
              <ul className="compact-list">
                {post.deck.trumps.map((slug) => (
                  <li key={slug}>
                    <AppLink to={`/card/${slug}`}>{cardMap.get(slug)?.name ?? slug}</AppLink>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {post.variations.length > 0 && (
            <div className="mt-md">
              <h3>対面別バリエーション</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>対面・方針</th>
                      <th>通常札（7枚）</th>
                      <th>切札（3枚）</th>
                    </tr>
                  </thead>
                  <tbody>
                    {post.variations.map((v) => (
                      <tr key={v.id}>
                        <td>{v.label}</td>
                        <td>{v.deck.normals.map((s) => cardMap.get(s)?.name ?? s).join(' / ')}</td>
                        <td>{v.deck.trumps.map((s) => cardMap.get(s)?.name ?? s).join(' / ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="panel">
        <h2>考察・立ち回り解説</h2>
        <div className="prose-body">
          {post.body.split('\n').map((line, idx) => (
            <p key={idx}>{line || '\u00A0'}</p>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>コメント（{postComments.length}件）</h2>
        {postComments.map((c) => (
          <div key={c.id} className="comment-item">
            <div className="comment-meta">
              <strong>{c.authorName}</strong> <span className="mono muted">{c.createdAt}</span>
            </div>
            <p>{c.body}</p>
          </div>
        ))}

        {user ? (
          <form onSubmit={handleComment} className="mt-md">
            <textarea
              rows={3}
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="コメントを入力（アカウント連携済み）..."
              required
            />
            <button type="submit" className="btn btn-primary btn-sm mt-sm">
              コメントを投稿
            </button>
          </form>
        ) : (
          <div className="notice-box info-box mt-md">
            <p>コメントや評価を書き込むにはアカウント連携が必要です（閲覧は自由）。</p>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => loginAs('demo')}>
              デモアカウントでログイン
            </button>
          </div>
        )}
      </section>
    </Layout>
  )
}

export function BuildCreatePage() {
  const {
    catalog,
    format,
    seasonCode,
    resolvedCards,
    posts,
    addPost,
    user,
    loginAs,
    simulatorHandoff,
    setSimulatorHandoff,
  } = useApp()
  const { params } = useRouter()

  const forkSource = params.get('fork') ? posts.find((p) => p.id === params.get('fork')) : undefined

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? (v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`) : slug
  }

  const [postType, setPostType] = useState<PostType>(forkSource?.postType ?? 'build')
  const [title, setTitle] = useState(forkSource ? `${forkSource.title}（改変）` : '')
  const [self1, setSelf1] = useState(
    simulatorHandoff?.selfVariants[0] ?? forkSource?.selfVariants[0] ?? availableVariants[0]?.slug ?? 'yurina'
  )
  const [self2, setSelf2] = useState(
    simulatorHandoff?.selfVariants[1] ?? forkSource?.selfVariants[1] ?? availableVariants[2]?.slug ?? 'saine'
  )
  const [opp1, setOpp1] = useState(
    simulatorHandoff?.opponentVariants[0] ?? forkSource?.opponentVariants[0] ?? ''
  )
  const [normals, setNormals] = useState<string[]>(
    simulatorHandoff?.deck.normals ?? forkSource?.deck?.normals ?? []
  )
  const [trumps, setTrumps] = useState<string[]>(
    simulatorHandoff?.deck.trumps ?? forkSource?.deck?.trumps ?? []
  )
  const [body, setBody] = useState(forkSource?.body ?? '')

  useEffect(() => {
    document.title = '新規投稿作成｜ふるよに徹底攻略（よに徹）'
  }, [])

  const poolCards = useMemo(
    () => resolvedCards.filter((c) => c.variant.slug === self1 || c.variant.slug === self2),
    [resolvedCards, self1, self2]
  )

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const created = addPost({
      postType,
      format,
      seasonCode,
      title,
      body,
      selfVariants: [self1, self2].filter(Boolean),
      opponentVariants: opp1 ? [opp1] : [],
      deck: normals.length > 0 || trumps.length > 0 ? { normals, trumps } : null,
      variations: simulatorHandoff?.variations ?? [],
      forkedFromId: forkSource?.id,
    })
    if (created) {
      setSimulatorHandoff(null)
      navigate(`/build/${created.id}`)
    }
  }

  return (
    <Layout breadcrumbs={[{ label: '投稿・構築', to: '/build/' }, { label: '新規作成' }]}>
      <section className="panel">
        <h1>{forkSource ? 'フォーク投稿を作成' : '新規投稿を作成'}</h1>

        {!user ? (
          <div className="notice-box warn-box mt-md">
            <p>
              設計方針（1.3）により、投稿の書き込みにはアカウント連携が必須です。以下のデモログインで動作確認できます。
            </p>
            <div className="inline-actions mt-sm">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => loginAs('google')}>
                Google連携（デモ）
              </button>
              <button type="button" className="btn btn-sm" onClick={() => loginAs('x')}>
                X連携（デモ）
              </button>
              <button type="button" className="btn btn-sm" onClick={() => loginAs('discord')}>
                Discord連携（デモ）
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-md">
            <div className="filter-grid">
              <label>
                種別
                <select value={postType} onChange={(e) => setPostType(e.target.value as PostType)}>
                  <option value="build">構築型</option>
                  <option value="pair">ペア解説型</option>
                  <option value="counter">対策型</option>
                  <option value="recipe">レシピ型</option>
                </select>
              </label>
              <label>
                メガミ1
                <select value={self1} onChange={(e) => setSelf1(e.target.value)}>
                  {availableVariants.map((v) => (
                    <option key={v.slug} value={v.slug}>
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                メガミ2
                <select value={self2} onChange={(e) => setSelf2(e.target.value)}>
                  {availableVariants.map((v) => (
                    <option key={v.slug} value={v.slug}>
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                想定相手（任意）
                <select value={opp1} onChange={(e) => setOpp1(e.target.value)}>
                  <option value="">なし</option>
                  {availableVariants.map((v) => (
                    <option key={v.slug} value={v.slug}>
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-sm block-label">
              タイトル
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="例：ユリナ×サイネ：間合3-4制圧構築"
              />
            </label>

            <div className="mt-md">
              <strong>採用カード（通常 {normals.length}/7・切札 {trumps.length}/3）</strong>
              <div className="tag-check-grid mt-sm">
                {poolCards.map((c) => {
                  const checked =
                    c.card.kind === 'normal'
                      ? normals.includes(c.card.slug)
                      : trumps.includes(c.card.slug)
                  return (
                    <label key={c.card.slug} className="tag-check-pill">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          if (c.card.kind === 'normal') {
                            setNormals((prev) =>
                              prev.includes(c.card.slug)
                                ? prev.filter((x) => x !== c.card.slug)
                                : prev.length < 7
                                  ? [...prev, c.card.slug]
                                  : prev
                            )
                          } else {
                            setTrumps((prev) =>
                              prev.includes(c.card.slug)
                                ? prev.filter((x) => x !== c.card.slug)
                                : prev.length < 3
                                  ? [...prev, c.card.slug]
                                  : prev
                            )
                          }
                        }}
                      />
                      [{c.card.kind === 'trump' ? '切札' : '通常'}] {c.card.name}
                    </label>
                  )
                })}
              </div>
            </div>

            <label className="mt-md block-label">
              本文（考察・マリガン・立ち回り等）
              <textarea
                rows={7}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                placeholder="勝ち筋、採用理由、対面別の差し替え等を記述..."
              />
            </label>

            <button type="submit" className="btn btn-primary mt-md">
              投稿を公開する
            </button>
          </form>
        )}
      </section>
    </Layout>
  )
}

export function PairAggregatePage({ pairSlug }: { pairSlug: string }) {
  const { catalog, format, posts, vsVotes } = useApp()
  const parts = pairSlug.split('-')
  // variantSlug 自体に '-' を含む場合（yurina-a1 等）に対応するため既知slugからマッチ
  const knownSlugs = catalog.variants.map((v) => v.slug).sort((a, b) => b.length - a.length)
  let slugA = parts[0] ?? ''
  let slugB = parts[1] ?? ''
  for (const a of knownSlugs) {
    if (pairSlug.startsWith(`${a}-`)) {
      const rest = pairSlug.slice(a.length + 1)
      if (knownSlugs.includes(rest)) {
        slugA = a
        slugB = rest
        break
      }
    }
  }

  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? (v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`) : slug
  }

  useEffect(() => {
    document.title = `${labelFor(slugA)}×${labelFor(slugB)} ペア集約｜ふるよに徹底攻略`
  }, [slugA, slugB])

  const pairPosts = posts.filter(
    (p) =>
      p.format === format &&
      p.selfVariants.includes(slugA) &&
      p.selfVariants.includes(slugB)
  )

  const pairCards = catalog.cards.filter((c) => c.variantSlug === slugA || c.variantSlug === slugB)
  const deckPosts = pairPosts.filter((p) => p.deck)

  const vsRecord = vsVotes.find(
    (v) =>
      (v.variantA === slugA && v.variantB === slugB) ||
      (v.variantA === slugB && v.variantB === slugA)
  )

  return (
    <Layout breadcrumbs={[{ label: 'ペア集約' }, { label: `${labelFor(slugA)} × ${labelFor(slugB)}` }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>
              {labelFor(slugA)} × {labelFor(slugB)}（自動集約ページ）
            </h1>
            <p className="muted">
              ペア考察は編集コンテンツにせず、投稿・採用率・相性投票を自動集約して表示します（設計方針 1.3）。
            </p>
          </div>
          <div className="inline-actions">
            <AppLink to={`/tool/simulator/?s1=${slugA}&s2=${slugB}`} className="btn btn-sm btn-primary">
              シミュレータで組む
            </AppLink>
            <AppLink to={`/quick/?o1=${slugA}&o2=${slugB}`} className="btn btn-sm">
              早見表で見る
            </AppLink>
          </div>
        </div>
      </section>

      <section className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h2>このペアの投稿（{pairPosts.length}件）</h2>
            <span className="auto-label">自動集約</span>
          </div>
          {pairPosts.length === 0 ? (
            <p className="muted">このペアの投稿はまだありません。</p>
          ) : (
            <ul className="compact-list">
              {pairPosts.map((p) => (
                <li key={p.id}>
                  <span className="mini-tag">{POST_TYPE_LABELS[p.postType]}</span>{' '}
                  <AppLink to={`/build/${p.id}`} className="strong-link">
                    {p.title}
                  </AppLink>
                  <div className="list-meta">
                    {p.authorName} / ★{p.ratingCount}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>採用カード集計・相性データ</h2>
            <span className="auto-label">自動集計</span>
          </div>
          {vsRecord && (
            <p className="mb-sm">
              <strong>対話・投票データ：</strong> {labelFor(vsRecord.variantA)} 勝 {vsRecord.aWins} / 五分{' '}
              {vsRecord.even} / {labelFor(vsRecord.variantB)} 勝 {vsRecord.bWins}
            </p>
          )}
          {deckPosts.length === 0 ? (
            <p className="muted">採用集計対象のデッキ投稿がまだありません。</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>カード名</th>
                    <th>枠</th>
                    <th>採用数</th>
                    <th>採用率</th>
                  </tr>
                </thead>
                <tbody>
                  {pairCards.map((c) => {
                    const count = deckPosts.filter(
                      (p) => p.deck?.normals.includes(c.slug) || p.deck?.trumps.includes(c.slug)
                    ).length
                    const pct = Math.round((count / deckPosts.length) * 100)
                    return (
                      <tr key={c.slug}>
                        <td>
                          <AppLink to={`/card/${c.slug}`}>{c.name}</AppLink>
                        </td>
                        <td>{c.kind === 'trump' ? '切札' : '通常'}</td>
                        <td className="mono">
                          {count}/{deckPosts.length}
                        </td>
                        <td className="mono">{pct}%</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </Layout>
  )
}

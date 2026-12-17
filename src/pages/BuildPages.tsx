import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { useApp } from '../context/AppContext'
import {
  cardHasVariant,
  formatDamage,
  formatLabel,
  formatMegamiDisplayName,
  formatRange,
  isOriginVariant,
  isVariantAvailable,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type {
  CatalogData,
  DeckSelection,
  MatchupVariation,
  PostType,
  ResolvedCard,
  SanjitsuPairLink,
} from '../types/domain'

export const POST_TYPE_LABELS: Record<PostType, string> = {
  deck: '構築案',
  sanjitsu: '三拾一捨選出',
}

function resolveMegamiDeckPool(
  catalog: CatalogData,
  resolvedCards: ResolvedCard[],
  variantSlug: string
): ResolvedCard[] {
  const v = catalog.variants.find((x) => x.slug === variantSlug)
  if (!v) return []
  const own = resolvedCards.filter((c) => c.variant.slug === v.slug && !c.card.isExtra)
  if (isOriginVariant(v.variantType)) {
    return [...own].sort((a, b) => a.card.slot.localeCompare(b.card.slot, undefined, { numeric: true }))
  }
  const originV = catalog.variants.find(
    (ov) => ov.megamiSlug === v.megamiSlug && isOriginVariant(ov.variantType)
  )
  if (!originV) {
    return [...own].sort((a, b) => a.card.slot.localeCompare(b.card.slot, undefined, { numeric: true }))
  }
  const usedSlots = new Set(own.map((c) => c.card.slot))
  const inherited = resolvedCards.filter(
    (c) => c.variant.slug === originV.slug && !c.card.isExtra && !usedSlots.has(c.card.slot)
  )
  return [...own, ...inherited].sort((a, b) =>
    a.card.slot.localeCompare(b.card.slot, undefined, { numeric: true })
  )
}

function buildSanjitsuPairs(s1: string, s2: string, s3: string): { pairKey: string; variantA: string; variantB: string }[] {
  const unique = [...new Set([s1, s2, s3].filter(Boolean))]
  const pairs: { pairKey: string; variantA: string; variantB: string }[] = []
  for (let i = 0; i < unique.length; i++) {
    for (let j = i + 1; j < unique.length; j++) {
      const [a, b] = [unique[i], unique[j]].sort()
      pairs.push({ pairKey: `${a}--${b}`, variantA: a, variantB: b })
    }
  }
  return pairs
}

export function BuildListPage({ fixedType = 'deck' }: { fixedType?: PostType }) {
  const { catalog, format, seasonCode, resolvedCards, posts, user } = useApp()
  const { params } = useRouter()
  const isSanjitsu = fixedType === 'sanjitsu'

  const [query, setQuery] = useState(params.get('q') ?? '')
  const [self1, setSelf1] = useState(params.get('v') ?? params.get('s1') ?? '')
  const [self2, setSelf2] = useState(params.get('s2') ?? '')
  const [self3, setSelf3] = useState(params.get('s3') ?? '')
  const [opp1, setOpp1] = useState(params.get('o1') ?? '')
  const [opp2, setOpp2] = useState(params.get('o2') ?? '')
  const [opp3, setOpp3] = useState(params.get('o3') ?? '')
  const [selectedCardSlugs, setSelectedCardSlugs] = useState<string[]>([])
  const [selectedStyleTags, setSelectedStyleTags] = useState<string[]>([])

  useEffect(() => {
    document.title = isSanjitsu
      ? '三拾一捨検索｜ふるよに徹底攻略'
      : '構築案検索｜ふるよに徹底攻略'
  }, [isSanjitsu])

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const variantBySlug = useMemo(
    () => new Map(catalog.variants.map((v) => [v.slug, v])),
    [catalog.variants]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const styleTags = useMemo(
    () => catalog.tags.filter((t) => t.category === 'style' && t.parentCode === 'style'),
    [catalog.tags]
  )
  const styleTagMap = useMemo(() => new Map(styleTags.map((t) => [t.code, t.name])), [styleTags])

  const labelFor = (slug: string) => {
    const v = variantBySlug.get(slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v) : slug
  }

  const self1MegamiSlug = self1 ? variantBySlug.get(self1)?.megamiSlug : undefined
  const self2MegamiSlug = self2 ? variantBySlug.get(self2)?.megamiSlug : undefined
  const self3MegamiSlug = self3 ? variantBySlug.get(self3)?.megamiSlug : undefined
  const opp1MegamiSlug = opp1 ? variantBySlug.get(opp1)?.megamiSlug : undefined
  const opp2MegamiSlug = opp2 ? variantBySlug.get(opp2)?.megamiSlug : undefined
  const opp3MegamiSlug = opp3 ? variantBySlug.get(opp3)?.megamiSlug : undefined

  const selectedSelfSlugs = useMemo(
    () => [...new Set((isSanjitsu ? [self1, self2, self3] : [self1, self2]).filter(Boolean))],
    [isSanjitsu, self1, self2, self3]
  )
  const selectedOppSlugs = useMemo(
    () => [...new Set((isSanjitsu ? [opp1, opp2, opp3] : [opp1, opp2]).filter(Boolean))],
    [isSanjitsu, opp1, opp2, opp3]
  )

  // 構築案検索時、選択中メガミのカード候補を解決
  const selectableCards = useMemo(() => {
    if (isSanjitsu || selectedSelfSlugs.length === 0) return []
    const map = new Map<string, ResolvedCard>()
    for (const s of selectedSelfSlugs) {
      for (const rc of resolveMegamiDeckPool(catalog, resolvedCards, s)) {
        if (!map.has(rc.card.slug)) map.set(rc.card.slug, rc)
      }
    }
    return [...map.values()]
  }, [isSanjitsu, selectedSelfSlugs, catalog, resolvedCards])

  useEffect(() => {
    if (isSanjitsu) {
      setSelectedCardSlugs([])
      return
    }
    const valid = new Set(selectableCards.map((c) => c.card.slug))
    setSelectedCardSlugs((prev) => prev.filter((s) => valid.has(s)))
  }, [isSanjitsu, selectableCards])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return posts.filter((p) => {
      if (p.format !== format) return false
      if (p.postType !== fixedType) return false
      if (selectedSelfSlugs.some((s) => !p.selfVariants.includes(s))) return false
      if (selectedOppSlugs.some((s) => !p.opponentVariants.includes(s))) return false
      if (!isSanjitsu && selectedCardSlugs.length > 0) {
        const deckCards = new Set([...(p.deck?.normals ?? []), ...(p.deck?.trumps ?? [])])
        if (selectedCardSlugs.some((c) => !deckCards.has(c))) return false
      }
      if (selectedStyleTags.length > 0) {
        const postStyles = p.styleTags ?? []
        if (selectedStyleTags.some((t) => !postStyles.includes(t))) return false
      }
      if (q) {
        const hay = `${p.title} ${p.body} ${p.authorName}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [
    posts,
    format,
    fixedType,
    isSanjitsu,
    selectedSelfSlugs,
    selectedOppSlugs,
    selectedCardSlugs,
    selectedStyleTags,
    query,
  ])

  const clearFilters = () => {
    setQuery('')
    setSelf1('')
    setSelf2('')
    setSelf3('')
    setOpp1('')
    setOpp2('')
    setOpp3('')
    setSelectedCardSlugs([])
    setSelectedStyleTags([])
  }

  return (
    <Layout breadcrumbs={[{ label: isSanjitsu ? '三拾一捨検索' : '構築案検索' }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>
              {isSanjitsu ? '三拾一捨検索' : '構築案検索'}（{formatLabel(format)}）
            </h1>
            <p className="muted">
              {isSanjitsu
                ? '選出3柱・仮想敵3柱・プレイスタイルから三拾一捨選出を検索できます。'
                : '選出2柱・仮想敵2柱・採用カード・プレイスタイルから構築案を検索できます。'}
            </p>
          </div>
          <div className="inline-actions">
            <AppLink
              to={isSanjitsu ? '/build/new?type=sanjitsu' : '/build/new'}
              className="btn btn-primary"
            >
              {isSanjitsu ? '＋ 三拾一捨選出を投稿' : '＋ 構築案を作成・投稿'}
            </AppLink>
          </div>
        </div>

        <div className="filter-grid mt-md">
          <label>
            キーワード
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="タイトル・本文・投稿者"
            />
          </label>
          <label>
            選出メガミ1
            <select value={self1} onChange={(e) => setSelf1(e.target.value)}>
              <option value="">指定なし</option>
              {availableVariants.map((v) => (
                <option
                  key={v.slug}
                  value={v.slug}
                  disabled={Boolean(
                    (self2MegamiSlug && v.megamiSlug === self2MegamiSlug) ||
                      (isSanjitsu && self3MegamiSlug && v.megamiSlug === self3MegamiSlug)
                  )}
                >
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            選出メガミ2
            <select value={self2} onChange={(e) => setSelf2(e.target.value)}>
              <option value="">指定なし</option>
              {availableVariants.map((v) => (
                <option
                  key={v.slug}
                  value={v.slug}
                  disabled={Boolean(
                    (self1MegamiSlug && v.megamiSlug === self1MegamiSlug) ||
                      (isSanjitsu && self3MegamiSlug && v.megamiSlug === self3MegamiSlug)
                  )}
                >
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          {isSanjitsu && (
            <label>
              選出メガミ3
              <select value={self3} onChange={(e) => setSelf3(e.target.value)}>
                <option value="">指定なし</option>
                {availableVariants.map((v) => (
                  <option
                    key={v.slug}
                    value={v.slug}
                    disabled={Boolean(
                      (self1MegamiSlug && v.megamiSlug === self1MegamiSlug) ||
                        (self2MegamiSlug && v.megamiSlug === self2MegamiSlug)
                    )}
                  >
                    {labelFor(v.slug)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="filter-grid mt-sm">
          <label>
            仮想敵1
            <select value={opp1} onChange={(e) => setOpp1(e.target.value)}>
              <option value="">指定なし</option>
              {availableVariants.map((v) => (
                <option
                  key={v.slug}
                  value={v.slug}
                  disabled={Boolean(
                    (opp2MegamiSlug && v.megamiSlug === opp2MegamiSlug) ||
                      (isSanjitsu && opp3MegamiSlug && v.megamiSlug === opp3MegamiSlug)
                  )}
                >
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          <label>
            仮想敵2
            <select value={opp2} onChange={(e) => setOpp2(e.target.value)}>
              <option value="">指定なし</option>
              {availableVariants.map((v) => (
                <option
                  key={v.slug}
                  value={v.slug}
                  disabled={Boolean(
                    (opp1MegamiSlug && v.megamiSlug === opp1MegamiSlug) ||
                      (isSanjitsu && opp3MegamiSlug && v.megamiSlug === opp3MegamiSlug)
                  )}
                >
                  {labelFor(v.slug)}
                </option>
              ))}
            </select>
          </label>
          {isSanjitsu && (
            <label>
              仮想敵3
              <select value={opp3} onChange={(e) => setOpp3(e.target.value)}>
                <option value="">指定なし</option>
                {availableVariants.map((v) => (
                  <option
                    key={v.slug}
                    value={v.slug}
                    disabled={Boolean(
                      (opp1MegamiSlug && v.megamiSlug === opp1MegamiSlug) ||
                        (opp2MegamiSlug && v.megamiSlug === opp2MegamiSlug)
                    )}
                  >
                    {labelFor(v.slug)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {!isSanjitsu && (
          <div className="mt-md">
            <strong>採用カードで絞り込む</strong>
            {selectableCards.length === 0 ? (
              <p className="muted mt-xs">※選出メガミを1柱以上選択すると、含まれるカードの指定検索ができます。</p>
            ) : (
              <div className="tag-check-grid mt-sm">
                {selectableCards.map((c) => (
                  <label key={c.card.slug} className="tag-check-pill">
                    <input
                      type="checkbox"
                      checked={selectedCardSlugs.includes(c.card.slug)}
                      onChange={() =>
                        setSelectedCardSlugs((prev) =>
                          prev.includes(c.card.slug)
                            ? prev.filter((x) => x !== c.card.slug)
                            : [...prev, c.card.slug]
                        )
                      }
                    />
                    [{c.card.kind === 'trump' ? '切札' : '通常'}] {c.card.name}
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-md">
          <strong>プレイスタイル</strong>
          <div className="tag-check-grid mt-sm">
            {styleTags.map((t) => (
              <label key={t.code} className="tag-check-pill">
                <input
                  type="checkbox"
                  checked={selectedStyleTags.includes(t.code)}
                  onChange={() =>
                    setSelectedStyleTags((prev) =>
                      prev.includes(t.code) ? prev.filter((x) => x !== t.code) : [...prev, t.code]
                    )
                  }
                />
                {t.name}
              </label>
            ))}
          </div>
        </div>

        <div className="inline-actions mt-sm">
          <button type="button" className="btn btn-sm" onClick={clearFilters}>
            検索条件をクリア
          </button>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>検索結果（{filtered.length}件）</h2>
          {!user && (
            <span className="muted">※閲覧・構築シミュレータはログイン不要です（投稿・評価は要ログイン）</span>
          )}
        </div>

        {filtered.length === 0 ? (
          <p className="muted">条件に一致する投稿がありません。</p>
        ) : (
          <div className="post-card-list">
            {filtered.map((p) => (
              <article key={p.id} className="post-card">
                <div className="post-card-top">
                  <span className="mini-tag">{POST_TYPE_LABELS[p.postType]}</span>
                  {(p.styleTags ?? []).map((code) => (
                    <span key={code} className="mini-tag">
                      {styleTagMap.get(code) ?? code}
                    </span>
                  ))}
                  <span className="mono muted">{p.createdAt}</span>
                  <span className="mono muted">★ {p.ratingCount}</span>
                </div>
                <h3>
                  <AppLink to={`/build/${p.id}`} className="strong-link">
                    {p.title}
                  </AppLink>
                </h3>
                <div className="inline-actions mt-xs">
                  {p.selfVariants.map((s) => (
                    <AppLink key={s} to={`/megami/${s}`} className="chip-link">
                      {labelFor(s)}
                    </AppLink>
                  ))}
                  {p.opponentVariants.length > 0 && (
                    <span className="muted">
                      vs {p.opponentVariants.map(labelFor).join(' / ')}
                    </span>
                  )}
                </div>
                <p className="muted mt-xs">{p.body.slice(0, 120)}...</p>
                <div className="list-meta">投稿者：{p.authorName}</div>
              </article>
            ))}
          </div>
        )}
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
    openAuthModal,
  } = useApp()

  const post = posts.find((p) => p.id === id)
  const [commentBody, setCommentBody] = useState('')

  useEffect(() => {
    document.title = post ? `${post.title}｜ふるよに徹底攻略` : '投稿が見つかりません'
  }, [post])

  if (!post) {
    return (
      <Layout breadcrumbs={[{ label: 'デッキ・三拾一捨投稿', to: '/build/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>指定された投稿は見つかりませんでした</h1>
          <p>
            <AppLink to="/build/">投稿一覧へ戻る</AppLink>
          </p>
        </section>
      </Layout>
    )
  }

  const cardMap = new Map(catalog.cards.map((c) => [c.slug, c]))
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v) : slug
  }

  const postComments = comments.filter((c) => c.postId === post.id)
  const isBookmarked = bookmarks.includes(post.id)
  const isRated = ratedPostIds.includes(post.id)
  const isOwner = Boolean(user && user.id === post.userId)
  const pairSlug =
    post.postType === 'deck' && post.selfVariants.length >= 2
      ? [...post.selfVariants.slice(0, 2)].sort().join('-')
      : null

  const handleComment = (e: FormEvent) => {
    e.preventDefault()
    if (addComment(post.id, commentBody)) {
      setCommentBody('')
    }
  }

  return (
    <Layout breadcrumbs={[{ label: 'デッキ・三拾一捨投稿', to: '/build/' }, { label: post.title }]}>
      <section className="panel">
        <div className="entity-header">
          <div>
            <div className="inline-actions">
              <span className="mini-tag">{POST_TYPE_LABELS[post.postType]}</span>
              <span className="mini-tag">{formatLabel(post.format)}</span>
              {(post.styleTags ?? []).map((code) => {
                const tagName = catalog.tags.find((t) => t.code === code)?.name ?? code
                return (
                  <span key={code} className="mini-tag">
                    {tagName}
                  </span>
                )
              })}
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
            {isOwner && (
              <AppLink to={`/build/${post.id}/edit`} className="btn btn-sm btn-primary">
                編集する
              </AppLink>
            )}
            <AppLink to={`/build/new?fork=${post.id}`} className="btn btn-sm">
              フォークして改変版を投稿
            </AppLink>
          </div>
        </div>

        <div className="kv-inline mt-sm">
          <strong>{post.postType === 'sanjitsu' ? '選出3柱：' : '対象メガミ：'}</strong>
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

      {post.postType === 'sanjitsu' && post.sanjitsu && (
        <>
          <section className="grid-2">
            <div className="panel">
              <h2>強み</h2>
              <div className="prose-body">
                {post.sanjitsu.strengths ? (
                  post.sanjitsu.strengths.split('\n').map((line, idx) => <p key={idx}>{line || '\u00A0'}</p>)
                ) : (
                  <p className="muted">記載なし</p>
                )}
              </div>
            </div>
            <div className="panel">
              <h2>弱み</h2>
              <div className="prose-body">
                {post.sanjitsu.weaknesses ? (
                  post.sanjitsu.weaknesses.split('\n').map((line, idx) => <p key={idx}>{line || '\u00A0'}</p>)
                ) : (
                  <p className="muted">記載なし</p>
                )}
              </div>
            </div>
          </section>

          <section className="panel">
            <h2>BAN戦略・BAN傾向</h2>
            <div className="kv-inline mt-sm">
              <strong>マストBANメガミ：</strong>
              {post.sanjitsu.mustBanVariants.length > 0 ? (
                post.sanjitsu.mustBanVariants.map((s) => (
                  <AppLink key={s} to={`/megami/${s}`} className="chip-link">
                    {labelFor(s)}
                  </AppLink>
                ))
              ) : (
                <span className="muted">指定なし</span>
              )}
            </div>
            <div className="kv-inline mt-sm">
              <strong>BANされやすいメガミ：</strong>
              {post.sanjitsu.easyToBanVariants.length > 0 ? (
                post.sanjitsu.easyToBanVariants.map((s) => (
                  <AppLink key={s} to={`/megami/${s}`} className="chip-link">
                    {labelFor(s)}
                  </AppLink>
                ))
              ) : (
                <span className="muted">指定なし</span>
              )}
            </div>
            <div className="mt-sm">
              <strong>BAN基準：</strong>
              <div className="prose-body mt-xs">
                {post.sanjitsu.banCriteria ? (
                  post.sanjitsu.banCriteria.split('\n').map((line, idx) => <p key={idx}>{line || '\u00A0'}</p>)
                ) : (
                  <p className="muted">記載なし</p>
                )}
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2>2柱組み合わせごとの構築案</h2>
              <span className="muted">ここからそのまま各ペアの構築案を追加投稿できます</span>
            </div>
            <div className="table-wrap mt-sm">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>2柱ペア</th>
                    <th>添付構築案</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {post.sanjitsu.pairLinks.map((pair) => {
                    const linkedPost = pair.postId ? posts.find((p) => p.id === pair.postId) : undefined
                    return (
                      <tr key={pair.pairKey}>
                        <td>
                          <strong>
                            {labelFor(pair.variantA)} × {labelFor(pair.variantB)}
                          </strong>
                        </td>
                        <td>
                          {linkedPost ? (
                            <AppLink to={`/build/${linkedPost.id}`} className="strong-link">
                              {linkedPost.title}
                            </AppLink>
                          ) : (
                            <span className="muted">未添付</span>
                          )}
                        </td>
                        <td>
                          <AppLink
                            to={`/build/new?s1=${encodeURIComponent(pair.variantA)}&s2=${encodeURIComponent(pair.variantB)}&fromSanjitsu=${encodeURIComponent(post.id)}`}
                            className="btn btn-sm btn-primary"
                          >
                            {linkedPost ? '別構築案を追加投稿' : '構築案を追加投稿'}
                          </AppLink>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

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
        <h2>{post.postType === 'sanjitsu' ? '選出まとめ・補足解説' : '考察・立ち回り解説'}</h2>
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
            <button type="button" className="btn btn-sm btn-primary" onClick={openAuthModal}>
              ログイン / 新規登録
            </button>
          </div>
        )}
      </section>
    </Layout>
  )
}

export function BuildCreatePage({ editPostId }: { editPostId?: string }) {
  const {
    catalog,
    format,
    seasonCode,
    resolvedCards,
    posts,
    addPost,
    updatePost,
    attachDeckToSanjitsu,
    user,
    openAuthModal,
  } = useApp()
  const { params } = useRouter()

  const editPost = editPostId ? posts.find((p) => p.id === editPostId) : undefined
  const forkSource = !editPost && params.get('fork') ? posts.find((p) => p.id === params.get('fork')) : undefined
  const fromSanjitsuId = !editPost ? params.get('fromSanjitsu') ?? '' : ''

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v) : slug
  }

  const initialType: PostType =
    editPost?.postType ??
    forkSource?.postType ??
    (params.get('type') === 'sanjitsu' ? 'sanjitsu' : 'deck')

  const [postType, setPostType] = useState<PostType>(initialType)
  const [title, setTitle] = useState(
    editPost?.title ?? (forkSource ? `${forkSource.title}（改変）` : '')
  )
  const [self1, setSelf1] = useState(
    editPost?.selfVariants[0] ??
    params.get('s1') ??
    forkSource?.selfVariants[0] ??
    availableVariants[0]?.slug ??
    'yurina'
  )
  const [self2, setSelf2] = useState(
    editPost?.selfVariants[1] ??
    params.get('s2') ??
    forkSource?.selfVariants[1] ??
    availableVariants[2]?.slug ??
    'saine'
  )
  const [self3, setSelf3] = useState(
    editPost?.selfVariants[2] ??
    params.get('s3') ??
    forkSource?.selfVariants[2] ??
    availableVariants[4]?.slug ??
    'himika'
  )
  const [opp1, setOpp1] = useState(
    editPost?.opponentVariants[0] ??
    params.get('o1') ??
    forkSource?.opponentVariants[0] ??
    ''
  )
  const [opp2, setOpp2] = useState(
    editPost?.opponentVariants[1] ??
    params.get('o2') ??
    forkSource?.opponentVariants[1] ??
    ''
  )
  const [opp3, setOpp3] = useState(
    editPost?.opponentVariants[2] ??
    params.get('o3') ??
    forkSource?.opponentVariants[2] ??
    ''
  )

  const initialNormals =
    editPost?.deck?.normals ??
    (params.get('n') ? params.get('n')!.split(',').filter(Boolean) : null) ??
    forkSource?.deck?.normals ??
    []
  const initialTrumps =
    editPost?.deck?.trumps ??
    (params.get('t') ? params.get('t')!.split(',').filter(Boolean) : null) ??
    forkSource?.deck?.trumps ??
    []

  const initialVariations: MatchupVariation[] =
    editPost?.variations && editPost.variations.length > 0
      ? editPost.variations
      : forkSource?.variations && forkSource.variations.length > 0
        ? forkSource.variations
        : [{ id: 'base', label: '基本', deck: { normals: initialNormals, trumps: initialTrumps } }]

  const [variations, setVariations] = useState<MatchupVariation[]>(initialVariations)
  const [activeVarId, setActiveVarId] = useState<string>(initialVariations[0].id)
  const [newVarLabel, setNewVarLabel] = useState('')
  const [body, setBody] = useState(editPost?.body ?? forkSource?.body ?? '')
  const [selectedStyleTags, setSelectedStyleTags] = useState<string[]>(
    editPost?.styleTags ?? forkSource?.styleTags ?? []
  )
  const styleTags = useMemo(
    () => catalog.tags.filter((t) => t.category === 'style' && t.parentCode === 'style'),
    [catalog.tags]
  )

  // 三拾一捨選出用フィールド
  const [strengths, setStrengths] = useState(editPost?.sanjitsu?.strengths ?? forkSource?.sanjitsu?.strengths ?? '')
  const [weaknesses, setWeaknesses] = useState(editPost?.sanjitsu?.weaknesses ?? forkSource?.sanjitsu?.weaknesses ?? '')
  const [mustBanVariants, setMustBanVariants] = useState<string[]>(
    editPost?.sanjitsu?.mustBanVariants ?? forkSource?.sanjitsu?.mustBanVariants ?? []
  )
  const [banCriteria, setBanCriteria] = useState(
    editPost?.sanjitsu?.banCriteria ?? forkSource?.sanjitsu?.banCriteria ?? ''
  )
  const [easyToBanVariants, setEasyToBanVariants] = useState<string[]>(
    editPost?.sanjitsu?.easyToBanVariants ?? forkSource?.sanjitsu?.easyToBanVariants ?? []
  )
  const [pairPostMap, setPairPostMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {}
    for (const pl of editPost?.sanjitsu?.pairLinks ?? forkSource?.sanjitsu?.pairLinks ?? []) {
      if (pl.postId) map[pl.pairKey] = pl.postId
    }
    return map
  })

  const [copiedUrl, setCopiedUrl] = useState(false)
  const [pngUrl, setPngUrl] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (editPost) {
      document.title = `投稿を編集：${editPost.title}｜ふるよに徹底攻略`
    } else {
      document.title = 'デッキ作成・新規投稿｜ふるよに徹底攻略'
    }
  }, [editPost])

  if (editPostId && !editPost) {
    return (
      <Layout breadcrumbs={[{ label: 'デッキ・三拾一捨投稿', to: '/build/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>編集対象の投稿が見つかりませんでした</h1>
          <AppLink to="/build/">投稿一覧へ戻る</AppLink>
        </section>
      </Layout>
    )
  }

  if (editPost && (!user || user.id !== editPost.userId)) {
    return (
      <Layout breadcrumbs={[{ label: 'デッキ・三拾一捨投稿', to: '/build/' }, { label: editPost.title, to: `/build/${editPost.id}` }, { label: '編集不可' }]}>
        <section className="panel">
          <div className="notice-box warn-box">
            <p>この投稿を編集できるのは投稿者本人のみです。</p>
            <div className="inline-actions mt-sm">
              {!user && (
                <button type="button" className="btn btn-sm btn-primary" onClick={openAuthModal}>
                  ログインする
                </button>
              )}
              <AppLink to={`/build/${editPost.id}`} className="btn btn-sm">
                投稿詳細へ戻る
              </AppLink>
            </div>
          </div>
        </section>
      </Layout>
    )
  }

  const activeVar = variations.find((v) => v.id === activeVarId) ?? variations[0]
  const currentDeck = activeVar.deck

  const variantBySlug = useMemo(
    () => new Map(catalog.variants.map((v) => [v.slug, v])),
    [catalog.variants]
  )

  const self1Pool = useMemo(
    () => resolveMegamiDeckPool(catalog, resolvedCards, self1),
    [catalog, resolvedCards, self1]
  )
  const self2Pool = useMemo(
    () => resolveMegamiDeckPool(catalog, resolvedCards, self2),
    [catalog, resolvedCards, self2]
  )

  const self1Normals = self1Pool.filter((c) => c.card.kind === 'normal')
  const self1Trumps = self1Pool.filter((c) => c.card.kind === 'trump')
  const self2Normals = self2Pool.filter((c) => c.card.kind === 'normal')
  const self2Trumps = self2Pool.filter((c) => c.card.kind === 'trump')

  const selfPairSlugs = [self1, self2].filter(Boolean)
  const poolCards = [...self1Pool, ...self2Pool]

  const self1MegamiSlug = variantBySlug.get(self1)?.megamiSlug
  const self2MegamiSlug = variantBySlug.get(self2)?.megamiSlug
  const self3MegamiSlug = variantBySlug.get(self3)?.megamiSlug
  const opp1MegamiSlug = opp1 ? variantBySlug.get(opp1)?.megamiSlug : undefined
  const opp2MegamiSlug = opp2 ? variantBySlug.get(opp2)?.megamiSlug : undefined
  const opp3MegamiSlug = opp3 ? variantBySlug.get(opp3)?.megamiSlug : undefined

  const handleSelf1Change = (nextSlug: string) => {
    setSelf1(nextSlug)
    const nextMegami = variantBySlug.get(nextSlug)?.megamiSlug
    if (nextMegami && nextMegami === self2MegamiSlug) {
      const alt = availableVariants.find((v) => v.megamiSlug !== nextMegami)
      if (alt) setSelf2(alt.slug)
    }
  }

  const handleSelf2Change = (nextSlug: string) => {
    setSelf2(nextSlug)
    const nextMegami = variantBySlug.get(nextSlug)?.megamiSlug
    if (nextMegami && nextMegami === self1MegamiSlug) {
      const alt = availableVariants.find((v) => v.megamiSlug !== nextMegami)
      if (alt) setSelf1(alt.slug)
    }
  }

  const updateDeck = (next: DeckSelection) => {
    setVariations((prev) => prev.map((v) => (v.id === activeVar.id ? { ...v, deck: next } : v)))
  }

  const toggleCard = (card: ResolvedCard) => {
    if (card.isBanned) return
    const slug = card.card.slug
    if (card.card.kind === 'normal') {
      const exists = currentDeck.normals.includes(slug)
      if (!exists && currentDeck.normals.length >= 7) return
      const next = exists
        ? currentDeck.normals.filter((s) => s !== slug)
        : [...currentDeck.normals, slug]
      updateDeck({ ...currentDeck, normals: next })
    } else if (card.card.kind === 'trump') {
      const exists = currentDeck.trumps.includes(slug)
      if (!exists && currentDeck.trumps.length >= 3) return
      const next = exists
        ? currentDeck.trumps.filter((s) => s !== slug)
        : [...currentDeck.trumps, slug]
      updateDeck({ ...currentDeck, trumps: next })
    }
  }

  const addVariation = () => {
    const label = newVarLabel.trim() || `パターン${variations.length + 1}`
    const id = `var-${Date.now()}`
    setVariations((prev) => [
      ...prev,
      { id, label, deck: { normals: [...currentDeck.normals], trumps: [...currentDeck.trumps] } },
    ])
    setActiveVarId(id)
    setNewVarLabel('')
  }

  const copyShareUrl = () => {
    const url = new URL(window.location.href)
    url.pathname = '/build/new'
    url.searchParams.set('fmt', format)
    url.searchParams.set('s1', self1)
    url.searchParams.set('s2', self2)
    if (opp1) url.searchParams.set('o1', opp1)
    else url.searchParams.delete('o1')
    if (opp2) url.searchParams.set('o2', opp2)
    else url.searchParams.delete('o2')
    if (currentDeck.normals.length > 0) url.searchParams.set('n', currentDeck.normals.join(','))
    else url.searchParams.delete('n')
    if (currentDeck.trumps.length > 0) url.searchParams.set('t', currentDeck.trumps.join(','))
    else url.searchParams.delete('t')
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
    const pairTitle = selfPairSlugs.map(labelFor).join(' × ')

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

    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText(`通常札 (${currentDeck.normals.length}/7)`, 34, 132)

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

  const sanjitsuPairs = buildSanjitsuPairs(self1, self2, self3)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!user) return

    if (postType === 'sanjitsu') {
      const pairLinks: SanjitsuPairLink[] = sanjitsuPairs.map((pair) => ({
        pairKey: pair.pairKey,
        variantA: pair.variantA,
        variantB: pair.variantB,
        postId: pairPostMap[pair.pairKey] || null,
      }))
      const payload = {
        postType: 'sanjitsu' as const,
        format,
        seasonCode,
        title,
        body,
        selfVariants: [...new Set([self1, self2, self3].filter(Boolean))],
        opponentVariants: [...new Set([opp1, opp2, opp3].filter(Boolean))],
        deck: null,
        variations: [],
        sanjitsu: {
          strengths,
          weaknesses,
          mustBanVariants,
          banCriteria,
          easyToBanVariants,
          pairLinks,
        },
        styleTags: selectedStyleTags,
        forkedFromId: forkSource?.id,
      }
      const saved = editPost ? updatePost(editPost.id, payload) : addPost(payload)
      if (saved) {
        navigate(`/build/${saved.id}`)
      }
      return
    }

    const payload = {
      postType: 'deck' as const,
      format,
      seasonCode,
      title,
      body,
      selfVariants: selfPairSlugs,
      opponentVariants: [...new Set([opp1, opp2].filter(Boolean))],
      deck: currentDeck.normals.length > 0 || currentDeck.trumps.length > 0 ? currentDeck : null,
      variations: variations.length > 1 ? variations : [],
      sanjitsu: null,
      styleTags: selectedStyleTags,
      forkedFromId: forkSource?.id,
    }
    const saved = editPost ? updatePost(editPost.id, payload) : addPost(payload)
    if (saved) {
      if (!editPost && fromSanjitsuId) {
        attachDeckToSanjitsu(fromSanjitsuId, self1, self2, saved.id)
      }
      navigate(`/build/${saved.id}`)
    }
  }

  return (
    <Layout
      breadcrumbs={[
        { label: 'デッキ・三拾一捨投稿', to: '/build/' },
        { label: editPost ? '投稿を編集' : 'デッキ作成・新規投稿' },
      ]}
    >
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>
              {editPost
                ? '投稿を編集'
                : forkSource
                  ? 'フォーク投稿を作成'
                  : 'デッキ作成・新規投稿'}
              （{formatLabel(format)}）
            </h1>
            <p className="muted">
              {postType === 'deck'
                ? '2柱の通常7＋切札3を選定し、共有URL発行・PNG出力（ログイン不要）やレシピの公開投稿（要ログイン）が行えます。'
                : '3柱の三拾一捨選出について、強み・弱み・BAN基準・各2柱ペアへのリンクをまとめて投稿できます。'}
            </p>
          </div>
          {postType === 'deck' && (
            <div className="inline-actions">
              <button type="button" className="btn btn-sm" onClick={copyShareUrl}>
                {copiedUrl ? 'URLをコピーしました' : '共有URLをコピー'}
              </button>
              <button type="button" className="btn btn-sm" onClick={generateDeckPng}>
                PNG画像を生成
              </button>
            </div>
          )}
        </div>

        {!editPost && (
          <div className="subtab-bar mt-sm">
            <div className="tab-group">
              <button
                type="button"
                className={`tab-btn ${postType === 'deck' ? 'active' : ''}`}
                onClick={() => setPostType('deck')}
              >
                構築案（2柱眼前構築）
              </button>
              <button
                type="button"
                className={`tab-btn ${postType === 'sanjitsu' ? 'active' : ''}`}
                onClick={() => setPostType('sanjitsu')}
              >
                三拾一捨選出（3柱）
              </button>
            </div>
          </div>
        )}
      </section>

      {postType === 'deck' ? (
        <>
          <section className="panel">
            <div className="filter-grid">
              <label>
                自メガミ1
                <select value={self1} onChange={(e) => handleSelf1Change(e.target.value)}>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(self2MegamiSlug && v.megamiSlug === self2MegamiSlug)}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                自メガミ2
                <select value={self2} onChange={(e) => handleSelf2Change(e.target.value)}>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(self1MegamiSlug && v.megamiSlug === self1MegamiSlug)}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                相手メガミ1（任意）
                <select value={opp1} onChange={(e) => setOpp1(e.target.value)}>
                  <option value="">なし</option>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(opp2MegamiSlug && v.megamiSlug === opp2MegamiSlug)}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                相手メガミ2（任意）
                <select value={opp2} onChange={(e) => setOpp2(e.target.value)}>
                  <option value="">なし</option>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(opp1MegamiSlug && v.megamiSlug === opp1MegamiSlug)}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="inline-actions mt-sm">
              <span className="mono">
                現在選択中：通常 <strong>{currentDeck.normals.length}/7</strong> ／ 切札{' '}
                <strong>{currentDeck.trumps.length}/3</strong>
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

          {[
            { title: `1柱目：${labelFor(self1)}`, normals: self1Normals, trumps: self1Trumps },
            { title: `2柱目：${labelFor(self2)}`, normals: self2Normals, trumps: self2Trumps },
          ].map((megamiGroup) => (
            <section key={megamiGroup.title} className="panel">
              <h2>{megamiGroup.title}</h2>
              <div className="grid-2 mt-sm">
                <div>
                  <h3>通常札（{megamiGroup.normals.length}枚）</h3>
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
                        {megamiGroup.normals.map((c) => {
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
                                <strong>{c.card.name}</strong>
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

                <div>
                  <h3>切札（{megamiGroup.trumps.length}枚）</h3>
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
                        {megamiGroup.trumps.map((c) => {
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
                                <strong>{c.card.name}</strong>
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
              </div>
            </section>
          ))}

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

          <section className="panel">
            <h2>構築案として公開投稿</h2>
            {!user && (
              <div className="notice-box info-box mt-sm">
                <p>
                  共有URLコピー・PNG画像出力はログイン不要で利用できます。サイト内へ公開投稿するにはアカウント連携が必要です。
                </p>
                <div className="inline-actions mt-sm">
                  <button type="button" className="btn btn-sm btn-primary" onClick={openAuthModal}>
                    ログイン / 新規登録を開く
                  </button>
                </div>
              </div>
            )}
            <form onSubmit={handleSubmit} className="mt-md">
              <label className="block-label">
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
                <strong>プレイスタイル（任意・複数選択可）</strong>
                <div className="tag-check-grid mt-sm">
                  {styleTags.map((t) => (
                    <label key={t.code} className="tag-check-pill">
                      <input
                        type="checkbox"
                        checked={selectedStyleTags.includes(t.code)}
                        onChange={() =>
                          setSelectedStyleTags((prev) =>
                            prev.includes(t.code)
                              ? prev.filter((x) => x !== t.code)
                              : [...prev, t.code]
                          )
                        }
                      />
                      {t.name}
                    </label>
                  ))}
                </div>
              </div>

              <label className="mt-md block-label">
                本文（考察・マリガン・立ち回り等）
                <textarea
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  required
                  placeholder="勝ち筋、採用理由、対面別の差し替え等を記述..."
                />
              </label>

              <button type="submit" className="btn btn-primary mt-md" disabled={!user}>
                {editPost
                  ? '変更を保存する'
                  : user
                    ? '構築案を公開する'
                    : '構築案を公開する（要ログイン）'}
              </button>
            </form>
          </section>
        </>
      ) : (
        <section className="panel">
          {!user && (
            <div className="notice-box warn-box mb-md">
              <p>三拾一捨選出の投稿にはアカウント連携が必要です。ログインまたは新規登録を行ってください。</p>
              <div className="inline-actions mt-sm">
                <button type="button" className="btn btn-sm btn-primary" onClick={openAuthModal}>
                  ログイン / 新規登録を開く
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="filter-grid">
              <label>
                メガミ1
                <select value={self1} onChange={(e) => setSelf1(e.target.value)}>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(
                        (self2MegamiSlug && v.megamiSlug === self2MegamiSlug) ||
                          (self3MegamiSlug && v.megamiSlug === self3MegamiSlug)
                      )}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                メガミ2
                <select value={self2} onChange={(e) => setSelf2(e.target.value)}>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(
                        (self1MegamiSlug && v.megamiSlug === self1MegamiSlug) ||
                          (self3MegamiSlug && v.megamiSlug === self3MegamiSlug)
                      )}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                メガミ3
                <select value={self3} onChange={(e) => setSelf3(e.target.value)}>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(
                        (self1MegamiSlug && v.megamiSlug === self1MegamiSlug) ||
                          (self2MegamiSlug && v.megamiSlug === self2MegamiSlug)
                      )}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="filter-grid mt-sm">
              <label>
                仮想敵1（任意）
                <select value={opp1} onChange={(e) => setOpp1(e.target.value)}>
                  <option value="">なし</option>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(
                        (opp2MegamiSlug && v.megamiSlug === opp2MegamiSlug) ||
                          (opp3MegamiSlug && v.megamiSlug === opp3MegamiSlug)
                      )}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                仮想敵2（任意）
                <select value={opp2} onChange={(e) => setOpp2(e.target.value)}>
                  <option value="">なし</option>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(
                        (opp1MegamiSlug && v.megamiSlug === opp1MegamiSlug) ||
                          (opp3MegamiSlug && v.megamiSlug === opp3MegamiSlug)
                      )}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                仮想敵3（任意）
                <select value={opp3} onChange={(e) => setOpp3(e.target.value)}>
                  <option value="">なし</option>
                  {availableVariants.map((v) => (
                    <option
                      key={v.slug}
                      value={v.slug}
                      disabled={Boolean(
                        (opp1MegamiSlug && v.megamiSlug === opp1MegamiSlug) ||
                          (opp2MegamiSlug && v.megamiSlug === opp2MegamiSlug)
                      )}
                    >
                      {labelFor(v.slug)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-md block-label">
              タイトル
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="例：刀・薙・扇（ユリナ×サイネ×トコヨ）三拾一捨選出"
              />
            </label>

            <div className="grid-2 mt-md">
              <label className="block-label">
                強み
                <textarea
                  rows={4}
                  value={strengths}
                  onChange={(e) => setStrengths(e.target.value)}
                  required
                  placeholder="この3柱選出の強い点、どの組み合わせになっても戦える理由など..."
                />
              </label>
              <label className="block-label">
                弱み
                <textarea
                  rows={4}
                  value={weaknesses}
                  onChange={(e) => setWeaknesses(e.target.value)}
                  required
                  placeholder="苦手な相手やレンジ、崩されやすい展開など..."
                />
              </label>
            </div>

            <div className="mt-md">
              <strong>BANされやすいメガミ（3柱の中から選択）</strong>
              <div className="tag-check-grid mt-sm">
                {[...new Set([self1, self2, self3].filter(Boolean))].map((slug) => (
                  <label key={slug} className="tag-check-pill">
                    <input
                      type="checkbox"
                      checked={easyToBanVariants.includes(slug)}
                      onChange={() =>
                        setEasyToBanVariants((prev) =>
                          prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug]
                        )
                      }
                    />
                    {labelFor(slug)}
                  </label>
                ))}
              </div>
            </div>

            <div className="mt-md">
              <strong>マストBANメガミ（相手に見たら優先してBANするメガミ）</strong>
              <div className="tag-check-grid mt-sm">
                {availableVariants.map((v) => (
                  <label key={v.slug} className="tag-check-pill">
                    <input
                      type="checkbox"
                      checked={mustBanVariants.includes(v.slug)}
                      onChange={() =>
                        setMustBanVariants((prev) =>
                          prev.includes(v.slug) ? prev.filter((x) => x !== v.slug) : [...prev, v.slug]
                        )
                      }
                    />
                    {labelFor(v.slug)}
                  </label>
                ))}
              </div>
            </div>

            <label className="mt-md block-label">
              BAN基準
              <textarea
                rows={4}
                value={banCriteria}
                onChange={(e) => setBanCriteria(e.target.value)}
                required
                placeholder="相手のどの柱・組み合わせを優先してBANするか、判断基準を記述..."
              />
            </label>

            <div className="mt-md">
              <strong>各種2柱組み合わせへの構築案リンク添付（任意）</strong>
              <div className="table-wrap mt-sm">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>2柱ペア</th>
                      <th>添付する既存構築案</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sanjitsuPairs.map((pair) => {
                      const candidateDecks = posts.filter(
                        (p) =>
                          p.postType === 'deck' &&
                          p.selfVariants.includes(pair.variantA) &&
                          p.selfVariants.includes(pair.variantB)
                      )
                      return (
                        <tr key={pair.pairKey}>
                          <td>
                            <strong>
                              {labelFor(pair.variantA)} × {labelFor(pair.variantB)}
                            </strong>
                          </td>
                          <td>
                            <select
                              value={pairPostMap[pair.pairKey] ?? ''}
                              onChange={(e) =>
                                setPairPostMap((prev) => ({
                                  ...prev,
                                  [pair.pairKey]: e.target.value,
                                }))
                              }
                            >
                              <option value="">未添付（投稿後に追加投稿可）</option>
                              {candidateDecks.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.title}（{d.authorName}）
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-md">
              <strong>プレイスタイル（任意・複数選択可）</strong>
              <div className="tag-check-grid mt-sm">
                {styleTags.map((t) => (
                  <label key={t.code} className="tag-check-pill">
                    <input
                      type="checkbox"
                      checked={selectedStyleTags.includes(t.code)}
                      onChange={() =>
                        setSelectedStyleTags((prev) =>
                          prev.includes(t.code)
                            ? prev.filter((x) => x !== t.code)
                            : [...prev, t.code]
                        )
                      }
                    />
                    {t.name}
                  </label>
                ))}
              </div>
            </div>

            <label className="mt-md block-label">
              補足・全体解説
              <textarea
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                placeholder="選出全体の補足や、基本方針などを記述..."
              />
            </label>

            <button type="submit" className="btn btn-primary mt-md" disabled={!user}>
              {editPost
                ? '変更を保存する'
                : user
                  ? '三拾一捨選出を公開する（投稿後に各ペアのデッキを追加投稿できます）'
                  : '三拾一捨選出を公開する（要ログイン）'}
            </button>
          </form>
        </section>
      )}
    </Layout>
  )
}

export function PairAggregatePage({ pairSlug }: { pairSlug: string }) {
  const { catalog, format, posts, vsVotes } = useApp()

  const parts = pairSlug.split('-vs-').length > 1 ? pairSlug.split('-vs-') : pairSlug.split('-')
  const [slugA, slugB] = [parts[0] ?? 'yurina', parts[1] ?? 'saine']

  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v) : slug
  }

  useEffect(() => {
    document.title = `${labelFor(slugA)} × ${labelFor(slugB)} ペア集約｜ふるよに徹底攻略`
  }, [slugA, slugB])

  const pairPosts = posts.filter(
    (p) =>
      p.format === format &&
      p.selfVariants.includes(slugA) &&
      p.selfVariants.includes(slugB)
  )

  const deckPosts = pairPosts.filter((p) => p.postType === 'deck' && p.deck)
  const pairCards = catalog.cards.filter(
    (c) => cardHasVariant(c, slugA) || cardHasVariant(c, slugB)
  )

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
            <AppLink to={`/build/new?s1=${slugA}&s2=${slugB}`} className="btn btn-sm btn-primary">
              デッキ作成・投稿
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

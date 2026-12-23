import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { MegamiVariantFilterList } from '../components/MegamiVariantFilterList'
import { MegamiVariantSelect } from '../components/MegamiVariantSelect'
import { PairDeckAttachmentEditor } from '../components/PairDeckAttachmentEditor'
import {
  ReferenceLinksEditor,
  ReferenceLinksSection,
  sanitizeReferenceLinks,
} from '../components/ReferenceLinksEditor'
import { SnsShareButtons } from '../components/SnsShareButtons'
import { VariantCardGroupTables, type VariantCardListItem } from '../components/VariantCardTables'
import { useApp } from '../context/AppContext'
import {
  cardHasVariant,
  cardKindSimpleLabel,
  cardTypeSimpleLabel,
  formatLabel,
  formatMegamiDisplayName,
  formatSimpleAttackSummary,
  getCurrentSeasonCode,
  isOriginCardUsableInAnother,
  isOriginVariant,
  isVariantAvailable,
  resolveCardVersion,
  subtypeSimpleLabel,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import { dataUrlToBlob, renderDeckPngDataUrl } from '../utils/deckPng'
import {
  createDraftId,
  deletePostDraft,
  formatDraftDisplayTitle,
  formatDraftSavedAt,
  readPostDrafts,
  upsertPostDraft,
  type PostDraft,
} from '../utils/drafts'
import { buildPostOgpDescription, uploadPostOgp } from '../utils/ogp'
import type {
  CatalogData,
  DeckSelection,
  PostType,
  ReferenceLink,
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
  const inherited = resolvedCards.filter(
    (c) =>
      c.variant.slug === originV.slug &&
      !c.card.isExtra &&
      isOriginCardUsableInAnother(catalog, c.card, originV.slug, v.slug)
  )
  return [...own, ...inherited].sort((a, b) =>
    a.card.slot.localeCompare(b.card.slot, undefined, { numeric: true })
  )
}

type SeasonScope = 'all' | 'recent2' | 'current'
type FormatScope = 'current' | 'all'

function getRecentSeasonCodes(catalog: CatalogData, count = 2): Set<string> {
  const released = catalog.seasons
    .filter((s) => !s.isUnreleased)
    .slice()
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
  const currentCode = getCurrentSeasonCode(catalog)
  const idx = released.findIndex((s) => s.code === currentCode)
  if (idx === -1) return new Set(released.slice(-count).map((s) => s.code))
  return new Set(released.slice(Math.max(0, idx - count + 1), idx + 1).map((s) => s.code))
}

function SeasonFormatScopeFields({
  seasonScope,
  onSeasonScopeChange,
  formatScope,
  onFormatScopeChange,
  currentFormatLabel,
}: {
  seasonScope: SeasonScope
  onSeasonScopeChange: (v: SeasonScope) => void
  formatScope: FormatScope
  onFormatScopeChange: (v: FormatScope) => void
  currentFormatLabel: string
}) {
  const seasonOptions: { value: SeasonScope; label: string }[] = [
    { value: 'recent2', label: '現在と直前のシーズン' },
    { value: 'current', label: '現在のシーズンのみ' },
    { value: 'all', label: '全てのシーズン' },
  ]
  const formatOptions: { value: FormatScope; label: string }[] = [
    { value: 'all', label: '他のレギュレーションの投稿も含む' },
    { value: 'current', label: `${currentFormatLabel}のみ` },
  ]

  return (
    <div className="filter-grid mt-sm">
      <div className="megami-variant-select">
        <span className="megami-select-label">シーズン対象</span>
        <div className="megami-filter-toggles" role="group" aria-label="シーズン対象">
          {seasonOptions.map((opt) => {
            const active = seasonScope === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                className={`megami-toggle-btn ${active ? 'active' : ''}`}
                aria-pressed={active}
                onClick={() => onSeasonScopeChange(opt.value)}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>
      <div className="megami-variant-select">
        <span className="megami-select-label">レギュレーション対象</span>
        <div className="megami-filter-toggles" role="group" aria-label="レギュレーション対象">
          {formatOptions.map((opt) => {
            const active = formatScope === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                className={`megami-toggle-btn ${active ? 'active' : ''}`}
                aria-pressed={active}
                onClick={() => onFormatScopeChange(opt.value)}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function getPairLinkPostIds(link: SanjitsuPairLink): string[] {
  const ids = [...(link.postIds ?? [])]
  if (link.postId && !ids.includes(link.postId)) ids.unshift(link.postId)
  return ids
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
  const { catalog, format, seasonCode, posts, user } = useApp()
  const { params } = useRouter()
  const isSanjitsu = fixedType === 'sanjitsu'

  const [query, setQuery] = useState(params.get('q') ?? '')
  const [self1, setSelf1] = useState(params.get('v') ?? params.get('s1') ?? '')
  const [self2, setSelf2] = useState(params.get('s2') ?? '')
  const [self3, setSelf3] = useState(params.get('s3') ?? '')
  const [opp1, setOpp1] = useState(params.get('o1') ?? '')
  const [opp2, setOpp2] = useState(params.get('o2') ?? '')
  const [opp3, setOpp3] = useState(params.get('o3') ?? '')
  const [seasonScope, setSeasonScope] = useState<SeasonScope>('recent2')
  const [formatScope, setFormatScope] = useState<FormatScope>('all')
  const [selectedStyleTags, setSelectedStyleTags] = useState<string[]>([])
  const [listDrafts, setListDrafts] = useState<PostDraft[]>(() =>
    readPostDrafts(isSanjitsu ? 'sanjitsu' : 'deck')
  )

  useEffect(() => {
    setListDrafts(readPostDrafts(isSanjitsu ? 'sanjitsu' : 'deck'))
  }, [isSanjitsu])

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

  const shortLabelFor = (slug: string) => {
    const v = variantBySlug.get(slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
  }
  const seasonNameMap = useMemo(
    () => new Map(catalog.seasons.map((s) => [s.code, s.name])),
    [catalog.seasons]
  )

  const self1MegamiSlug = self1 ? variantBySlug.get(self1)?.megamiSlug : undefined
  const self2MegamiSlug = self2 ? variantBySlug.get(self2)?.megamiSlug : undefined
  const self3MegamiSlug = self3 ? variantBySlug.get(self3)?.megamiSlug : undefined
  const opp1MegamiSlug = opp1 ? variantBySlug.get(opp1)?.megamiSlug : undefined
  const opp2MegamiSlug = opp2 ? variantBySlug.get(opp2)?.megamiSlug : undefined

  const selectedSelfSlugs = useMemo(
    () => [...new Set((isSanjitsu ? [self1, self2, self3] : [self1, self2]).filter(Boolean))],
    [isSanjitsu, self1, self2, self3]
  )
  const selectedOppSlugs = useMemo(
    () => [...new Set((isSanjitsu ? [opp1, opp2, opp3] : [opp1, opp2]).filter(Boolean))],
    [isSanjitsu, opp1, opp2, opp3]
  )

  const currentSeasonCode = useMemo(() => getCurrentSeasonCode(catalog), [catalog])
  const recent2SeasonCodes = useMemo(() => getRecentSeasonCodes(catalog, 2), [catalog])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return posts.filter((p) => {
      if (formatScope === 'current' && p.format !== format) return false
      if (seasonScope === 'current' && p.seasonCode !== currentSeasonCode) return false
      if (seasonScope === 'recent2' && !recent2SeasonCodes.has(p.seasonCode)) return false
      if (p.postType !== fixedType) return false
      if (selectedSelfSlugs.some((s) => !p.selfVariants.includes(s))) return false
      if (selectedOppSlugs.some((s) => !p.opponentVariants.includes(s))) return false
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
    formatScope,
    seasonScope,
    currentSeasonCode,
    recent2SeasonCodes,
    fixedType,
    selectedSelfSlugs,
    selectedOppSlugs,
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
    setSeasonScope('recent2')
    setFormatScope('all')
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
          </div>
          <div className="inline-actions">
            <AppLink
              to={isSanjitsu ? '/sanjitsu/new' : '/build/new'}
              className="btn btn-primary"
            >
              {isSanjitsu ? '＋ 三拾一捨選出を投稿' : '＋ 構築案を作成・投稿'}
            </AppLink>
          </div>
        </div>

        {listDrafts.length > 0 && (
          <div className="notice-box info-box mt-sm">
            <div>
              <strong>保存中の下書き（{listDrafts.length}件）</strong>
            </div>
            <ul className="compact-list mt-xs">
              {listDrafts.map((d) => (
                <li key={d.id} className="inline-actions">
                  <span>
                    <strong>{formatDraftDisplayTitle(d, isSanjitsu ? 'sanjitsu' : 'deck', catalog)}</strong>
                    <span className="muted small-text">（{formatDraftSavedAt(d.savedAt)}）</span>
                  </span>
                  <AppLink
                    to={`${isSanjitsu ? '/sanjitsu/new' : '/build/new'}?draft=${encodeURIComponent(d.id)}`}
                    className="btn btn-sm btn-primary"
                  >
                    編集
                  </AppLink>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setListDrafts(deletePostDraft(isSanjitsu ? 'sanjitsu' : 'deck', d.id))
                    }}
                  >
                    削除
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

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
        </div>

        <div className={`filter-grid megami-select-grid ${isSanjitsu ? 'megami-select-grid-3' : ''} mt-sm`}>
          <MegamiVariantSelect
            label="選出メガミ1"
            value={self1}
            onChange={setSelf1}
            megamiList={catalog.megami}
            availableVariants={availableVariants}
            excludedMegamiSlugs={[self2MegamiSlug, isSanjitsu ? self3MegamiSlug : undefined]}
            allowEmpty
            emptyLabel="指定なし"
          />
          <MegamiVariantSelect
            label="選出メガミ2"
            value={self2}
            onChange={setSelf2}
            megamiList={catalog.megami}
            availableVariants={availableVariants}
            excludedMegamiSlugs={[self1MegamiSlug, isSanjitsu ? self3MegamiSlug : undefined]}
            allowEmpty
            emptyLabel="指定なし"
          />
          {isSanjitsu && (
            <MegamiVariantSelect
              label="選出メガミ3"
              value={self3}
              onChange={setSelf3}
              megamiList={catalog.megami}
              availableVariants={availableVariants}
              excludedMegamiSlugs={[self1MegamiSlug, self2MegamiSlug]}
              allowEmpty
              emptyLabel="指定なし"
            />
          )}
        </div>

        {!isSanjitsu && (
          <div className="filter-grid megami-select-grid mt-sm">
            <MegamiVariantSelect
              label="想定対面メガミ1"
              value={opp1}
              onChange={setOpp1}
              megamiList={catalog.megami}
              availableVariants={availableVariants}
              excludedMegamiSlugs={[opp2MegamiSlug]}
              allowEmpty
              emptyLabel="指定なし"
            />
            <MegamiVariantSelect
              label="想定対面メガミ2"
              value={opp2}
              onChange={setOpp2}
              megamiList={catalog.megami}
              availableVariants={availableVariants}
              excludedMegamiSlugs={[opp1MegamiSlug]}
              allowEmpty
              emptyLabel="指定なし"
            />
          </div>
        )}

        <SeasonFormatScopeFields
          seasonScope={seasonScope}
          onSeasonScopeChange={setSeasonScope}
          formatScope={formatScope}
          onFormatScopeChange={setFormatScope}
          currentFormatLabel={formatLabel(format)}
        />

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
                  <span className="rating-badge">★ {p.ratingCount}</span>
                  <span className="post-card-author">{p.authorName}</span>
                  <span className="mono muted">{p.createdAt}</span>
                  <span className="mini-tag">{seasonNameMap.get(p.seasonCode) ?? p.seasonCode}</span>
                  <span className="mini-tag">{formatLabel(p.format)}</span>
                </div>
                <h3 className="post-card-title">
                  <AppLink to={`/build/${p.id}`} className="strong-link">
                    {p.title}
                  </AppLink>
                  {(p.styleTags ?? []).map((code) => (
                    <span key={code} className={`mini-tag style-tag style-${code} post-title-tag`}>
                      {styleTagMap.get(code) ?? code}
                    </span>
                  ))}
                </h3>
                <div className="post-card-megami">
                  {p.selfVariants.map((s) => (
                    <AppLink key={s} to={`/megami/${s}`} className="chip-link">
                      {shortLabelFor(s)}
                    </AppLink>
                  ))}
                  {p.postType !== 'sanjitsu' && p.opponentVariants.length > 0 && (
                    <>
                      <span className="post-card-vs">vs</span>
                      {p.opponentVariants.map((s) => (
                        <AppLink key={s} to={`/megami/${s}`} className="chip-link">
                          {shortLabelFor(s)}
                        </AppLink>
                      ))}
                    </>
                  )}
                </div>
                <p className="post-card-excerpt">
                  {p.body.length > 140 ? `${p.body.slice(0, 140)}…` : p.body}
                </p>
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
    resolvedCards,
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
  const [detailPngUrl, setDetailPngUrl] = useState<string | null>(null)
  const [generatingDetailPng, setGeneratingDetailPng] = useState(false)
  const [detailShareMsg, setDetailShareMsg] = useState<string | null>(null)
  const [detailShareOpen, setDetailShareOpen] = useState(false)
  const [copiedDetailUrl, setCopiedDetailUrl] = useState(false)
  const detailCanvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    setDetailPngUrl(null)
    setDetailShareMsg(null)
    setDetailShareOpen(false)
  }, [id])

  useEffect(() => {
    if (!post) return
    const megamiMapLocal = new Map(catalog.megami.map((m) => [m.slug, m]))
    const pairLabel = post.selfVariants
      .map((slug) => {
        const v = catalog.variants.find((x) => x.slug === slug)
        const m = v ? megamiMapLocal.get(v.megamiSlug) : undefined
        return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
      })
      .join(' × ')
    const ogpTitle = pairLabel ? `${post.title}（${pairLabel}）` : post.title
    const ogpDescription = buildPostOgpDescription(pairLabel, formatLabel(post.format), post.body)

    if (post.postType !== 'deck' || !post.deck) {
      void uploadPostOgp({
        postId: post.id,
        title: ogpTitle,
        description: ogpDescription,
        postType: post.postType,
        force: false,
      })
      return
    }
    const canvas = detailCanvasRef.current
    if (!canvas) return
    let cancelled = false
    setGeneratingDetailPng(true)
    renderDeckPngDataUrl(canvas, {
      catalog,
      resolvedCards,
      format: post.format,
      seasonCode: post.seasonCode,
      title: post.title,
      body: post.body,
      selfVariants: post.selfVariants,
      opponentVariants: post.opponentVariants,
      deck: post.deck,
    })
      .then((dataUrl) => {
        if (!cancelled && dataUrl) {
          setDetailPngUrl(dataUrl)
          void uploadPostOgp({
            postId: post.id,
            title: ogpTitle,
            description: ogpDescription,
            postType: 'deck',
            imageDataUrl: dataUrl,
            force: false,
          })
        }
      })
      .finally(() => {
        if (!cancelled) setGeneratingDetailPng(false)
      })
    return () => {
      cancelled = true
    }
  }, [post, catalog, resolvedCards])

  useEffect(() => {
    document.title = post ? `${post.title}｜ふるよに徹底攻略` : '投稿が見つかりません'
  }, [post])

  if (!post) {
    return (
      <Layout breadcrumbs={[{ label: '構築・三拾一捨投稿', to: '/build/' }, { label: '不明' }]}>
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
    return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
  }
  const shortLabelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
  }

  const postComments = comments.filter((c) => c.postId === post.id)
  const isBookmarked = bookmarks.includes(post.id)
  const isRated = ratedPostIds.includes(post.id)
  const isOwner = Boolean(user && user.id === post.userId)
  const pairSlug =
    post.postType === 'deck' && post.selfVariants.length >= 2
      ? [...post.selfVariants.slice(0, 2)].sort().join('-vs-')
      : null

  const handleComment = (e: FormEvent) => {
    e.preventDefault()
    if (addComment(post.id, commentBody)) {
      setCommentBody('')
    }
  }

  const postUrl = `${window.location.origin}/build/${post.id}`
  const sharePairText = post.selfVariants.map(shortLabelFor).join(' × ')
  const shareText = `${post.title}（${sharePairText}）｜ふるよに徹底攻略 #ふるよに`
  const currentSeasonCode = getCurrentSeasonCode(catalog)
  const isOldSeason = post.seasonCode !== currentSeasonCode
  const postSeasonName =
    catalog.seasons.find((s) => s.code === post.seasonCode)?.name ?? post.seasonCode
  const currentSeasonName =
    catalog.seasons.find((s) => s.code === currentSeasonCode)?.name ?? currentSeasonCode

  const generateDetailPng = async (): Promise<string | null> => {
    if (post.postType !== 'deck' || !post.deck) return null
    const canvas = detailCanvasRef.current
    if (!canvas || generatingDetailPng) return detailPngUrl
    setGeneratingDetailPng(true)
    try {
      const dataUrl = await renderDeckPngDataUrl(canvas, {
        catalog,
        resolvedCards,
        format: post.format,
        seasonCode: post.seasonCode,
        title: post.title,
        body: post.body,
        selfVariants: post.selfVariants,
        opponentVariants: post.opponentVariants,
        deck: post.deck,
      })
      setDetailPngUrl(dataUrl)
      return dataUrl
    } finally {
      setGeneratingDetailPng(false)
    }
  }

  const copyDetailUrl = () => {
    navigator.clipboard?.writeText(postUrl)
    setCopiedDetailUrl(true)
    setTimeout(() => setCopiedDetailUrl(false), 2000)
  }

  const handleSharePost = async () => {
    setDetailShareMsg(null)
    const dataUrl = post.postType === 'deck' && post.deck
      ? detailPngUrl ?? (await generateDetailPng())
      : null

    if (typeof navigator.share === 'function') {
      try {
        if (dataUrl) {
          const blob = await dataUrlToBlob(dataUrl)
          const file = new File([blob], `yonitetsu-deck-${post.id}.png`, {
            type: 'image/png',
          })
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({
              title: post.title,
              text: shareText,
              url: postUrl,
              files: [file],
            })
            return
          }
        }
        await navigator.share({
          title: post.title,
          text: shareText,
          url: postUrl,
        })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }

    setDetailShareOpen(true)
    copyDetailUrl()
    setDetailShareMsg('投稿URLをクリップボードにコピーしました')
  }

  return (
    <Layout
      activeNav={post.postType === 'sanjitsu' ? 'sanjitsu' : 'build'}
      breadcrumbs={[
        post.postType === 'sanjitsu'
          ? { label: '三拾一捨検索', to: '/sanjitsu/' }
          : { label: '構築案検索', to: '/build/' },
        { label: post.title },
      ]}
    >
      <section className="panel">
        <div className="entity-header">
          <div>
            <div className="inline-actions">
              <span className="mini-tag">{POST_TYPE_LABELS[post.postType]}</span>
              <span className="mini-tag">{formatLabel(post.format)}</span>
              {(post.styleTags ?? []).map((code) => {
                const tagName = catalog.tags.find((t) => t.code === code)?.name ?? code
                return (
                  <span key={code} className={`mini-tag style-tag style-${code}`}>
                    {tagName}
                  </span>
                )
              })}
            </div>
            <h1 className="mt-sm">{post.title}</h1>
            <p className="muted">
              投稿者：{post.authorName} ／ {post.createdAt}（{postSeasonName}）
              {post.forkedFromId && (
                <>
                  {' ／ '}
                  <AppLink to={`/build/${post.forkedFromId}`}>改変元投稿を見る</AppLink>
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
              className={`btn btn-sm btn-icon ${isBookmarked ? 'btn-primary' : ''}`}
              disabled={!user}
              aria-label={isBookmarked ? 'ブックマーク解除' : 'ブックマーク'}
              title={
                !user
                  ? 'ブックマークするにはログインが必要です'
                  : isBookmarked
                    ? 'ブックマーク済み（クリックで解除）'
                    : 'ブックマーク'
              }
              onClick={() => toggleBookmark(post.id)}
            >
              <svg
                viewBox="0 0 24 24"
                width="15"
                height="15"
                fill={isBookmarked ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
            </button>
            <SnsShareButtons
              url={postUrl}
              text={shareText}
              onShare={handleSharePost}
              shareDisabled={generatingDetailPng}
              shareLabel={generatingDetailPng ? '画像準備中...' : 'SNS・チャットで共有'}
            />
            {isOwner && (
              <AppLink to={`/build/${post.id}/edit`} className="btn btn-sm btn-primary">
                編集
              </AppLink>
            )}
            <AppLink
              to={
                post.postType === 'sanjitsu'
                  ? `/sanjitsu/new?fork=${post.id}`
                  : `/build/new?fork=${post.id}`
              }
              className="btn btn-sm"
            >
              改変版を投稿
            </AppLink>
          </div>
        </div>

        <canvas ref={detailCanvasRef} style={{ display: 'none' }} />
        {(detailShareOpen || detailShareMsg) && (
          <div className="notice-box info-box mt-sm">
            {detailShareMsg && <p>{detailShareMsg}</p>}
            <div className="inline-actions mt-xs">
              <button type="button" className="btn btn-sm" onClick={copyDetailUrl}>
                {copiedDetailUrl ? 'URLをコピーしました' : 'URLをコピー'}
              </button>
              {detailPngUrl && (
                <a
                  href={detailPngUrl}
                  download={`yonitetsu-deck-${post.id}.png`}
                  className="btn btn-sm btn-primary"
                >
                  ダウンロード
                </a>
              )}
            </div>
          </div>
        )}

        {isOldSeason && (
          <div className="notice-box warn-box mt-sm">
            <strong>旧シーズンの投稿：</strong>
            この記事は「{postSeasonName}」時点で投稿されたものです。現在の最新シーズン（
            {currentSeasonName}）とはカード性能や禁止・制限が異なる場合があります。
          </div>
        )}

        <div className="kv-inline mt-sm">
          {post.selfVariants.map((s) => (
            <AppLink key={s} to={`/megami/${s}`} className="chip-link">
              {labelFor(s)}
            </AppLink>
          ))}
          {pairSlug && (
            <AppLink to={`/pair/${pairSlug}`} className="chip-link accent">
              組み合わせ
            </AppLink>
          )}
        </div>
        {post.postType !== 'sanjitsu' && post.opponentVariants.length > 0 && (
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
              <h2>強み・選出理由</h2>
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
                    const linkedPosts = getPairLinkPostIds(pair)
                      .map((pid) => posts.find((p) => p.id === pid))
                      .filter((p): p is NonNullable<typeof p> => Boolean(p))
                    return (
                      <tr key={pair.pairKey}>
                        <td>
                          <strong>
                            {labelFor(pair.variantA)} × {labelFor(pair.variantB)}
                          </strong>
                        </td>
                        <td>
                          {linkedPosts.length > 0 ? (
                            <ul className="mini-list">
                              {linkedPosts.map((lp) => (
                                <li key={lp.id}>
                                  <AppLink to={`/build/${lp.id}`} className="strong-link">
                                    {lp.title}
                                  </AppLink>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="muted">未添付</span>
                          )}
                        </td>
                        <td>
                          <AppLink
                            to={`/build/new?s1=${encodeURIComponent(pair.variantA)}&s2=${encodeURIComponent(pair.variantB)}&fromSanjitsu=${encodeURIComponent(post.id)}`}
                            className="btn btn-sm btn-primary"
                          >
                            {linkedPosts.length > 0 ? '別構築案を追加投稿' : '構築案を追加投稿'}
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

      {post.postType === 'deck' && post.deck && (
        <section className="panel">
          {detailPngUrl ? (
            <img src={detailPngUrl} alt="構築画像" className="generated-png-preview mt-sm" />
          ) : (
            <p className="muted mt-sm">画像を生成しています...</p>
          )}
          <div className="panel-header">
            <div className="inline-actions">
              {detailPngUrl && (
                <a
                  href={detailPngUrl}
                  download={`yonitetsu-deck-${post.id}.png`}
                  className="btn btn-sm btn-primary"
                >
                  ダウンロード
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      {post.deck && (() => {
        const deckSlugs = [...post.deck.normals, ...post.deck.trumps]
        const deckItems: VariantCardListItem[] = deckSlugs
          .map((slug) => {
            const c = cardMap.get(slug)
            if (!c) return null
            const matchedVariant =
              post.selfVariants.find((vs) => cardHasVariant(c, vs)) ?? c.variantSlug
            const version = resolveCardVersion(
              catalog,
              c,
              post.format,
              post.seasonCode,
              matchedVariant
            )
            if (!version) return null
            return {
              card: {
                ...c,
                name: version.name ?? c.name,
                reading: version.reading !== undefined ? version.reading : c.reading,
                kind: version.kind ?? c.kind,
                isExtra: version.isExtra !== undefined ? version.isExtra : c.isExtra,
                obtainFrom: version.obtainFrom !== undefined ? version.obtainFrom : c.obtainFrom,
              },
              version,
              tags: catalog.cardVersionTags.filter((t) => t.cardVersionId === version.id),
              ban: catalog.cardBans.find(
                (b) =>
                  b.cardSlug === c.slug &&
                  b.seasonCode === post.seasonCode &&
                  b.format === post.format
              ),
            }
          })
          .filter((x): x is VariantCardListItem => Boolean(x))

        return (
          <section className="panel">
            <h2>採用カード（通常{post.deck.normals.length}・切札{post.deck.trumps.length}）</h2>
            <VariantCardGroupTables items={deckItems} catalog={catalog} />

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
        )
      })()}

      <section className="panel">
        <h2>{post.postType === 'sanjitsu' ? '選出まとめ・補足解説' : '考察・立ち回り解説'}</h2>
        <div className="prose-body">
          {post.body.split('\n').map((line, idx) => (
            <p key={idx}>{line || '\u00A0'}</p>
          ))}
        </div>
      </section>

      <ReferenceLinksSection references={post.references} />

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
          <form onSubmit={handleComment} className="comment-form mt-md">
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

export function BuildCreatePage({
  editPostId,
  fixedType,
}: {
  editPostId?: string
  fixedType?: PostType
}) {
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
    return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
  }

  const effectiveFixedType = editPost?.postType ?? fixedType
  const initialType: PostType =
    effectiveFixedType ??
    forkSource?.postType ??
    (params.get('type') === 'sanjitsu' ? 'sanjitsu' : 'deck')

  const [postType, setPostType] = useState<PostType>(initialType)
  const [prevFixedType, setPrevFixedType] = useState<PostType | undefined>(effectiveFixedType)
  if (effectiveFixedType !== prevFixedType) {
    setPrevFixedType(effectiveFixedType)
    if (effectiveFixedType && postType !== effectiveFixedType) {
      setPostType(effectiveFixedType)
    }
  }
  const [title, setTitle] = useState(
    editPost?.title ?? (forkSource ? `${forkSource.title}（改変）` : '')
  )
  const [self1, setSelf1] = useState(
    editPost?.selfVariants[0] ??
    params.get('s1') ??
    forkSource?.selfVariants[0] ??
    'yurina'
  )
  const [self2, setSelf2] = useState(
    editPost?.selfVariants[1] ??
    params.get('s2') ??
    forkSource?.selfVariants[1] ??
    'saine'
  )
  const [self3, setSelf3] = useState(
    editPost?.selfVariants[2] ??
    params.get('s3') ??
    forkSource?.selfVariants[2] ??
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

  const initialDeck: DeckSelection =
    editPost?.deck ??
    editPost?.variations?.[0]?.deck ??
    forkSource?.deck ??
    forkSource?.variations?.[0]?.deck ??
    { normals: initialNormals, trumps: initialTrumps }

  const [currentDeck, setCurrentDeck] = useState<DeckSelection>(initialDeck)
  const [body, setBody] = useState(editPost?.body ?? forkSource?.body ?? '')
  const [selectedStyleTags, setSelectedStyleTags] = useState<string[]>(
    editPost?.styleTags ?? forkSource?.styleTags ?? []
  )
  const [references, setReferences] = useState<ReferenceLink[]>(
    editPost?.references ?? forkSource?.references ?? []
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
  const [pairPostMap, setPairPostMap] = useState<Record<string, string[]>>(() => {
    const map: Record<string, string[]> = {}
    for (const pl of editPost?.sanjitsu?.pairLinks ?? forkSource?.sanjitsu?.pairLinks ?? []) {
      const ids = getPairLinkPostIds(pl)
      if (ids.length > 0) map[pl.pairKey] = ids
    }
    return map
  })

  const [pngUrl, setPngUrl] = useState<string | null>(null)
  const [generatingPng, setGeneratingPng] = useState(false)
  const [attachSeasonScope, setAttachSeasonScope] = useState<SeasonScope>('recent2')
  const [attachFormatScope, setAttachFormatScope] = useState<FormatScope>('all')
  const [draftSavedMsg, setDraftSavedMsg] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const readDrafts = (): PostDraft[] => {
    if (editPost || forkSource) return []
    return readPostDrafts(postType)
  }
  const [availableDrafts, setAvailableDrafts] = useState<PostDraft[]>(readDrafts)
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null)

  useEffect(() => {
    setAvailableDrafts(readDrafts())
    setActiveDraftId(null)
    setDraftSavedMsg(null)
  }, [postType])

  const applyDraft = (draft: PostDraft, showMsg = true) => {
    setActiveDraftId(draft.id)
    setTitle(draft.title ?? '')
    setBody(draft.body ?? '')
    if (draft.self1) setSelf1(draft.self1)
    if (draft.self2) setSelf2(draft.self2)
    if (draft.self3) setSelf3(draft.self3)
    setOpp1(draft.opp1 ?? '')
    setOpp2(draft.opp2 ?? '')
    if (draft.deck) setCurrentDeck(draft.deck)
    setSelectedStyleTags(draft.selectedStyleTags ?? [])
    setStrengths(draft.strengths ?? '')
    setWeaknesses(draft.weaknesses ?? '')
    setMustBanVariants(draft.mustBanVariants ?? [])
    setBanCriteria(draft.banCriteria ?? '')
    setEasyToBanVariants(draft.easyToBanVariants ?? [])
    setPairPostMap(draft.pairPostMap ?? {})
    setReferences(draft.references ?? [])
    if (showMsg) {
      setDraftSavedMsg('下書きを読み込みました')
      setTimeout(() => setDraftSavedMsg(null), 2500)
    }
  }

  useEffect(() => {
    const draftParam = params.get('draft')
    if (draftParam && !editPost && !forkSource) {
      const drafts = readPostDrafts(postType)
      const target =
        draftParam === '1' ? drafts[0] : drafts.find((d) => d.id === draftParam) ?? drafts[0]
      if (target) {
        applyDraft(target, true)
      }
    }
  }, [postType])

  const saveDraft = () => {
    const now = new Date()
    const savedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`
    const draftId = activeDraftId ?? createDraftId()
    const draft: PostDraft = {
      id: draftId,
      savedAt,
      title,
      body,
      self1,
      self2,
      self3,
      opp1,
      opp2,
      deck: currentDeck,
      selectedStyleTags,
      strengths,
      weaknesses,
      mustBanVariants,
      banCriteria,
      easyToBanVariants,
      pairPostMap,
      references,
    }
    try {
      const next = upsertPostDraft(postType, draft)
      setActiveDraftId(draftId)
      setAvailableDrafts(next)
      setDraftSavedMsg(`下書きを保存しました（${savedAt}）`)
      setTimeout(() => setDraftSavedMsg(null), 3000)
    } catch {
      setDraftSavedMsg('下書きの保存に失敗しました')
    }
  }

  const loadDraft = (draft: PostDraft) => {
    applyDraft(draft, true)
  }

  const removeDraft = (draftId: string) => {
    const next = deletePostDraft(postType, draftId)
    setAvailableDrafts(next)
    if (activeDraftId === draftId) {
      setActiveDraftId(null)
    }
  }

  useEffect(() => {
    if (editPost) {
      document.title = `投稿を編集：${editPost.title}｜ふるよに徹底攻略`
    } else {
      document.title = '構築作成・新規投稿｜ふるよに徹底攻略'
    }
  }, [editPost])

  if (editPostId && !editPost) {
    return (
      <Layout breadcrumbs={[{ label: '構築・三拾一捨投稿', to: '/build/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>編集対象の投稿が見つかりませんでした</h1>
          <AppLink to="/build/">投稿一覧へ戻る</AppLink>
        </section>
      </Layout>
    )
  }

  if (editPost && (!user || user.id !== editPost.userId)) {
    return (
      <Layout breadcrumbs={[{ label: '構築・三拾一捨投稿', to: '/build/' }, { label: editPost.title, to: `/build/${editPost.id}` }, { label: '編集不可' }]}>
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
  const poolCards = useMemo(() => [...self1Pool, ...self2Pool], [self1Pool, self2Pool])

  const validNormalSet = useMemo(
    () =>
      new Set(
        poolCards.filter((c) => c.card.kind === 'normal' && !c.isBanned).map((c) => c.card.slug)
      ),
    [poolCards]
  )
  const validTrumpSet = useMemo(
    () =>
      new Set(
        poolCards.filter((c) => c.card.kind === 'trump' && !c.isBanned).map((c) => c.card.slug)
      ),
    [poolCards]
  )
  const activeDeck: DeckSelection = useMemo(
    () => ({
      normals: currentDeck.normals.filter((s) => validNormalSet.has(s)),
      trumps: currentDeck.trumps.filter((s) => validTrumpSet.has(s)),
    }),
    [currentDeck, validNormalSet, validTrumpSet]
  )

  const self1MegamiSlug = variantBySlug.get(self1)?.megamiSlug
  const self2MegamiSlug = variantBySlug.get(self2)?.megamiSlug
  const self3MegamiSlug = variantBySlug.get(self3)?.megamiSlug
  const opp1MegamiSlug = opp1 ? variantBySlug.get(opp1)?.megamiSlug : undefined
  const opp2MegamiSlug = opp2 ? variantBySlug.get(opp2)?.megamiSlug : undefined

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
    setCurrentDeck(next)
  }

  const toggleCard = (card: ResolvedCard) => {
    if (card.isBanned) return
    const slug = card.card.slug
    if (card.card.kind === 'normal') {
      const exists = activeDeck.normals.includes(slug)
      if (!exists && activeDeck.normals.length >= 7) return
      const next = exists
        ? activeDeck.normals.filter((s) => s !== slug)
        : [...activeDeck.normals, slug]
      updateDeck({ ...activeDeck, normals: next })
    } else if (card.card.kind === 'trump') {
      const exists = activeDeck.trumps.includes(slug)
      if (!exists && activeDeck.trumps.length >= 3) return
      const next = exists
        ? activeDeck.trumps.filter((s) => s !== slug)
        : [...activeDeck.trumps, slug]
      updateDeck({ ...activeDeck, trumps: next })
    }
  }

  const generateDeckPng = async (): Promise<string | null> => {
    const canvas = canvasRef.current
    if (!canvas || generatingPng) return null
    setGeneratingPng(true)
    try {
      const dataUrl = await renderDeckPngDataUrl(canvas, {
        catalog,
        resolvedCards,
        format,
        seasonCode,
        title,
        body,
        selfVariants: selfPairSlugs,
        opponentVariants: [opp1, opp2].filter(Boolean),
        deck: activeDeck,
      })
      setPngUrl(dataUrl)
      return dataUrl
    } finally {
      setGeneratingPng(false)
    }
  }

  const sanjitsuPairs = buildSanjitsuPairs(self1, self2, self3)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!user) return

    if (postType === 'sanjitsu') {
      const pairLinks: SanjitsuPairLink[] = sanjitsuPairs.map((pair) => {
        const ids = pairPostMap[pair.pairKey] ?? []
        return {
          pairKey: pair.pairKey,
          variantA: pair.variantA,
          variantB: pair.variantB,
          postId: ids[0] ?? null,
          postIds: ids,
        }
      })
      const payload = {
        postType: 'sanjitsu' as const,
        format,
        seasonCode,
        title,
        body,
        selfVariants: [...new Set([self1, self2, self3].filter(Boolean))],
        opponentVariants: [],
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
        references: sanitizeReferenceLinks(references),
        forkedFromId: forkSource?.id,
      }
      const saved = editPost ? updatePost(editPost.id, payload) : addPost(payload)
      if (saved) {
        if (!editPost && activeDraftId) removeDraft(activeDraftId)
        const pairLabel = saved.selfVariants.map(labelFor).join(' × ')
        void uploadPostOgp({
          postId: saved.id,
          title: pairLabel ? `${saved.title}（${pairLabel}）` : saved.title,
          description: buildPostOgpDescription(pairLabel, formatLabel(saved.format), saved.body),
          postType: 'sanjitsu',
          force: true,
        })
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
      deck: activeDeck.normals.length > 0 || activeDeck.trumps.length > 0 ? activeDeck : null,
      variations: [],
      sanjitsu: null,
      styleTags: selectedStyleTags,
      references: sanitizeReferenceLinks(references),
      forkedFromId: forkSource?.id,
    }
    const saved = editPost ? updatePost(editPost.id, payload) : addPost(payload)
    if (saved) {
      if (!editPost && activeDraftId) removeDraft(activeDraftId)
      if (!editPost && fromSanjitsuId) {
        attachDeckToSanjitsu(fromSanjitsuId, self1, self2, saved.id)
      }
      const pairLabel = saved.selfVariants.map(labelFor).join(' × ')
      const ogpTitle = pairLabel ? `${saved.title}（${pairLabel}）` : saved.title
      const ogpDescription = buildPostOgpDescription(pairLabel, formatLabel(saved.format), saved.body)
      if (saved.deck) {
        const offscreenCanvas = document.createElement('canvas')
        void renderDeckPngDataUrl(offscreenCanvas, {
          catalog,
          resolvedCards,
          format: saved.format,
          seasonCode: saved.seasonCode,
          title: saved.title,
          body: saved.body,
          selfVariants: saved.selfVariants,
          opponentVariants: saved.opponentVariants,
          deck: saved.deck,
        }).then((dataUrl) =>
          uploadPostOgp({
            postId: saved.id,
            title: ogpTitle,
            description: ogpDescription,
            postType: 'deck',
            imageDataUrl: dataUrl,
            force: true,
          })
        )
      } else {
        void uploadPostOgp({
          postId: saved.id,
          title: ogpTitle,
          description: ogpDescription,
          postType: 'deck',
          force: true,
        })
      }
      navigate(`/build/${saved.id}`)
    }
  }

  return (
    <Layout
      activeNav={postType === 'sanjitsu' ? 'sanjitsu' : 'build'}
      breadcrumbs={[
        postType === 'sanjitsu'
          ? { label: '三拾一捨選出案', to: '/sanjitsu/' }
          : { label: '構築案', to: '/build/' },
        {
          label: editPost
            ? '投稿を編集'
            : postType === 'sanjitsu'
              ? '三拾一捨選出を投稿'
              : '構築案を作成・投稿',
        },
      ]}
    >
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>
              {editPost
                ? '投稿を編集'
                : forkSource
                  ? '改変版投稿を作成'
                  : postType === 'sanjitsu'
                    ? '三拾一捨選出を投稿'
                    : '構築案を作成・投稿'}
              （{formatLabel(format)}）
            </h1>
            <p className="muted">
              {postType === 'deck'
                ? '二柱の通常7＋切札3を選定し、PNG画像出力や構築の公開投稿（要ログイン）が行えます。'
                : '三拾一捨の選出三柱について、強み・弱み・BAN基準・各二柱ペアへのリンクをまとめて投稿できます。'}
            </p>
          </div>
        </div>

        {!editPost && !forkSource && (() => {
          const otherDrafts = availableDrafts.filter((d) => d.id !== activeDraftId)
          if (otherDrafts.length === 0) return null
          return (
            <div className="notice-box info-box mt-sm">
              <div>
                <strong>保存された下書き（{otherDrafts.length}件）</strong>
              </div>
              <ul className="compact-list mt-xs">
                {otherDrafts.map((d) => (
                  <li key={d.id} className="inline-actions">
                    <span>
                      <strong>{formatDraftDisplayTitle(d, postType, catalog)}</strong>
                      <span className="muted small-text">（{formatDraftSavedAt(d.savedAt)}）</span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => loadDraft(d)}
                    >
                      編集
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => removeDraft(d.id)}
                    >
                      削除
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })()}

        {!editPost && !effectiveFixedType && (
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
        <form onSubmit={handleSubmit} className="panel-stack">
          <section className="panel">
            <div className="filter-grid megami-select-grid">
              <MegamiVariantSelect
                label="選出メガミ1"
                value={self1}
                onChange={handleSelf1Change}
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                excludedMegamiSlugs={[self2MegamiSlug]}
              />
              <MegamiVariantSelect
                label="選出メガミ2"
                value={self2}
                onChange={handleSelf2Change}
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                excludedMegamiSlugs={[self1MegamiSlug]}
              />
              <MegamiVariantSelect
                label="想定対面メガミ1"
                value={opp1}
                onChange={setOpp1}
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                excludedMegamiSlugs={[opp2MegamiSlug]}
                allowEmpty
              />
              <MegamiVariantSelect
                label="想定対面メガミ2"
                value={opp2}
                onChange={setOpp2}
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                excludedMegamiSlugs={[opp1MegamiSlug]}
                allowEmpty
              />
            </div>

            {opp1 && opp2 && (
              <div className="inline-actions mt-sm">
                <AppLink to={`/quick/?o1=${opp1}&o2=${opp2}`}>
                  この対面を早見表で見る →
                </AppLink>
              </div>
            )}
          </section>

          <section className="panel">
            <label className="block-label">
              <strong>タイトル</strong>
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
                  <div className="deck-select-list mt-xs">
                    {megamiGroup.normals.map((c) => {
                      const selected = activeDeck.normals.includes(c.card.slug)
                      const disabled = c.isBanned || (!selected && activeDeck.normals.length >= 7)
                      return (
                        <button
                          key={c.card.slug}
                          type="button"
                          className={`deck-select-row card-type-${c.version.cardType}${selected ? ' is-selected' : ''}${disabled ? ' is-banned' : ''}`}
                          onClick={() => toggleCard(c)}
                          disabled={disabled}
                          aria-pressed={selected}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={disabled}
                            readOnly
                            tabIndex={-1}
                            aria-hidden="true"
                          />
                          <strong className="deck-select-name">{c.card.name}</strong>
                          {c.isBanned && <span className="mini-tag ban-tag">禁止</span>}
                          <span className="badge-row">
                            <span className={`type-badge type-${c.version.cardType}`}>
                              {cardTypeSimpleLabel(
                                c.version.cardType,
                                c.version.chargeCost,
                                formatSimpleAttackSummary(c.version)
                              )}
                            </span>
                            {c.version.subtypes.map((s) => (
                              <span key={s} className={`mini-tag sub-${s}`}>
                                {subtypeSimpleLabel(s)}
                              </span>
                            ))}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <h3>切札（{megamiGroup.trumps.length}枚）</h3>
                  <div className="deck-select-list mt-xs">
                    {megamiGroup.trumps.map((c) => {
                      const selected = activeDeck.trumps.includes(c.card.slug)
                      const disabled = c.isBanned || (!selected && activeDeck.trumps.length >= 3)
                      return (
                        <button
                          key={c.card.slug}
                          type="button"
                          className={`deck-select-row card-type-${c.version.cardType}${selected ? ' is-selected' : ''}${disabled ? ' is-banned' : ''}`}
                          onClick={() => toggleCard(c)}
                          disabled={disabled}
                          aria-pressed={selected}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={disabled}
                            readOnly
                            tabIndex={-1}
                            aria-hidden="true"
                          />
                          <strong className="deck-select-name">{c.card.name}</strong>
                          {c.isBanned && <span className="mini-tag ban-tag">禁止</span>}
                          <span className="badge-row">
                            <span className="kind-badge trump">
                              {cardKindSimpleLabel('trump', c.version.flareCost)}
                            </span>
                            <span className={`type-badge type-${c.version.cardType}`}>
                              {cardTypeSimpleLabel(
                                c.version.cardType,
                                c.version.chargeCost,
                                formatSimpleAttackSummary(c.version)
                              )}
                            </span>
                            {c.version.subtypes.map((s) => (
                              <span key={s} className={`mini-tag sub-${s}`}>
                                {subtypeSimpleLabel(s)}
                              </span>
                            ))}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </section>
          ))}

          <section className="panel">
            <label className="block-label">
              本文（考察・マリガン・立ち回り等）
              <textarea
                rows={6}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                placeholder="勝ち筋、採用理由、対面別の差し替え等を記述..."
              />
            </label>

            <div className="mt-md">
              <ReferenceLinksEditor value={references} onChange={setReferences} />
            </div>

            {!user && (
              <div className="notice-box info-box mt-md">
                <p>
                  PNG画像出力はログイン不要で利用できます。構築を保存してURL＋画像でSNS・チャットへ共有するにはアカウント連携が必要です。
                </p>
                <div className="inline-actions mt-sm">
                  <button type="button" className="btn btn-sm btn-primary" onClick={openAuthModal}>
                    ログイン / 新規登録を開く
                  </button>
                </div>
              </div>
            )}

            <div className="inline-actions mt-md">
              <button type="submit" className="btn btn-primary" disabled={!user}>
                {editPost
                  ? '変更を保存する'
                  : user
                    ? '構築案を公開する'
                    : '構築案を公開する（要ログイン）'}
              </button>
              {!editPost && (
                <button type="button" className="btn" onClick={saveDraft}>
                  下書きを保存
                </button>
              )}
              <button
                type="button"
                className="btn"
                onClick={generateDeckPng}
                disabled={generatingPng}
              >
                {generatingPng ? 'PNG生成中...' : 'PNG画像を生成'}
              </button>
              {draftSavedMsg && <span className="muted">{draftSavedMsg}</span>}
            </div>
          </section>

          <canvas ref={canvasRef} style={{ display: 'none' }} />
          {pngUrl && (
            <section className="panel">
              <h2>生成された構築画像（PNG）</h2>
              <img src={pngUrl} alt="眼前構築画像" className="generated-png-preview mt-sm" />
              <div className="inline-actions mt-sm">
                <a
                  href={pngUrl}
                  download={`yonitetsu-deck-${self1}-${self2}.png`}
                  className="btn btn-sm btn-primary"
                >
                  ダウンロード
                </a>
              </div>
            </section>
          )}
        </form>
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
            <div className="filter-grid megami-select-grid megami-select-grid-3">
              <MegamiVariantSelect
                label="メガミ1"
                value={self1}
                onChange={setSelf1}
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                excludedMegamiSlugs={[self2MegamiSlug, self3MegamiSlug]}
              />
              <MegamiVariantSelect
                label="メガミ2"
                value={self2}
                onChange={setSelf2}
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                excludedMegamiSlugs={[self1MegamiSlug, self3MegamiSlug]}
              />
              <MegamiVariantSelect
                label="メガミ3"
                value={self3}
                onChange={setSelf3}
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                excludedMegamiSlugs={[self1MegamiSlug, self2MegamiSlug]}
              />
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
              <MegamiVariantFilterList
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                selectedSlugs={mustBanVariants}
                onToggle={(slug) =>
                  setMustBanVariants((prev) =>
                    prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug]
                  )
                }
                className="megami-filter-list mt-sm"
              />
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
              <SeasonFormatScopeFields
                seasonScope={attachSeasonScope}
                onSeasonScopeChange={setAttachSeasonScope}
                formatScope={attachFormatScope}
                onFormatScopeChange={setAttachFormatScope}
                currentFormatLabel={formatLabel(format)}
              />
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
                      const currentSeason = getCurrentSeasonCode(catalog)
                      const recent2Seasons = getRecentSeasonCodes(catalog, 2)
                      const allPairDecks = posts.filter(
                        (p) =>
                          p.postType === 'deck' &&
                          p.selfVariants.includes(pair.variantA) &&
                          p.selfVariants.includes(pair.variantB)
                      )
                      const candidateDecks = allPairDecks.filter((p) => {
                        if (attachFormatScope === 'current' && p.format !== format) return false
                        if (attachSeasonScope === 'current' && p.seasonCode !== currentSeason) {
                          return false
                        }
                        if (
                          attachSeasonScope === 'recent2' &&
                          !recent2Seasons.has(p.seasonCode)
                        ) {
                          return false
                        }
                        return true
                      })
                      return (
                        <tr key={pair.pairKey}>
                          <td>
                            <strong>
                              {labelFor(pair.variantA)} × {labelFor(pair.variantB)}
                            </strong>
                          </td>
                          <td>
                            <PairDeckAttachmentEditor
                              candidateDecks={candidateDecks}
                              allDecks={allPairDecks}
                              selectedIds={pairPostMap[pair.pairKey] ?? []}
                              onChange={(nextIds) =>
                                setPairPostMap((prev) => ({
                                  ...prev,
                                  [pair.pairKey]: nextIds,
                                }))
                              }
                            />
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

            <div className="mt-md">
              <ReferenceLinksEditor value={references} onChange={setReferences} />
            </div>

            <div className="inline-actions mt-md">
              <button type="submit" className="btn btn-primary" disabled={!user}>
                {editPost
                  ? '変更を保存する'
                  : user
                    ? '三拾一捨選出を公開する（投稿後に各ペアの構築を追加投稿できます）'
                    : '三拾一捨選出を公開する（要ログイン）'}
              </button>
              {!editPost && (
                <button type="button" className="btn" onClick={saveDraft}>
                  下書きを保存
                </button>
              )}
              {draftSavedMsg && <span className="muted">{draftSavedMsg}</span>}
            </div>
          </form>
        </section>
      )}
    </Layout>
  )
}

export function PairAggregatePage({ pairSlug }: { pairSlug?: string }) {
  const { catalog, format, seasonCode, posts } = useApp()

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )

  const parts = pairSlug
    ? pairSlug.split('-vs-').length > 1
      ? pairSlug.split('-vs-')
      : pairSlug.split('-')
    : []
  const [slugA, slugB] = [parts[0] || 'yurina', parts[1] || 'saine']

  const variantBySlug = useMemo(
    () => new Map(catalog.variants.map((v) => [v.slug, v])),
    [catalog.variants]
  )
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const megamiSlugA = variantBySlug.get(slugA)?.megamiSlug
  const megamiSlugB = variantBySlug.get(slugB)?.megamiSlug

  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
  }

  const updatePair = (nextA: string, nextB: string) => {
    if (!nextA || !nextB) return
    const nextPairSlug = `${nextA}-vs-${nextB}`
    navigate(`/pair/${encodeURIComponent(nextPairSlug)}`, { replace: true, scroll: false })
  }

  useEffect(() => {
    document.title = `${labelFor(slugA)} × ${labelFor(slugB)} 組み合わせ｜ふるよに徹底攻略`
  }, [slugA, slugB])

  const pairPosts = posts.filter(
    (p) =>
      p.format === format &&
      p.selfVariants.includes(slugA) &&
      p.selfVariants.includes(slugB)
  )

  const PAIR_LIST_LIMIT = 5
  const deckListPosts = pairPosts.filter((p) => p.postType === 'deck')
  const sanjitsuListPosts = pairPosts.filter((p) => p.postType === 'sanjitsu')
  const deckPosts = pairPosts.filter((p) => p.postType === 'deck' && p.deck)
  const pairCards = catalog.cards.filter(
    (c) =>
      (cardHasVariant(c, slugA) || cardHasVariant(c, slugB)) &&
      (c.kind === 'normal' || c.kind === 'trump') &&
      !c.isExtra
  )

  return (
    <Layout breadcrumbs={[{ label: '組み合わせ' }, { label: `${labelFor(slugA)} × ${labelFor(slugB)}` }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>
              {labelFor(slugA)} × {labelFor(slugB)}（自動集約ページ）
            </h1>
            <p className="muted">
              ペア考察は編集コンテンツにせず、投稿・採用率を自動集約して表示します（設計方針 1.3）。
            </p>
          </div>
          <div className="inline-actions">
            <AppLink to={`/build/new?s1=${slugA}&s2=${slugB}`} className="btn btn-sm btn-primary">
              構築作成・投稿
            </AppLink>
            <AppLink to={`/quick/?o1=${slugA}&o2=${slugB}`} className="btn btn-sm">
              早見表で見る
            </AppLink>
          </div>
        </div>

        <div className="filter-grid megami-select-grid mt-md">
          <MegamiVariantSelect
            label="メガミ1"
            value={slugA}
            onChange={(nextA) => updatePair(nextA, slugB)}
            megamiList={catalog.megami}
            availableVariants={availableVariants}
            excludedMegamiSlugs={[megamiSlugB]}
          />
          <MegamiVariantSelect
            label="メガミ2"
            value={slugB}
            onChange={(nextB) => updatePair(slugA, nextB)}
            megamiList={catalog.megami}
            availableVariants={availableVariants}
            excludedMegamiSlugs={[megamiSlugA]}
          />
        </div>
      </section>

      <section className="grid-2">
        <div className="filter-sections">
          <div className="panel">
            <div className="panel-header">
              <h2>このペアの構築（{deckListPosts.length}件）</h2>
              <span className="auto-label">自動集約</span>
            </div>
            {deckListPosts.length === 0 ? (
              <p className="muted">このペアの構築案はまだありません。</p>
            ) : (
              <>
                <ul className="compact-list">
                  {deckListPosts.slice(0, PAIR_LIST_LIMIT).map((p) => (
                    <li key={p.id}>
                      <AppLink to={`/build/${p.id}`} className="strong-link">
                        {p.title}
                      </AppLink>
                      <div className="list-meta">
                        {p.authorName} / ★{p.ratingCount}
                      </div>
                    </li>
                  ))}
                </ul>
                {deckListPosts.length > PAIR_LIST_LIMIT && (
                  <div className="mt-sm">
                    <AppLink
                      to={`/build/?s1=${encodeURIComponent(slugA)}&s2=${encodeURIComponent(slugB)}`}
                      className="btn btn-sm"
                    >
                      もっと見る →
                    </AppLink>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2>このペアを含む三拾一捨選出（{sanjitsuListPosts.length}件）</h2>
              <span className="auto-label">自動集約</span>
            </div>
            {sanjitsuListPosts.length === 0 ? (
              <p className="muted">このペアを含む三拾一捨選出はまだありません。</p>
            ) : (
              <>
                <ul className="compact-list">
                  {sanjitsuListPosts.slice(0, PAIR_LIST_LIMIT).map((p) => (
                    <li key={p.id}>
                      <AppLink to={`/build/${p.id}`} className="strong-link">
                        {p.title}
                      </AppLink>
                      <div className="list-meta">
                        {p.authorName} / ★{p.ratingCount}
                      </div>
                    </li>
                  ))}
                </ul>
                {sanjitsuListPosts.length > PAIR_LIST_LIMIT && (
                  <div className="mt-sm">
                    <AppLink
                      to={`/sanjitsu/?s1=${encodeURIComponent(slugA)}&s2=${encodeURIComponent(slugB)}`}
                      className="btn btn-sm"
                    >
                      もっと見る →
                    </AppLink>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>採用カード集計</h2>
            <span className="auto-label">自動集計</span>
          </div>
          {deckPosts.length === 0 ? (
            <p className="muted">採用集計対象の構築投稿がまだありません。</p>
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

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { MegamiVariantFilterList } from '../components/MegamiVariantFilterList'
import {
  ReferenceLinksEditor,
  ReferenceLinksSection,
  sanitizeReferenceLinks,
} from '../components/ReferenceLinksEditor'
import { RichTextEditor } from '../components/RichTextEditor'
import { SnsShareButtons } from '../components/SnsShareButtons'
import { useApp } from '../context/AppContext'
import {
  formatLabel,
  formatMegamiDisplayName,
  isVariantAvailable,
} from '../engine/counterEngine'
import { AppLink, navigate } from '../router'
import type { ArticleCategory, ReferenceLink } from '../types/domain'
import { sanitizeRichHtml, stripHtmlToText } from '../utils/sanitizeHtml'

const ARTICLE_CATEGORY_LABELS: Record<ArticleCategory, string> = {
  strategy: '立ち回り・戦術',
  matchup: '対面対策',
  beginner: '初心者向け',
  report: '大会レポ・環境考察',
  other: 'その他',
}

const ARTICLE_CATEGORIES: ArticleCategory[] = [
  'strategy',
  'matchup',
  'beginner',
  'report',
  'other',
]

export function ArticleListPage() {
  const { catalog, format, articles, articleComments } = useApp()
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | ArticleCategory>('all')

  useEffect(() => {
    document.title = '攻略記事一覧｜ふるよに徹底攻略'
  }, [])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
  }

  const commentCountMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of articleComments) {
      map.set(c.articleId, (map.get(c.articleId) ?? 0) + 1)
    }
    return map
  }, [articleComments])

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase()
    return articles.filter((a) => {
      if (categoryFilter !== 'all' && a.category !== categoryFilter) return false
      if (!q) return true
      const plain = stripHtmlToText(a.bodyHtml).toLowerCase()
      return (
        a.title.toLowerCase().includes(q) ||
        a.authorName.toLowerCase().includes(q) ||
        plain.includes(q)
      )
    })
  }, [articles, categoryFilter, query])

  return (
    <Layout breadcrumbs={[{ label: '攻略記事' }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>攻略記事（{formatLabel(format)}）</h1>
            <p className="muted">
              立ち回り解説・対面対策・大会レポートなどの自由形式の攻略記事を執筆・閲覧できます。
            </p>
          </div>
          <div className="inline-actions">
            <AppLink to="/articles/new" className="btn btn-primary">
              ＋ 攻略記事を書く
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
        </div>

        <div className="megami-variant-select mt-sm">
          <span className="megami-select-label">カテゴリ</span>
          <div className="megami-filter-toggles" role="group" aria-label="記事カテゴリ">
            <button
              type="button"
              className={`megami-toggle-btn ${categoryFilter === 'all' ? 'active' : ''}`}
              onClick={() => setCategoryFilter('all')}
            >
              すべて
            </button>
            {ARTICLE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`megami-toggle-btn ${categoryFilter === cat ? 'active' : ''}`}
                onClick={() => setCategoryFilter(cat)}
              >
                {ARTICLE_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>記事一覧（{filteredArticles.length}件）</h2>
        {filteredArticles.length === 0 ? (
          <p className="muted mt-sm">
            該当する攻略記事はまだありません。「＋ 攻略記事を書く」から最初の記事を投稿できます。
          </p>
        ) : (
          <div className="post-card-list">
            {filteredArticles.map((a) => {
              const seasonName =
                catalog.seasons.find((s) => s.code === a.seasonCode)?.name ?? a.seasonCode
              const excerpt = stripHtmlToText(a.bodyHtml)
              const cCount = commentCountMap.get(a.id) ?? 0
              return (
                <article key={a.id} className="post-card">
                  <div className="post-card-top">
                    <span className="mini-tag">{ARTICLE_CATEGORY_LABELS[a.category]}</span>
                    <span className="muted small-text">{a.createdAt}</span>
                    <span className="mini-tag">{seasonName}</span>
                    <span className="mini-tag">{formatLabel(a.format)}</span>
                    <span className="post-card-rating">★ {a.ratingCount}</span>
                  </div>
                  <div className="post-card-title-row">
                    <AppLink to={`/articles/${a.id}`} className="post-card-title">
                      {a.title}
                    </AppLink>
                  </div>
                  {a.relatedVariants.length > 0 && (
                    <div className="post-card-megami">
                      {a.relatedVariants.map((vs) => (
                        <span key={vs} className="chip-link">
                          {labelFor(vs)}
                        </span>
                      ))}
                    </div>
                  )}
                  {excerpt && (
                    <p className="post-card-excerpt">
                      {excerpt.length > 120 ? `${excerpt.slice(0, 120)}...` : excerpt}
                    </p>
                  )}
                  <div className="post-card-footer muted small-text">
                    投稿者：{a.authorName} ／ コメント：{cCount}件
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </Layout>
  )
}

export function ArticleDetailPage({ id }: { id: string }) {
  const {
    catalog,
    user,
    openAuthModal,
    articles,
    deleteArticle,
    articleComments,
    addArticleComment,
    ratedArticleIds,
    toggleArticleRating,
  } = useApp()

  const article = articles.find((a) => a.id === id)
  const [commentBody, setCommentBody] = useState('')
  const [shareMsg, setShareMsg] = useState<string | null>(null)

  useEffect(() => {
    document.title = article ? `${article.title}｜ふるよに徹底攻略` : '記事が見つかりません'
  }, [article])

  if (!article) {
    return (
      <Layout breadcrumbs={[{ label: '攻略記事', to: '/articles/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>指定された攻略記事は見つかりませんでした</h1>
          <p>
            <AppLink to="/articles/">攻略記事一覧へ戻る</AppLink>
          </p>
        </section>
      </Layout>
    )
  }

  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
  }

  const seasonName =
    catalog.seasons.find((s) => s.code === article.seasonCode)?.name ?? article.seasonCode
  const isOwner = Boolean(user && user.id === article.userId)
  const isRated = ratedArticleIds.includes(article.id)
  const comments = articleComments.filter((c) => c.articleId === article.id)
  const articleUrl = `${window.location.origin}/articles/${article.id}`
  const shareText = `${article.title}｜ふるよに徹底攻略 #ふるよに`

  const handleShare = async () => {
    setShareMsg(null)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: article.title,
          text: shareText,
          url: articleUrl,
        })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }
    navigator.clipboard?.writeText(articleUrl)
    setShareMsg('記事URLをクリップボードにコピーしました')
    setTimeout(() => setShareMsg(null), 2500)
  }

  const handleDelete = () => {
    if (!window.confirm('この攻略記事を削除しますか？')) return
    if (deleteArticle(article.id)) {
      navigate('/articles/')
    }
  }

  const handleComment = (e: FormEvent) => {
    e.preventDefault()
    if (addArticleComment(article.id, commentBody)) {
      setCommentBody('')
    }
  }

  return (
    <Layout breadcrumbs={[{ label: '攻略記事', to: '/articles/' }, { label: article.title }]}>
      <section className="panel">
        <div className="entity-header">
          <div>
            <div className="inline-actions">
              <span className="mini-tag">{ARTICLE_CATEGORY_LABELS[article.category]}</span>
              <span className="mini-tag">{formatLabel(article.format)}</span>
            </div>
            <h1 className="mt-sm">{article.title}</h1>
            <p className="muted">
              投稿者：{article.authorName} ／ 投稿日：{article.createdAt}（{seasonName}）
              {article.updatedAt && ` ／ 更新日：${article.updatedAt}`}
            </p>
          </div>
          <div className="inline-actions">
            <button
              type="button"
              className={`btn btn-sm ${isRated ? 'btn-primary' : ''}`}
              disabled={!user}
              title={user ? '' : '評価するにはログインが必要です'}
              onClick={() => toggleArticleRating(article.id)}
            >
              ★ 評価 ({article.ratingCount})
            </button>
            {isOwner && (
              <>
                <AppLink to={`/articles/${article.id}/edit`} className="btn btn-sm btn-primary">
                  編集
                </AppLink>
                <button type="button" className="btn btn-sm btn-danger" onClick={handleDelete}>
                  削除
                </button>
              </>
            )}
            <SnsShareButtons url={articleUrl} text={shareText} onShare={handleShare} />
          </div>
        </div>

        {shareMsg && <div className="notice-box info-box mt-sm">{shareMsg}</div>}

        {article.relatedVariants.length > 0 && (
          <div className="kv-inline mt-sm">
            <strong>関連メガミ：</strong>
            {article.relatedVariants.map((s) => (
              <AppLink key={s} to={`/megami/${s}`} className="chip-link">
                {labelFor(s)}
              </AppLink>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <div
          className="article-rich-body"
          dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(article.bodyHtml) }}
        />
      </section>

      <ReferenceLinksSection references={article.references} />

      <section className="panel">
        <h2>コメント（{comments.length}件）</h2>
        {comments.length === 0 ? (
          <p className="muted">まだコメントはありません。</p>
        ) : (
          <ul className="comment-list">
            {comments.map((c) => (
              <li key={c.id} className="comment-item">
                <div className="comment-meta">
                  <strong>{c.authorName}</strong>
                  <span className="muted">{c.createdAt}</span>
                </div>
                <p>{c.body}</p>
              </li>
            ))}
          </ul>
        )}

        {user ? (
          <form onSubmit={handleComment} className="comment-form comment-form-full mt-md">
            <label className="block-label">
              コメントを投稿（{user.name} として）
              <textarea
                rows={3}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                required
                placeholder="記事への感想・質問・補足などを入力..."
                style={{ width: '100%' }}
              />
            </label>
            <button type="submit" className="btn btn-primary mt-sm">
              コメントを送信
            </button>
          </form>
        ) : (
          <div className="notice-box info-box mt-md">
            <p>コメントを投稿するにはログインが必要です。</p>
            <button type="button" className="btn btn-sm btn-primary mt-xs" onClick={openAuthModal}>
              ログイン / 新規登録を開く
            </button>
          </div>
        )}
      </section>
    </Layout>
  )
}

export function ArticleCreatePage({ editArticleId }: { editArticleId?: string }) {
  const {
    catalog,
    format,
    seasonCode,
    user,
    openAuthModal,
    articles,
    addArticle,
    updateArticle,
  } = useApp()

  const editArticle = editArticleId ? articles.find((a) => a.id === editArticleId) : undefined
  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )

  const [category, setCategory] = useState<ArticleCategory>(editArticle?.category ?? 'strategy')
  const [title, setTitle] = useState(editArticle?.title ?? '')
  const [bodyHtml, setBodyHtml] = useState(editArticle?.bodyHtml ?? '')
  const [relatedVariants, setRelatedVariants] = useState<string[]>(
    editArticle?.relatedVariants ?? []
  )
  const [references, setReferences] = useState<ReferenceLink[]>(editArticle?.references ?? [])
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    document.title = editArticle
      ? `記事を編集：${editArticle.title}｜ふるよに徹底攻略`
      : '攻略記事を書く｜ふるよに徹底攻略'
  }, [editArticle])

  if (editArticleId && !editArticle) {
    return (
      <Layout breadcrumbs={[{ label: '攻略記事', to: '/articles/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>編集対象の記事が見つかりませんでした</h1>
          <AppLink to="/articles/">攻略記事一覧へ戻る</AppLink>
        </section>
      </Layout>
    )
  }

  if (editArticle && (!user || user.id !== editArticle.userId)) {
    return (
      <Layout breadcrumbs={[{ label: '攻略記事', to: '/articles/' }, { label: editArticle.title }]}>
        <section className="panel">
          <h1>この記事を編集する権限がありません</h1>
          <AppLink to={`/articles/${editArticle.id}`}>記事詳細へ戻る</AppLink>
        </section>
      </Layout>
    )
  }

  const toggleVariant = (slug: string) => {
    setRelatedVariants((prev) =>
      prev.includes(slug) ? prev.filter((x) => x !== slug) : [...prev, slug]
    )
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!user) {
      openAuthModal()
      return
    }
    if (!title.trim()) {
      setFormError('タイトルを入力してください。')
      return
    }
    if (!stripHtmlToText(bodyHtml)) {
      setFormError('記事本文を入力してください。')
      return
    }

    const payload = {
      category,
      format,
      seasonCode,
      title: title.trim(),
      bodyHtml,
      relatedVariants,
      references: sanitizeReferenceLinks(references),
    }
    const saved = editArticle
      ? updateArticle(editArticle.id, payload)
      : addArticle(payload)
    if (saved) {
      navigate(`/articles/${saved.id}`)
    }
  }

  return (
    <Layout
      breadcrumbs={[
        { label: '攻略記事', to: '/articles/' },
        { label: editArticle ? '記事を編集' : '攻略記事を書く' },
      ]}
    >
      <section className="panel">
        <h1>{editArticle ? '攻略記事を編集' : `攻略記事を書く（${formatLabel(format)}）`}</h1>
        {!user && (
          <div className="notice-box warn-box mt-sm">
            <p>攻略記事の投稿にはログインが必要です。</p>
            <button type="button" className="btn btn-sm btn-primary mt-xs" onClick={openAuthModal}>
              ログイン / 新規登録を開く
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="panel-stack mt-md">
          <div className="megami-variant-select">
            <span className="megami-select-label">カテゴリ</span>
            <div className="megami-filter-toggles" role="group" aria-label="記事カテゴリ">
              {ARTICLE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`megami-toggle-btn ${category === cat ? 'active' : ''}`}
                  onClick={() => setCategory(cat)}
                >
                  {ARTICLE_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          <label className="block-label">
            <strong>タイトル</strong>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="例：対ユリナ《月影落》の返し方と間合管理の基本"
            />
          </label>

          <div>
            <strong className="megami-select-label">関連メガミ（任意・複数選択可）</strong>
            <div className="mt-xs">
              <MegamiVariantFilterList
                megamiList={catalog.megami}
                availableVariants={availableVariants}
                selectedSlugs={relatedVariants}
                onToggle={toggleVariant}
              />
            </div>
          </div>

          <div>
            <strong className="megami-select-label">記事本文（リッチテキスト）</strong>
            <div className="mt-xs">
              <RichTextEditor
                value={bodyHtml}
                onChange={setBodyHtml}
                placeholder="見出し・太字・リスト・引用・リンクなどを使って攻略記事を執筆できます..."
              />
            </div>
          </div>

          <ReferenceLinksEditor value={references} onChange={setReferences} />

          {formError && <div className="notice-box warn-box">{formError}</div>}

          <div className="inline-actions">
            <button type="submit" className="btn btn-primary" disabled={!user}>
              {editArticle ? '変更を保存する' : user ? '記事を公開する' : '記事を公開する（要ログイン）'}
            </button>
            <AppLink to={editArticle ? `/articles/${editArticle.id}` : '/articles/'} className="btn">
              キャンセル
            </AppLink>
          </div>
        </form>
      </section>
    </Layout>
  )
}

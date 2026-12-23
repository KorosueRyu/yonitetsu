import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import rawSeedCatalog from '../data/seedCatalog.json'
import {
  INITIAL_BBS,
  INITIAL_COMMENTS,
  INITIAL_POSTS,
} from '../data/communitySeed'
import {
  formatMegamiDisplayName,
  getCurrentSeasonCode,
  getResolvedCards,
  isVariantAvailable,
} from '../engine/counterEngine'
import type {
  ArticleComment,
  AuthProvidersStatus,
  BbsTopic,
  BuildPost,
  CatalogData,
  FormatCode,
  PopularDisplayItem,
  PopularItemRef,
  PostComment,
  ResolvedCard,
  StrategyArticle,
  UserProfile,
} from '../types/domain'
import { sanitizeRichHtml } from '../utils/sanitizeHtml'

const fallbackCatalog = rawSeedCatalog as unknown as CatalogData

const COOKIE_FMT = 'yonitetsu_fmt'
const LS_THEME = 'yonitetsu_theme'
const LS_SIMPLE_CARD_VIEW = 'yonitetsu_simple_card_view'
const LS_USER = 'yonitetsu_user'
const LS_POSTS = 'yonitetsu_posts_v1'
const LS_COMMENTS = 'yonitetsu_comments_v1'
const LS_BOOKMARKS = 'yonitetsu_bookmarks_v1'
const LS_RATINGS = 'yonitetsu_ratings_v1'
const LS_BBS = 'yonitetsu_bbs_v1'
const LS_ARTICLES = 'yonitetsu_articles_v1'
const LS_ARTICLE_COMMENTS = 'yonitetsu_article_comments_v1'
const LS_ARTICLE_RATINGS = 'yonitetsu_article_ratings_v1'
const LS_QUICK_RECENT = 'yonitetsu_quick_recent_v1'
const LS_PAGE_VIEWS = 'yonitetsu_page_views_v1'

const DEFAULT_POPULAR_REFS: PopularItemRef[] = [
  { itemType: 'card', slug: 'tsukikage-otoshi' },
  { itemType: 'card', slug: 'kuon-no-hana' },
  { itemType: 'card', slug: 'mikiri' },
  { itemType: 'megami', slug: 'yurina' },
  { itemType: 'megami', slug: 'tokoyo' },
]

function isFormatCode(v: string | null): v is FormatCode {
  return v === 'kigen' || v === 'kanzen' || v === 'koten'
}

function readCookie(name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

function writeCookie(name: string, value: string, days = 180) {
  const expires = new Date(Date.now() + days * 86400 * 1000).toUTCString()
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`
}

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

interface AppContextValue {
  catalog: CatalogData
  format: FormatCode
  setFormat: (fmt: FormatCode) => void
  seasonCode: string
  setSeasonCode: (code: string) => void
  resolvedCards: ResolvedCard[]
  theme: 'light' | 'dark'
  toggleTheme: () => void
  setTheme: (t: 'light' | 'dark') => void
  simpleCardView: boolean
  toggleSimpleCardView: () => void
  setSimpleCardView: (v: boolean) => void
  user: UserProfile | null
  authMode: 'api' | 'demo'
  authProviders: AuthProvidersStatus
  authModalOpen: boolean
  openAuthModal: () => void
  closeAuthModal: () => void
  authError: string | null
  clearAuthError: () => void
  loginWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  registerWithEmail: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  startOAuthLogin: (provider: 'google' | 'x' | 'discord') => void
  loginAs: (provider: UserProfile['provider'], name?: string) => void
  logout: () => Promise<void>
  posts: BuildPost[]
  addPost: (post: Omit<BuildPost, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>) => BuildPost | null
  updatePost: (
    postId: string,
    patch: Partial<Omit<BuildPost, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>>
  ) => BuildPost | null
  attachDeckToSanjitsu: (sanjitsuPostId: string, variantA: string, variantB: string, deckPostId: string) => void
  comments: PostComment[]
  addComment: (postId: string, body: string) => boolean
  bookmarks: string[]
  toggleBookmark: (postId: string) => boolean
  ratedPostIds: string[]
  toggleRating: (postId: string) => boolean
  articles: StrategyArticle[]
  addArticle: (
    article: Omit<StrategyArticle, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>
  ) => StrategyArticle | null
  updateArticle: (
    articleId: string,
    patch: Partial<Omit<StrategyArticle, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>>
  ) => StrategyArticle | null
  deleteArticle: (articleId: string) => boolean
  articleComments: ArticleComment[]
  addArticleComment: (articleId: string, body: string) => boolean
  ratedArticleIds: string[]
  toggleArticleRating: (articleId: string) => boolean
  bbsTopics: BbsTopic[]
  addBbsTopic: (category: BbsTopic['category'], title: string, body: string) => boolean
  addBbsReply: (topicId: string, body: string) => boolean
  recentQuickPairs: { v1: string; v2: string }[]
  recordQuickPair: (v1: string, v2: string) => void
  popularItems: PopularDisplayItem[]
  recordPageView: (itemType: 'card' | 'megami', slug: string) => void
  getCardAdoptionRate: (cardSlug: string, variantSlug: string) => { count: number; total: number; pct: number | null }
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<CatalogData>(fallbackCatalog)

  useEffect(() => {
    let cancelled = false
    fetch('/api/catalog.php')
      .then(async (res) => {
        if (!res.ok) return null
        return (await res.json()) as { ok?: boolean; source?: string; catalog?: CatalogData | null }
      })
      .then((data) => {
        if (!cancelled && data?.ok && data.source === 'mysql' && data.catalog) {
          setCatalog(data.catalog)
        }
      })
      .catch(() => {
        // DB未設定またはローカル開発時はバンドル済みシードデータをそのまま使用
      })
    fetch('/api/popular.php?limit=20')
      .then(async (res) => {
        if (!res.ok) return null
        return (await res.json()) as { ok?: boolean; source?: string; items?: PopularItemRef[] }
      })
      .then((data) => {
        if (!cancelled && data?.ok && data.source === 'mysql' && Array.isArray(data.items)) {
          setServerPopularItems(data.items)
        }
      })
      .catch(() => {
        // DB未設定またはローカル開発時はローカル集計＋初期値を使用
      })

    return () => {
      cancelled = true
    }
  }, [])

  const [format, setFormatState] = useState<FormatCode>(() => {
    const params = new URLSearchParams(window.location.search)
    const urlFmt = params.get('fmt')
    if (isFormatCode(urlFmt)) {
      writeCookie(COOKIE_FMT, urlFmt)
      return urlFmt
    }
    const cookieFmt = readCookie(COOKIE_FMT)
    if (isFormatCode(cookieFmt)) return cookieFmt
    return 'kanzen'
  })

  const [seasonCode, setSeasonCodeState] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search)
    const urlSeason = params.get('season')
    if (urlSeason && fallbackCatalog.seasons.some((s) => s.code === urlSeason)) {
      return urlSeason
    }
    return getCurrentSeasonCode(fallbackCatalog)
  })

  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(LS_THEME)
    return saved === 'dark' ? 'dark' : 'light'
  })

  const [simpleCardView, setSimpleCardViewState] = useState<boolean>(() => {
    return localStorage.getItem(LS_SIMPLE_CARD_VIEW) === '1'
  })

  const [user, setUser] = useState<UserProfile | null>(() => loadJsonStorage<UserProfile | null>(LS_USER, null))
  const [authMode, setAuthMode] = useState<'api' | 'demo'>('demo')
  const [communityMode, setCommunityMode] = useState<'api' | 'demo'>('demo')
  const [authProviders, setAuthProviders] = useState<AuthProvidersStatus>({
    email: false,
    google: false,
    x: false,
    discord: false,
  })
  const [csrfToken, setCsrfToken] = useState<string | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [posts, setPosts] = useState<BuildPost[]>(() =>
    loadJsonStorage<BuildPost[]>(LS_POSTS, INITIAL_POSTS).map((p) =>
      (p.postType as string) === 'combo' ? { ...p, postType: 'deck' } : p
    )
  )
  const [comments, setComments] = useState<PostComment[]>(() =>
    loadJsonStorage<PostComment[]>(LS_COMMENTS, INITIAL_COMMENTS)
  )
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadJsonStorage<string[]>(LS_BOOKMARKS, []))
  const [ratedPostIds, setRatedPostIds] = useState<string[]>(() => loadJsonStorage<string[]>(LS_RATINGS, []))
  const [articles, setArticles] = useState<StrategyArticle[]>(() =>
    loadJsonStorage<StrategyArticle[]>(LS_ARTICLES, [])
  )
  const [articleComments, setArticleComments] = useState<ArticleComment[]>(() =>
    loadJsonStorage<ArticleComment[]>(LS_ARTICLE_COMMENTS, [])
  )
  const [ratedArticleIds, setRatedArticleIds] = useState<string[]>(() =>
    loadJsonStorage<string[]>(LS_ARTICLE_RATINGS, [])
  )
  const [bbsTopics, setBbsTopics] = useState<BbsTopic[]>(() => loadJsonStorage<BbsTopic[]>(LS_BBS, INITIAL_BBS))
  const [recentQuickPairs, setRecentQuickPairs] = useState<{ v1: string; v2: string }[]>(() =>
    loadJsonStorage<{ v1: string; v2: string }[]>(LS_QUICK_RECENT, [])
  )
  const [serverPopularItems, setServerPopularItems] = useState<PopularItemRef[]>([])
  const [localViewCounts, setLocalViewCounts] = useState<Record<string, number>>(() =>
    loadJsonStorage<Record<string, number>>(LS_PAGE_VIEWS, {})
  )
  const lastViewRef = useRef<{ key: string; at: number } | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(LS_THEME, theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.simpleCardView = simpleCardView ? 'true' : 'false'
    localStorage.setItem(LS_SIMPLE_CARD_VIEW, simpleCardView ? '1' : '0')
  }, [simpleCardView])

  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search)
      const urlFmt = params.get('fmt')
      if (isFormatCode(urlFmt)) {
        setFormatState(urlFmt)
        writeCookie(COOKIE_FMT, urlFmt)
      }
      const urlSeason = params.get('season')
      if (urlSeason && catalog.seasons.some((s) => s.code === urlSeason)) {
        setSeasonCodeState(urlSeason)
      }
    }
    window.addEventListener('popstate', syncFromUrl)
    return () => window.removeEventListener('popstate', syncFromUrl)
  }, [])

  const setFormat = useCallback((fmt: FormatCode) => {
    setFormatState(fmt)
    writeCookie(COOKIE_FMT, fmt)
    const url = new URL(window.location.href)
    if (url.searchParams.has('fmt')) {
      url.searchParams.set('fmt', fmt)
      window.history.replaceState({}, '', url.pathname + url.search + url.hash)
    }
  }, [])

  const setSeasonCode = useCallback((code: string) => {
    setSeasonCodeState(code)
    const url = new URL(window.location.href)
    if (url.searchParams.has('season')) {
      url.searchParams.set('season', code)
      window.history.replaceState({}, '', url.pathname + url.search + url.hash)
    }
  }, [])

  const setTheme = useCallback((t: 'light' | 'dark') => setThemeState(t), [])
  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'))
  }, [])
  const setSimpleCardView = useCallback((v: boolean) => setSimpleCardViewState(v), [])
  const toggleSimpleCardView = useCallback(() => {
    setSimpleCardViewState((prev) => !prev)
  }, [])

  useEffect(() => {
    let cancelled = false
    const params = new URLSearchParams(window.location.search)
    const errCode = params.get('auth_error')
    if (errCode) {
      const msgMap: Record<string, string> = {
        provider_not_configured: '選択されたSNSログインはサーバー側でまだ設定されていません。',
        oauth_state_mismatch: '認証状態の検証に失敗しました。もう一度お試しください。',
        oauth_failed: 'SNS連携ログインに失敗しました。',
        oauth_unavailable: '現在SNS連携ログインを利用できません。',
        invalid_provider: '無効な認証プロバイダです。',
      }
      setAuthError(msgMap[errCode] ?? 'ログイン処理でエラーが発生しました。')
      setAuthModalOpen(true)
      params.delete('auth_error')
      const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '')
      window.history.replaceState({}, '', cleanUrl)
    }

    fetch('/api/auth/me.php', { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) return null
        return (await res.json()) as {
          ok?: boolean
          mode?: 'api' | 'demo'
          user?: UserProfile | null
          csrfToken?: string | null
          providers?: AuthProvidersStatus
        }
      })
      .then((data) => {
        if (cancelled || !data?.ok) return
        if (data.mode === 'api') {
          setAuthMode('api')
          setCsrfToken(data.csrfToken ?? null)
          if (data.providers) setAuthProviders(data.providers)
          setUser(data.user ?? null)
          localStorage.removeItem(LS_USER)
        }
      })
      .catch(() => {
        // PHP API 未使用のローカル環境ではデモモードのまま動作
      })

    fetch('/api/popular.php?limit=20')
      .then(async (res) => {
        if (!res.ok) return null
        return (await res.json()) as { ok?: boolean; source?: string; items?: PopularItemRef[] }
      })
      .then((data) => {
        if (!cancelled && data?.ok && data.source === 'mysql' && Array.isArray(data.items)) {
          setServerPopularItems(data.items)
        }
      })
      .catch(() => {
        // DB未設定またはローカル開発時はローカル集計＋初期値を使用
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch('/api/community.php', { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) return null
        return (await res.json()) as {
          ok?: boolean
          source?: string
          posts?: BuildPost[]
          comments?: PostComment[]
          articles?: StrategyArticle[]
          articleComments?: ArticleComment[]
          ratedPostIds?: string[]
          bookmarks?: string[]
          ratedArticleIds?: string[]
        }
      })
      .then((data) => {
        if (cancelled || !data?.ok || data.source !== 'mysql') return
        setCommunityMode('api')
        if (Array.isArray(data.posts)) {
          const dbIds = new Set(data.posts.map((p) => p.id))
          setPosts([...data.posts, ...INITIAL_POSTS.filter((p) => !dbIds.has(p.id))])
        }
        if (Array.isArray(data.comments)) {
          const dbCIds = new Set(data.comments.map((c) => c.id))
          setComments([...data.comments, ...INITIAL_COMMENTS.filter((c) => !dbCIds.has(c.id))])
        }
        if (Array.isArray(data.articles)) setArticles(data.articles)
        if (Array.isArray(data.articleComments)) setArticleComments(data.articleComments)
        if (Array.isArray(data.ratedPostIds)) setRatedPostIds(data.ratedPostIds)
        if (Array.isArray(data.bookmarks)) setBookmarks(data.bookmarks)
        if (Array.isArray(data.ratedArticleIds)) setRatedArticleIds(data.ratedArticleIds)
      })
      .catch(() => {
        // DB未設定またはローカル開発時はlocalStorageフォールバックを使用
      })

    return () => {
      cancelled = true
    }
  }, [user?.id])

  const postCommunityApi = useCallback(
    (payload: Record<string, unknown>) => {
      if (communityMode !== 'api') return
      void fetch('/api/community.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
        },
        body: JSON.stringify(payload),
      }).catch(() => {
        // ignore network error
      })
    },
    [communityMode, csrfToken]
  )

  const openAuthModal = useCallback(() => {
    setAuthError(null)
    setAuthModalOpen(true)
  }, [])
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), [])
  const clearAuthError = useCallback(() => setAuthError(null), [])

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        user?: UserProfile
        csrfToken?: string
        error?: string
      }
      if (!res.ok || !data.ok || !data.user) {
        return { ok: false, error: data.error ?? 'ログインに失敗しました。' }
      }
      setUser(data.user)
      if (data.csrfToken) setCsrfToken(data.csrfToken)
      setAuthModalOpen(false)
      setAuthError(null)
      return { ok: true }
    } catch {
      return { ok: false, error: '通信エラーが発生しました。' }
    }
  }, [])

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    try {
      const res = await fetch('/api/auth/register.php', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        user?: UserProfile
        csrfToken?: string
        error?: string
      }
      if (!res.ok || !data.ok || !data.user) {
        return { ok: false, error: data.error ?? 'アカウント登録に失敗しました。' }
      }
      setUser(data.user)
      if (data.csrfToken) setCsrfToken(data.csrfToken)
      setAuthModalOpen(false)
      setAuthError(null)
      return { ok: true }
    } catch {
      return { ok: false, error: '通信エラーが発生しました。' }
    }
  }, [])

  const startOAuthLogin = useCallback((provider: 'google' | 'x' | 'discord') => {
    window.location.href = `/api/auth/oauth_start.php?provider=${encodeURIComponent(provider)}`
  }, [])

  const loginAs = useCallback((provider: UserProfile['provider'], name?: string) => {
    const labelMap: Record<UserProfile['provider'], string> = {
      email: 'メールユーザー',
      google: 'Google連携ミコト',
      x: 'X連携ミコト',
      discord: 'Discord連携ミコト',
      demo: 'デモ投稿者',
    }
    const next: UserProfile = {
      id: `user-${provider}`,
      name: name?.trim() || labelMap[provider],
      provider,
    }
    setUser(next)
    localStorage.setItem(LS_USER, JSON.stringify(next))
    setAuthModalOpen(false)
  }, [])

  const logout = useCallback(async () => {
    if (authMode === 'api') {
      try {
        await fetch('/api/auth/logout.php', {
          method: 'POST',
          credentials: 'same-origin',
          headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
        })
      } catch {
        // 通信失敗時もクライアント状態はリセット
      }
    }
    setUser(null)
    localStorage.removeItem(LS_USER)
  }, [authMode, csrfToken])

  const addPost = useCallback(
    (input: Omit<BuildPost, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>) => {
      if (!user) return null
      const created: BuildPost = {
        ...input,
        id: `post-${Date.now()}`,
        userId: user.id,
        authorName: user.name,
        createdAt: new Date().toISOString().slice(0, 10),
        ratingCount: 0,
      }
      setPosts((prev) => {
        const next = [created, ...prev]
        localStorage.setItem(LS_POSTS, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'create_post', post: created })
      return created
    },
    [user, postCommunityApi]
  )

  const updatePost = useCallback(
    (
      postId: string,
      patch: Partial<Omit<BuildPost, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>>
    ) => {
      if (!user) return null
      const target = posts.find((p) => p.id === postId && p.userId === user.id)
      if (!target) return null
      const updated: BuildPost = { ...target, ...patch }
      setPosts((prev) => {
        const next = prev.map((p) => (p.id === postId && p.userId === user.id ? updated : p))
        localStorage.setItem(LS_POSTS, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'update_post', postId, patch })
      return updated
    },
    [user, posts, postCommunityApi]
  )

  const attachDeckToSanjitsu = useCallback(
    (sanjitsuPostId: string, variantA: string, variantB: string, deckPostId: string) => {
      if (!user) return
      const pairKey = [variantA, variantB].sort().join('--')
      setPosts((prev) => {
        const next = prev.map((p) => {
          if (p.id !== sanjitsuPostId || p.userId !== user.id || p.postType !== 'sanjitsu' || !p.sanjitsu) {
            return p
          }
          const updatedLinks = p.sanjitsu.pairLinks.map((link) => {
            if (link.pairKey !== pairKey) return link
            const existing = [...(link.postIds ?? [])]
            if (link.postId && !existing.includes(link.postId)) existing.unshift(link.postId)
            const nextIds = existing.includes(deckPostId) ? existing : [...existing, deckPostId]
            return {
              ...link,
              postId: nextIds[0] ?? null,
              postIds: nextIds,
            }
          })
          return {
            ...p,
            sanjitsu: {
              ...p.sanjitsu,
              pairLinks: updatedLinks,
            },
          }
        })
        localStorage.setItem(LS_POSTS, JSON.stringify(next))
        return next
      })
      postCommunityApi({
        action: 'attach_deck_to_sanjitsu',
        sanjitsuPostId,
        variantA,
        variantB,
        deckPostId,
      })
    },
    [user, postCommunityApi]
  )

  const addComment = useCallback(
    (postId: string, body: string) => {
      if (!user || !body.trim()) return false
      const nextComment: PostComment = {
        id: `c-${Date.now()}`,
        postId,
        userId: user.id,
        authorName: user.name,
        body: body.trim(),
        createdAt: new Date().toISOString().slice(0, 10),
      }
      setComments((prev) => {
        const next = [...prev, nextComment]
        localStorage.setItem(LS_COMMENTS, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'add_comment', comment: nextComment })
      return true
    },
    [user, postCommunityApi]
  )

  const toggleBookmark = useCallback(
    (postId: string) => {
      if (!user) return false
      setBookmarks((prev) => {
        const next = prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId]
        localStorage.setItem(LS_BOOKMARKS, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'toggle_bookmark', postId })
      return true
    },
    [user, postCommunityApi]
  )

  const toggleRating = useCallback(
    (postId: string) => {
      if (!user) return false
      const already = ratedPostIds.includes(postId)
      const nextRated = already ? ratedPostIds.filter((id) => id !== postId) : [...ratedPostIds, postId]
      setRatedPostIds(nextRated)
      localStorage.setItem(LS_RATINGS, JSON.stringify(nextRated))

      setPosts((prev) => {
        const next = prev.map((p) =>
          p.id === postId ? { ...p, ratingCount: Math.max(0, p.ratingCount + (already ? -1 : 1)) } : p
        )
        localStorage.setItem(LS_POSTS, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'toggle_rating', postId })
      return true
    },
    [user, ratedPostIds, postCommunityApi]
  )

  const addArticle = useCallback(
    (article: Omit<StrategyArticle, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>) => {
      if (!user) return null
      const created: StrategyArticle = {
        ...article,
        title: article.title.trim(),
        bodyHtml: sanitizeRichHtml(article.bodyHtml),
        id: `article-${Date.now()}`,
        userId: user.id,
        authorName: user.name,
        createdAt: new Date().toISOString().slice(0, 10),
        ratingCount: 0,
      }
      setArticles((prev) => {
        const next = [created, ...prev]
        localStorage.setItem(LS_ARTICLES, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'create_article', article: created })
      return created
    },
    [user, postCommunityApi]
  )

  const updateArticle = useCallback(
    (
      articleId: string,
      patch: Partial<Omit<StrategyArticle, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>>
    ) => {
      if (!user) return null
      const target = articles.find((a) => a.id === articleId && a.userId === user.id)
      if (!target) return null
      const sanitizedPatch = {
        ...patch,
        ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
        ...(patch.bodyHtml !== undefined ? { bodyHtml: sanitizeRichHtml(patch.bodyHtml) } : {}),
      }
      const updatedArticle: StrategyArticle = {
        ...target,
        ...sanitizedPatch,
        updatedAt: new Date().toISOString().slice(0, 10),
      }
      setArticles((prev) => {
        const next = prev.map((a) => (a.id === articleId && a.userId === user.id ? updatedArticle : a))
        localStorage.setItem(LS_ARTICLES, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'update_article', articleId, patch: sanitizedPatch })
      return updatedArticle
    },
    [user, articles, postCommunityApi]
  )

  const deleteArticle = useCallback(
    (articleId: string) => {
      if (!user) return false
      const target = articles.find((a) => a.id === articleId && a.userId === user.id)
      if (!target) return false
      setArticles((prev) => {
        const next = prev.filter((a) => a.id !== articleId)
        localStorage.setItem(LS_ARTICLES, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'delete_article', articleId })
      return true
    },
    [user, articles, postCommunityApi]
  )

  const addArticleComment = useCallback(
    (articleId: string, body: string) => {
      if (!user || !body.trim()) return false
      const nextComment: ArticleComment = {
        id: `ac-${Date.now()}`,
        articleId,
        userId: user.id,
        authorName: user.name,
        body: body.trim(),
        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      }
      setArticleComments((prev) => {
        const next = [...prev, nextComment]
        localStorage.setItem(LS_ARTICLE_COMMENTS, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'add_article_comment', comment: nextComment })
      return true
    },
    [user, postCommunityApi]
  )

  const toggleArticleRating = useCallback(
    (articleId: string) => {
      if (!user) return false
      const already = ratedArticleIds.includes(articleId)
      const nextRated = already
        ? ratedArticleIds.filter((id) => id !== articleId)
        : [...ratedArticleIds, articleId]
      setRatedArticleIds(nextRated)
      localStorage.setItem(LS_ARTICLE_RATINGS, JSON.stringify(nextRated))

      setArticles((prev) => {
        const next = prev.map((a) =>
          a.id === articleId ? { ...a, ratingCount: Math.max(0, a.ratingCount + (already ? -1 : 1)) } : a
        )
        localStorage.setItem(LS_ARTICLES, JSON.stringify(next))
        return next
      })
      postCommunityApi({ action: 'toggle_article_rating', articleId })
      return true
    },
    [user, ratedArticleIds, postCommunityApi]
  )

  const addBbsTopic = useCallback(
    (category: BbsTopic['category'], title: string, body: string) => {
      if (!user || !title.trim() || !body.trim()) return false
      const created: BbsTopic = {
        id: `bbs-${Date.now()}`,
        category,
        title: title.trim(),
        authorName: user.name,
        body: body.trim(),
        createdAt: new Date().toISOString().slice(0, 10),
        replies: [],
      }
      setBbsTopics((prev) => {
        const next = [created, ...prev]
        localStorage.setItem(LS_BBS, JSON.stringify(next))
        return next
      })
      return true
    },
    [user]
  )

  const addBbsReply = useCallback(
    (topicId: string, body: string) => {
      if (!user || !body.trim()) return false
      setBbsTopics((prev) => {
        const next = prev.map((t) =>
          t.id === topicId
            ? {
                ...t,
                replies: [
                  ...t.replies,
                  {
                    id: `r-${Date.now()}`,
                    authorName: user.name,
                    body: body.trim(),
                    createdAt: new Date().toISOString().slice(0, 10),
                  },
                ],
              }
            : t
        )
        localStorage.setItem(LS_BBS, JSON.stringify(next))
        return next
      })
      return true
    },
    [user]
  )

  const recordQuickPair = useCallback((v1: string, v2: string) => {
    if (!v1 || !v2 || v1 === v2) return
    const pair = [v1, v2].sort()
    setRecentQuickPairs((prev) => {
      const filtered = prev.filter((p) => !(p.v1 === pair[0] && p.v2 === pair[1]))
      const next = [{ v1: pair[0], v2: pair[1] }, ...filtered].slice(0, 6)
      localStorage.setItem(LS_QUICK_RECENT, JSON.stringify(next))
      return next
    })
  }, [])

  const recordPageView = useCallback((itemType: 'card' | 'megami', slug: string) => {
    if (!slug) return
    const key = `${itemType}:${slug}`
    const now = Date.now()
    if (lastViewRef.current && lastViewRef.current.key === key && now - lastViewRef.current.at < 2000) {
      return
    }
    lastViewRef.current = { key, at: now }

    setLocalViewCounts((prev) => {
      const next = { ...prev, [key]: (prev[key] ?? 0) + 1 }
      try {
        localStorage.setItem(LS_PAGE_VIEWS, JSON.stringify(next))
      } catch {
        // ignore storage quota errors
      }
      return next
    })

    fetch('/api/popular.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemType, slug }),
    }).catch(() => {
      // ignore network/demo-mode errors
    })
  }, [])

  const resolvedCards = useMemo(
    () => getResolvedCards(catalog, format, seasonCode),
    [catalog, format, seasonCode]
  )

  const popularItems = useMemo<PopularDisplayItem[]>(() => {
    const megamiBySlug = new Map(catalog.megami.map((m) => [m.slug, m]))
    const variantBySlug = new Map(catalog.variants.map((v) => [v.slug, v]))
    const resolvedCardBySlug = new Map<string, ResolvedCard>()
    for (const rc of resolvedCards) {
      if (!resolvedCardBySlug.has(rc.card.slug)) {
        resolvedCardBySlug.set(rc.card.slug, rc)
      }
    }

    const resolveItem = (ref: PopularItemRef): PopularDisplayItem | null => {
      if (ref.itemType === 'card') {
        const rc = resolvedCardBySlug.get(ref.slug)
        if (!rc) return null
        const cardName = rc.version.name ?? rc.card.name
        return {
          ...ref,
          to: `/card/${rc.card.slug}`,
          shortLabel: cardName,
          sidebarLabel: `${cardName}（${formatMegamiDisplayName(rc.megami.name, rc.variant)}）`,
        }
      }
      const variant = variantBySlug.get(ref.slug)
      if (!variant || !isVariantAvailable(catalog, variant.slug, format, seasonCode)) return null
      const megami = megamiBySlug.get(variant.megamiSlug)
      if (!megami) return null
      const label = formatMegamiDisplayName(megami.name, variant)
      return {
        ...ref,
        to: `/megami/${variant.slug}`,
        shortLabel: label,
        sidebarLabel: label,
      }
    }

    const localRefs: PopularItemRef[] = Object.entries(localViewCounts)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => {
        const sep = key.indexOf(':')
        const itemType = key.slice(0, sep) as 'card' | 'megami'
        const slug = key.slice(sep + 1)
        return { itemType, slug, viewCount: count }
      })
      .filter((r) => r.itemType === 'card' || r.itemType === 'megami')

    const candidates =
      serverPopularItems.length > 0
        ? [...serverPopularItems, ...localRefs, ...DEFAULT_POPULAR_REFS]
        : [...localRefs, ...DEFAULT_POPULAR_REFS]

    const result: PopularDisplayItem[] = []
    const seen = new Set<string>()
    for (const ref of candidates) {
      const key = `${ref.itemType}:${ref.slug}`
      if (seen.has(key)) continue
      const resolved = resolveItem(ref)
      if (!resolved) continue
      seen.add(key)
      result.push(resolved)
      if (result.length >= 5) break
    }
    return result
  }, [catalog, format, seasonCode, resolvedCards, localViewCounts, serverPopularItems])

  const getCardAdoptionRate = useCallback(
    (cardSlug: string, variantSlug: string) => {
      const relevantPosts = posts.filter(
        (p) => p.format === format && p.deck && p.selfVariants.includes(variantSlug)
      )
      const total = relevantPosts.length
      if (total === 0) return { count: 0, total: 0, pct: null }
      const count = relevantPosts.filter(
        (p) => p.deck?.normals.includes(cardSlug) || p.deck?.trumps.includes(cardSlug)
      ).length
      return { count, total, pct: Math.round((count / total) * 100) }
    },
    [posts, format]
  )

  const value: AppContextValue = {
    catalog,
    format,
    setFormat,
    seasonCode,
    setSeasonCode,
    resolvedCards,
    theme,
    toggleTheme,
    setTheme,
    simpleCardView,
    toggleSimpleCardView,
    setSimpleCardView,
    user,
    authMode,
    authProviders,
    authModalOpen,
    openAuthModal,
    closeAuthModal,
    authError,
    clearAuthError,
    loginWithEmail,
    registerWithEmail,
    startOAuthLogin,
    loginAs,
    logout,
    posts,
    addPost,
    updatePost,
    attachDeckToSanjitsu,
    comments,
    addComment,
    bookmarks,
    toggleBookmark,
    ratedPostIds,
    toggleRating,
    articles,
    addArticle,
    updateArticle,
    deleteArticle,
    articleComments,
    addArticleComment,
    ratedArticleIds,
    toggleArticleRating,
    bbsTopics,
    addBbsTopic,
    addBbsReply,
    recentQuickPairs,
    recordQuickPair,
    popularItems,
    recordPageView,
    getCardAdoptionRate,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}

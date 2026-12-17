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
  INITIAL_VS_VOTES,
} from '../data/communitySeed'
import {
  formatMegamiDisplayName,
  getCurrentSeasonCode,
  getResolvedCards,
  isVariantAvailable,
} from '../engine/counterEngine'
import type {
  AuthProvidersStatus,
  BbsTopic,
  BuildPost,
  CatalogData,
  FormatCode,
  PopularDisplayItem,
  PopularItemRef,
  PostComment,
  ResolvedCard,
  UserProfile,
  VsVoteEntry,
} from '../types/domain'

const fallbackCatalog = rawSeedCatalog as unknown as CatalogData

const COOKIE_FMT = 'yonitetsu_fmt'
const LS_THEME = 'yonitetsu_theme'
const LS_USER = 'yonitetsu_user'
const LS_POSTS = 'yonitetsu_posts_v1'
const LS_COMMENTS = 'yonitetsu_comments_v1'
const LS_BOOKMARKS = 'yonitetsu_bookmarks_v1'
const LS_RATINGS = 'yonitetsu_ratings_v1'
const LS_VS = 'yonitetsu_vs_v1'
const LS_BBS = 'yonitetsu_bbs_v1'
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
  vsVotes: VsVoteEntry[]
  castVsVote: (variantA: string, variantB: string, side: 'a' | 'even' | 'b') => boolean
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

  const [user, setUser] = useState<UserProfile | null>(() => loadJsonStorage<UserProfile | null>(LS_USER, null))
  const [authMode, setAuthMode] = useState<'api' | 'demo'>('demo')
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
  const [vsVotes, setVsVotes] = useState<VsVoteEntry[]>(() => loadJsonStorage<VsVoteEntry[]>(LS_VS, INITIAL_VS_VOTES))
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
      return created
    },
    [user]
  )

  const updatePost = useCallback(
    (
      postId: string,
      patch: Partial<Omit<BuildPost, 'id' | 'userId' | 'authorName' | 'createdAt' | 'ratingCount'>>
    ) => {
      if (!user) return null
      let updated: BuildPost | null = null
      setPosts((prev) => {
        const next = prev.map((p) => {
          if (p.id !== postId || p.userId !== user.id) return p
          updated = { ...p, ...patch }
          return updated
        })
        if (updated) {
          localStorage.setItem(LS_POSTS, JSON.stringify(next))
        }
        return next
      })
      return updated
    },
    [user]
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
          const updatedLinks = p.sanjitsu.pairLinks.map((link) =>
            link.pairKey === pairKey ? { ...link, postId: deckPostId } : link
          )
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
    },
    [user]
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
      return true
    },
    [user]
  )

  const toggleBookmark = useCallback(
    (postId: string) => {
      if (!user) return false
      setBookmarks((prev) => {
        const next = prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId]
        localStorage.setItem(LS_BOOKMARKS, JSON.stringify(next))
        return next
      })
      return true
    },
    [user]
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
      return true
    },
    [user, ratedPostIds]
  )

  const castVsVote = useCallback(
    (variantA: string, variantB: string, side: 'a' | 'even' | 'b') => {
      if (!user) return false
      setVsVotes((prev) => {
        const idx = prev.findIndex(
          (v) =>
            (v.variantA === variantA && v.variantB === variantB) ||
            (v.variantA === variantB && v.variantB === variantA)
        )
        let next: VsVoteEntry[]
        if (idx === -1) {
          next = [
            ...prev,
            {
              variantA,
              variantB,
              aWins: side === 'a' ? 1 : 0,
              even: side === 'even' ? 1 : 0,
              bWins: side === 'b' ? 1 : 0,
            },
          ]
        } else {
          next = prev.map((entry, i) => {
            if (i !== idx) return entry
            const flipped = entry.variantA !== variantA
            const mappedSide = !flipped ? side : side === 'a' ? 'b' : side === 'b' ? 'a' : 'even'
            return {
              ...entry,
              aWins: entry.aWins + (mappedSide === 'a' ? 1 : 0),
              even: entry.even + (mappedSide === 'even' ? 1 : 0),
              bWins: entry.bWins + (mappedSide === 'b' ? 1 : 0),
            }
          })
        }
        localStorage.setItem(LS_VS, JSON.stringify(next))
        return next
      })
      return true
    },
    [user]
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
    vsVotes,
    castVsVote,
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

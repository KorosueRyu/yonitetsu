import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useApp } from '../context/AppContext'
import {
  formatLabel,
  getVariantShortCode,
  hasPrereleaseContent,
  isVariantAvailable,
} from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import type { FormatCode } from '../types/domain'

const FORMAT_LIST: { code: FormatCode; label: string; desc: string }[] = [
  { code: 'kigen', label: '起源戦', desc: '再演オリジンのみ' },
  { code: 'kanzen', label: '完全戦', desc: '再演全メガミ＋アナザー' },
  { code: 'koten', label: '古典戦', desc: '新幕プール含む全メガミ' },
]

export interface BreadcrumbItem {
  label: string
  to?: string
}

export function Layout({
  breadcrumbs,
  activeNav,
  children,
}: {
  breadcrumbs?: BreadcrumbItem[]
  activeNav?: 'build' | 'sanjitsu'
  children: ReactNode
}) {
  const {
    catalog,
    format,
    setFormat,
    seasonCode,
    setSeasonCode,
    theme,
    toggleTheme,
    simpleCardView,
    toggleSimpleCardView,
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
    popularItems,
  } = useApp()
  const { pathname } = useRouter()
  const [headerQuery, setHeaderQuery] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login')
  const [authName, setAuthName] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authSubmitting, setAuthSubmitting] = useState(false)
  const [localAuthError, setLocalAuthError] = useState<string | null>(null)
  const [mobileFloating, setMobileFloating] = useState(false)
  const [slotHeight, setSlotHeight] = useState<number>(0)
  const controlsRef = useRef<HTMLDivElement | null>(null)
  const lastScrollYRef = useRef(0)

  useEffect(() => {
    lastScrollYRef.current = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      const prev = lastScrollYRef.current
      if (window.innerWidth > 720 || y <= 140) {
        setMobileFloating(false)
      } else if (y < prev - 4) {
        if (controlsRef.current && !mobileFloating) {
          setSlotHeight(controlsRef.current.offsetHeight)
        }
        setMobileFloating(true)
      } else if (y > prev + 4) {
        setMobileFloating(false)
      }
      lastScrollYRef.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [mobileFloating])

  const availableVariants = catalog.variants.filter((v) =>
    isVariantAvailable(catalog, v.slug, format, seasonCode)
  )
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const showPrerelease = hasPrereleaseContent(catalog)
  const releasedSeasons = catalog.seasons.filter((s) => !s.isUnreleased)

  const handleSearch = (e: FormEvent) => {
    e.preventDefault()
    const q = headerQuery.trim()
    navigate(q ? `/card/?q=${encodeURIComponent(q)}` : '/card/')
  }

  return (
    <div className="site-shell">
      {/* 最上部ユーティリティバー（フォーマットタブ・シーズン・アカウント） */}
      <header className="site-header">
        <div className="header-top container">
          <div className="brand-block">
            <AppLink to="/" className="brand-title">
              ふるよに徹底攻略
            </AppLink>
          </div>

          <div
            className="mobile-controls-slot"
            style={mobileFloating && slotHeight > 0 ? { minHeight: slotHeight } : undefined}
          >
            <div
              ref={controlsRef}
              className={`header-controls${mobileFloating ? ' is-mobile-floating' : ''}`}
            >
              <div className="format-tabs" role="tablist" aria-label="対戦フォーマット切替">
                {FORMAT_LIST.map((f) => (
                  <button
                    key={f.code}
                    type="button"
                    role="tab"
                    aria-selected={format === f.code}
                    title={f.desc}
                    className={`format-tab ${format === f.code ? 'active' : ''}`}
                    onClick={() => setFormat(f.code)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <label className="season-select-wrap">
                <span className="sr-only">シーズン選択</span>
                <select
                  value={seasonCode}
                  onChange={(e) => setSeasonCode(e.target.value)}
                  aria-label="シーズン"
                  className="select-compact"
                >
                  {releasedSeasons.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="btn btn-sm btn-theme-toggle"
                onClick={toggleTheme}
                title="ライト／ダーク表示切替"
              >
                {theme === 'dark' ? '☀ ライト' : '🌙 ダーク'}
              </button>

              <button
                type="button"
                className={`btn btn-sm btn-simple-toggle ${simpleCardView ? 'btn-primary' : ''}`}
                onClick={toggleSimpleCardView}
                aria-pressed={simpleCardView}
                title="カードリストのシンプル表示切替"
              >
                <span className="mobile-hide">{simpleCardView ? 'シンプル:ON' : 'シンプル表示'}</span>
                <span className="mobile-only-inline">{simpleCardView ? 'シンプルON' : 'シンプル'}</span>
              </button>

              <form className="header-search mobile-only-search" onSubmit={handleSearch}>
                <input
                  type="search"
                  value={headerQuery}
                  onChange={(e) => setHeaderQuery(e.target.value)}
                  placeholder="カード名検索"
                  aria-label="カード名・メガミ名で検索"
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  検索
                </button>
              </form>

              {user ? (
                <div className="user-pill">
                  <AppLink to={`/user/${user.id}`}>{user.name}</AppLink>
                  <button type="button" className="btn-link" onClick={logout}>
                    ログアウト
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-primary btn-auth-toggle"
                  onClick={() => (authModalOpen ? closeAuthModal() : openAuthModal())}
                >
                  <span className="mobile-hide">ログイン / 新規登録</span>
                  <span className="mobile-only-inline">ログイン</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 検索バー＋メインナビ */}
        <div className="header-nav-wrap">
          <div className="container header-nav-inner">
            <nav className="main-nav" aria-label="メインナビゲーション">
              <AppLink to="/" className={pathname === '/' ? 'active' : ''}>
                トップ
              </AppLink>
              <AppLink to="/megami/" className={pathname.startsWith('/megami') ? 'active' : ''}>
                メガミ図鑑
              </AppLink>
              <AppLink to="/card/" className={pathname.startsWith('/card') ? 'active' : ''}>
                カード図鑑
              </AppLink>
              <AppLink to="/quick/" className={pathname.startsWith('/quick') ? 'active' : ''}>
                対戦早見表
              </AppLink>
              <AppLink
                to="/build/"
                className={
                  activeNav
                    ? activeNav === 'build'
                      ? 'active'
                      : ''
                    : pathname.startsWith('/build') || pathname.startsWith('/tool/simulator')
                      ? 'active'
                      : ''
                }
              >
                構築
              </AppLink>
              <AppLink
                to="/sanjitsu/"
                className={
                  activeNav
                    ? activeNav === 'sanjitsu'
                      ? 'active'
                      : ''
                    : pathname.startsWith('/sanjitsu')
                      ? 'active'
                      : ''
                }
              >
                三拾一捨
              </AppLink>
              <AppLink to="/pair/" className={pathname.startsWith('/pair') ? 'active' : ''}>
                組み合わせ
              </AppLink>
              <AppLink to="/articles/" className={pathname.startsWith('/articles') ? 'active' : ''}>
                攻略記事
              </AppLink>
              {showPrerelease && (
                <AppLink to="/prerelease/" className={pathname.startsWith('/prerelease') ? 'active' : ''}>
                  プレリリース
                </AppLink>
              )}
              <AppLink to="/guide/" className={pathname.startsWith('/guide') ? 'active' : ''}>
                初心者
              </AppLink>
              <AppLink to="/qa/" className={pathname.startsWith('/qa') ? 'active' : ''}>
                Q&A
              </AppLink>
            </nav>

            <form className="header-search mobile-hide" onSubmit={handleSearch}>
              <input
                type="search"
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder="カード名・メガミ名で検索"
                aria-label="カード名・メガミ名で検索"
              />
              <button type="submit" className="btn btn-primary btn-sm">
                検索
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* アカウント連携モーダル（投稿・評価・コメント用） */}
      {authModalOpen && !user && (
        <div className="auth-banner container">
          <div className="panel auth-modal-panel">
            <div className="panel-header">
              <strong>アカウント連携（ログイン・新規登録）</strong>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  clearAuthError()
                  setLocalAuthError(null)
                  closeAuthModal()
                }}
              >
                閉じる
              </button>
            </div>
            <p className="muted">
              閲覧はログイン不要で自由に行えます。投稿・評価・コメントにはアカウント連携が必要です。
              {authMode === 'demo' && '（※現在はPHP API未接続のためローカル検証モードで動作します）'}
            </p>

            {(authError || localAuthError) && (
              <div className="notice-box err-box mb-sm" role="alert">
                {localAuthError ?? authError}
              </div>
            )}

            {authMode === 'api' && (
              <>
                <div className="subtab-bar mb-sm">
                  <div className="tab-group">
                    <button
                      type="button"
                      className={`tab-btn ${authTab === 'login' ? 'active' : ''}`}
                      onClick={() => {
                        setAuthTab('login')
                        setLocalAuthError(null)
                      }}
                    >
                      ログイン
                    </button>
                    <button
                      type="button"
                      className={`tab-btn ${authTab === 'register' ? 'active' : ''}`}
                      onClick={() => {
                        setAuthTab('register')
                        setLocalAuthError(null)
                      }}
                    >
                      新規登録
                    </button>
                  </div>
                </div>

                <form
                  className="auth-form"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    setLocalAuthError(null)
                    clearAuthError()
                    setAuthSubmitting(true)
                    const res =
                      authTab === 'login'
                        ? await loginWithEmail(authEmail, authPassword)
                        : await registerWithEmail(authName, authEmail, authPassword)
                    setAuthSubmitting(false)
                    if (!res.ok) {
                      setLocalAuthError(res.error ?? '認証に失敗しました。')
                    } else {
                      setAuthPassword('')
                    }
                  }}
                >
                  <div className="filter-grid">
                    {authTab === 'register' && (
                      <label>
                        表示名
                        <input
                          type="text"
                          value={authName}
                          onChange={(e) => setAuthName(e.target.value)}
                          placeholder="例: ユリナ使い"
                          maxLength={40}
                          required
                        />
                      </label>
                    )}
                    <label>
                      メールアドレス
                      <input
                        type="email"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                      />
                    </label>
                    <label>
                      パスワード（8文字以上）
                      <input
                        type="password"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        minLength={8}
                        required
                      />
                    </label>
                  </div>
                  <div className="inline-actions mt-sm">
                    <button type="submit" className="btn btn-sm btn-primary" disabled={authSubmitting}>
                      {authSubmitting
                        ? '処理中...'
                        : authTab === 'login'
                          ? 'メールアドレスでログイン'
                          : 'この内容で新規登録'}
                    </button>
                  </div>
                </form>
              </>
            )}

            <div className="subtab-bar mt-md">
              <div className="inline-actions">
                <span className="muted small-text">SNS連携：</span>
                {(['google', 'x', 'discord'] as const).map((prov) => {
                  const labels = { google: 'Google', x: 'X', discord: 'Discord' }
                  if (authMode === 'api') {
                    const enabled = authProviders[prov]
                    return (
                      <button
                        key={prov}
                        type="button"
                        className="btn btn-sm"
                        disabled={!enabled}
                        title={
                          enabled
                            ? `${labels[prov]}でログイン`
                            : `サーバー側 .env で ${labels[prov]} OAuth を設定すると利用できます`
                        }
                        onClick={() => startOAuthLogin(prov)}
                      >
                        {labels[prov]}で連携{!enabled ? '（未設定）' : ''}
                      </button>
                    )
                  }
                  return (
                    <button
                      key={prov}
                      type="button"
                      className="btn btn-sm"
                      onClick={() => loginAs(prov)}
                    >
                      {labels[prov]}で連携（ローカル検証）
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2カラム本体（左：ポケ徹風カテゴリ目次 / 右：メインコンテンツ） */}
      <div className="container site-body">
        <div className="mobile-sidebar-toggle">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSidebarOpen((v) => !v)}
          >
            {sidebarOpen ? '▲ 目次を閉じる' : '▼ サイト目次・メガミ一覧を開く'}
          </button>
        </div>

        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="カテゴリ目次">
          <section className="side-box">
            <h2 className="side-title">よく表示される項目</h2>
            <ul className="side-list">
              {popularItems.map((item) => (
                <li key={`${item.itemType}:${item.slug}`}>
                  <AppLink to={item.to}>{item.sidebarLabel}</AppLink>
                </li>
              ))}
            </ul>
          </section>

          <section className="side-box">
            <h2 className="side-title">
              メガミ図鑑 <small>({formatLabel(format)})</small>
            </h2>
            <ul className="side-list">
              {availableVariants.map((v) => {
                const m = megamiMap.get(v.megamiSlug)
                if (!m) return null
                return (
                  <li key={v.slug}>
                    <AppLink to={`/megami/${v.slug}`}>
                      <span className="side-megami-label">
                        <span>{m.name}</span>
                        <span className="side-variant-code">{getVariantShortCode(v)}</span>
                        {v.weapon && <span>【{v.weapon}】</span>}
                      </span>
                      {v.variantType !== 'origin' && v.title && (
                        <span className="side-sub">{v.title}</span>
                      )}
                    </AppLink>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="side-box">
            <h2 className="side-title">フォーマット別一覧</h2>
            <ul className="side-list">
              <li>
                <AppLink to="/format/kigen">起源戦</AppLink>
              </li>
              <li>
                <AppLink to="/format/kanzen">完全戦</AppLink>
              </li>
              <li>
                <AppLink to="/format/koten">古典戦</AppLink>
              </li>
              <li>
                <AppLink to="/set/">収録セット一覧</AppLink>
              </li>
            </ul>
          </section>

          <section className="side-box">
            <h2 className="side-title">対戦・構築ツール</h2>
            <ul className="side-list">
              <li>
                <AppLink to="/quick/">対戦早見表</AppLink>
              </li>
              <li>
                <AppLink to="/build/new">構築案を作成・投稿</AppLink>
              </li>
              <li>
                <AppLink to="/articles/">攻略記事一覧</AppLink>
              </li>
              <li>
                <AppLink to="/sanjitsu/new">三拾一捨選出を投稿</AppLink>
              </li>
              <li>
                <AppLink to="/build/">構築案検索</AppLink>
              </li>
              <li>
                <AppLink to="/sanjitsu/">三拾一捨検索</AppLink>
              </li>
              <li>
                <AppLink to="/pair/">組み合わせ</AppLink>
              </li>
            </ul>
          </section>

          <section className="side-box">
            <h2 className="side-title">データ・Q&A</h2>
            <ul className="side-list">
              <li>
                <AppLink to={`/season/${seasonCode}`}>シーズン更新・禁止改定</AppLink>
              </li>
              <li>
                <AppLink to="/guide/">ルール・初心者・用語集</AppLink>
              </li>
              <li>
                <AppLink to="/qa/">裁定Q&A</AppLink>
              </li>
              <li>
                <AppLink to="/news/">更新情報</AppLink>
              </li>
              {showPrerelease && (
                <li>
                  <AppLink to="/prerelease/">プレリリース（先行公開）</AppLink>
                </li>
              )}
            </ul>
          </section>
        </aside>

        <main className="main-content">
          {breadcrumbs && breadcrumbs.length > 0 && (
            <nav className="breadcrumbs" aria-label="パンくずリスト">
              <AppLink to="/">トップ</AppLink>
              {breadcrumbs.map((b, i) => (
                <span key={i}>
                  <span className="crumb-sep">›</span>
                  {b.to ? <AppLink to={b.to}>{b.label}</AppLink> : <span>{b.label}</span>}
                </span>
              ))}
            </nav>
          )}

          {children}
        </main>
      </div>

      {/* フッター（設計書8章 クレジット2点セット＋非公式表記必須） */}
      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-credits">
            <p className="footer-unofficial">
              <strong>ふるよに徹底攻略</strong>は『桜降る代に決闘を』の<strong>非公式ファンサイト</strong>であり、公式とは関係ありません。掲載中のカード数値・解説の一部には開発検証用の暫定データが含まれます。
            </p>
            <ul className="credit-list">
              <li>
                素材・設定資料参照：ふるよに再演コモンズ / BakaFire, TOKIAME（
                <a
                  href="https://furuyoni.sekiseiro.com/re/add-contents/commons/"
                  target="_blank"
                  rel="noreferrer"
                >
                  https://furuyoni.sekiseiro.com/re/add-contents/commons/
                </a>
                ）
              </li>
              <li>
                原作：『桜降る代に決闘を』公式サイト（
                <a href="https://furuyoni.sekiseiro.com/" target="_blank" rel="noreferrer">
                  https://furuyoni.sekiseiro.com/
                </a>
                ）
              </li>
            </ul>
          </div>

          <nav className="footer-links" aria-label="静的ページリンク">
            <AppLink to="/about/">このサイトについて</AppLink>
            <AppLink to="/terms/">利用規約</AppLink>
            <AppLink to="/privacy/">プライバシーポリシー</AppLink>
            <AppLink to="/credits/">権利表記</AppLink>
            <AppLink to="/contact/">お問い合わせ・ご要望</AppLink>
          </nav>
        </div>
      </footer>
    </div>
  )
}

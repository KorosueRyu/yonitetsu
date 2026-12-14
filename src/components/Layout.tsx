import { useState, type FormEvent, type ReactNode } from 'react'
import { useApp } from '../context/AppContext'
import { formatLabel, isVariantAvailable } from '../engine/counterEngine'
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
  children,
}: {
  breadcrumbs?: BreadcrumbItem[]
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
    user,
    loginAs,
    logout,
  } = useApp()
  const { pathname } = useRouter()
  const [headerQuery, setHeaderQuery] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showAuthModal, setShowAuthModal] = useState(false)

  const availableVariants = catalog.variants.filter((v) =>
    isVariantAvailable(catalog, v.slug, format, seasonCode)
  )
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))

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
              ふるよに徹底攻略 <span className="brand-short">よに徹</span>
            </AppLink>
            <span className="unofficial-pill">非公式ファンサイト</span>
          </div>

          <div className="header-controls">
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
                {catalog.seasons.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="btn btn-sm"
              onClick={toggleTheme}
              title="ライト／ダーク表示切替"
            >
              {theme === 'dark' ? '☀ ライト' : '🌙 ダーク'}
            </button>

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
                className="btn btn-sm btn-primary"
                onClick={() => setShowAuthModal((v) => !v)}
              >
                ログイン / 投稿連携
              </button>
            )}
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
                カード図鑑・詳細検索
              </AppLink>
              <AppLink to="/quick/" className={pathname.startsWith('/quick') ? 'active' : ''}>
                対戦中早見表
              </AppLink>
              <AppLink
                to="/tool/simulator/"
                className={pathname.startsWith('/tool/simulator') ? 'active' : ''}
              >
                眼前構築シミュレータ
              </AppLink>
              <AppLink to="/build/" className={pathname.startsWith('/build') ? 'active' : ''}>
                投稿・構築
              </AppLink>
              <AppLink to="/meta/" className={pathname.startsWith('/meta') ? 'active' : ''}>
                環境
              </AppLink>
              <AppLink to="/guide/" className={pathname.startsWith('/guide') || pathname.startsWith('/qa') ? 'active' : ''}>
                初心者・Q&A
              </AppLink>
            </nav>

            <form className="header-search" onSubmit={handleSearch}>
              <input
                type="search"
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder="困ったカード名・メガミ名で検索"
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
      {showAuthModal && !user && (
        <div className="auth-banner container">
          <div className="panel">
            <div className="panel-header">
              <strong>アカウント連携ログイン（書き込み用）</strong>
              <button type="button" className="btn btn-sm" onClick={() => setShowAuthModal(false)}>
                閉じる
              </button>
            </div>
            <p className="muted">
              閲覧はログイン不要で自由に行えます。投稿・評価・コメント・相性投票にはアカウント連携が必要です（現在はローカル検証用ログイン）。
            </p>
            <div className="inline-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  loginAs('google')
                  setShowAuthModal(false)
                }}
              >
                Googleで連携（デモ）
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  loginAs('x')
                  setShowAuthModal(false)
                }}
              >
                Xで連携（デモ）
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  loginAs('discord')
                  setShowAuthModal(false)
                }}
              >
                Discordで連携（デモ）
              </button>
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
          <span className="format-indicator">
            現在: <strong>{formatLabel(format)}</strong>
          </span>
        </div>

        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="カテゴリ目次">
          <section className="side-box">
            <h2 className="side-title">よく検索される対策</h2>
            <ul className="side-list">
              <li>
                <AppLink to="/card/tsukikage-otoshi">月影落（ユリナ）</AppLink>
              </li>
              <li>
                <AppLink to="/card/kuon-no-hana">久遠ノ花（トコヨ）</AppLink>
              </li>
              <li>
                <AppLink to="/card/mikiri">見切り（サイネ）</AppLink>
              </li>
              <li>
                <AppLink to="/card/kanenarashi">鐘鳴らし（ハガネ）</AppLink>
              </li>
              <li>
                <AppLink to="/card/yudou">誘導（オボロ）</AppLink>
              </li>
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
                      {m.name}
                      {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                      <span className="side-sub">{m.weapon}</span>
                    </AppLink>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="side-box">
            <h2 className="side-title">対戦・構築ツール</h2>
            <ul className="side-list">
              <li>
                <AppLink to="/quick/">対戦中早見表</AppLink>
              </li>
              <li>
                <AppLink to="/tool/simulator/">眼前構築シミュレータ</AppLink>
              </li>
              <li>
                <AppLink to="/tool/tri/">三柱選出シミュレータ</AppLink>
              </li>
              <li>
                <AppLink to="/tool/attack-check/">攻撃の通り判定</AppLink>
              </li>
              <li>
                <AppLink to="/tool/random/">ランダムメガミ抽選</AppLink>
              </li>
              <li>
                <AppLink to="/tool/">ツール一覧</AppLink>
              </li>
            </ul>
          </section>

          <section className="side-box">
            <h2 className="side-title">データ・コミュニティ</h2>
            <ul className="side-list">
              <li>
                <AppLink to="/meta/">環境・使用率ランキング</AppLink>
              </li>
              <li>
                <AppLink to="/vs/">相性投票マトリクス</AppLink>
              </li>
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
                <AppLink to="/bbs/">知恵袋・対戦募集BBS</AppLink>
              </li>
              <li>
                <AppLink to="/news/">更新情報</AppLink>
              </li>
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
              <strong>ふるよに徹底攻略（よに徹）</strong>は『桜降る代に決闘を』の<strong>非公式ファンサイト</strong>であり、公式とは関係ありません。掲載中のカード数値・解説の一部には開発検証用の暫定データが含まれます。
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
            <AppLink to="/contact/">お問い合わせ</AppLink>
          </nav>
        </div>
      </footer>
    </div>
  )
}

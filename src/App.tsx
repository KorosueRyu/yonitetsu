import { Suspense, lazy, useEffect } from 'react'
import { useApp } from './context/AppContext'
import { AppProvider } from './context/AppContext'
import { hasPrereleaseContent } from './engine/counterEngine'
import { BuildCreatePage, BuildDetailPage, BuildListPage, PairAggregatePage } from './pages/BuildPages'
import { CardDetailPage, CardListPage } from './pages/CardPages'
import { HomePage } from './pages/HomePage'
import {
  GuidePage,
  NotFoundPage,
  QaListPage,
  NewsPage,
  SeasonPage,
  StaticPage,
  UserProfilePage,
  VsMatrixPage,
} from './pages/InfoPages'
import { FormatPage, MegamiDetailPage, MegamiListPage, PrereleasePage, SetListPage } from './pages/MegamiPages'
import { QuickRefPage } from './pages/QuickRefPage'
import { useRouter } from './router'

const DevTaggerPage = import.meta.env.DEV
  ? lazy(() => import('./pages/DevTaggerPage').then((m) => ({ default: m.DevTaggerPage })))
  : null

function RouteView() {
  const { catalog, recordPageView } = useApp()
  const { pathname } = useRouter()
  const normalized = pathname.replace(/\/+$/, '') || '/'

  useEffect(() => {
    if (normalized.startsWith('/card/')) {
      const slug = decodeURIComponent(normalized.slice('/card/'.length))
      if (catalog.cards.some((c) => c.slug === slug)) {
        recordPageView('card', slug)
      }
    } else if (normalized.startsWith('/megami/')) {
      const slug = decodeURIComponent(normalized.slice('/megami/'.length))
      if (catalog.variants.some((v) => v.slug === slug)) {
        recordPageView('megami', slug)
      }
    }
  }, [normalized, catalog.cards, catalog.variants, recordPageView])

  if (normalized === '/') return <HomePage />

  if (normalized === '/megami') return <MegamiListPage />
  if (normalized.startsWith('/megami/')) {
    return <MegamiDetailPage slug={decodeURIComponent(normalized.slice('/megami/'.length))} />
  }

  if (normalized === '/format') return <FormatPage />
  if (normalized.startsWith('/format/')) {
    return <FormatPage formatSlug={decodeURIComponent(normalized.slice('/format/'.length))} />
  }

  if (normalized === '/set') return <SetListPage />
  if (normalized === '/prerelease') {
    return hasPrereleaseContent(catalog) ? <PrereleasePage /> : <NotFoundPage />
  }

  if (normalized === '/card') return <CardListPage />
  if (normalized.startsWith('/card/')) {
    return <CardDetailPage slug={decodeURIComponent(normalized.slice('/card/'.length))} />
  }

  if (normalized === '/quick') return <QuickRefPage />

  if (normalized === '/tool/simulator') return <BuildCreatePage />

  if (normalized === '/build') return <BuildListPage fixedType="deck" />
  if (normalized === '/sanjitsu') return <BuildListPage fixedType="sanjitsu" />
  if (normalized === '/build/new') return <BuildCreatePage />
  if (normalized.startsWith('/build/') && normalized.endsWith('/edit')) {
    const editId = decodeURIComponent(normalized.slice('/build/'.length, -'/edit'.length))
    return <BuildCreatePage editPostId={editId} />
  }
  if (normalized.startsWith('/build/')) {
    return <BuildDetailPage id={decodeURIComponent(normalized.slice('/build/'.length))} />
  }

  if (normalized.startsWith('/pair/')) {
    return <PairAggregatePage pairSlug={decodeURIComponent(normalized.slice('/pair/'.length))} />
  }

  if (normalized === '/vs') return <VsMatrixPage />
  if (normalized.startsWith('/vs/')) {
    return <VsMatrixPage focusSlug={decodeURIComponent(normalized.slice('/vs/'.length))} />
  }

  if (normalized === '/season') return <SeasonPage />
  if (normalized.startsWith('/season/')) {
    return <SeasonPage seasonId={decodeURIComponent(normalized.slice('/season/'.length))} />
  }

  if (normalized === '/guide') return <GuidePage />
  if (normalized === '/qa') return <QaListPage />
  if (normalized === '/news') return <NewsPage />

  if (normalized.startsWith('/user/')) {
    return <UserProfilePage userId={decodeURIComponent(normalized.slice('/user/'.length))} />
  }

  if (normalized === '/about') return <StaticPage page="about" />
  if (normalized === '/terms') return <StaticPage page="terms" />
  if (normalized === '/privacy') return <StaticPage page="privacy" />
  if (normalized === '/credits') return <StaticPage page="credits" />
  if (normalized === '/contact') return <StaticPage page="contact" />

  if (import.meta.env.DEV && DevTaggerPage && normalized === '/dev/tagger') {
    return (
      <Suspense fallback={<div style={{ padding: 24 }}>Loading Dev Tagger...</div>}>
        <DevTaggerPage />
      </Suspense>
    )
  }

  return <NotFoundPage />
}

export default function App() {
  return (
    <AppProvider>
      <RouteView />
    </AppProvider>
  )
}

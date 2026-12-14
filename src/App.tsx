import { AppProvider } from './context/AppContext'
import { BuildCreatePage, BuildDetailPage, BuildListPage, PairAggregatePage } from './pages/BuildPages'
import { CardDetailPage, CardListPage } from './pages/CardPages'
import { HomePage } from './pages/HomePage'
import {
  BbsPage,
  GuidePage,
  MetaPage,
  NewsPage,
  NotFoundPage,
  QaListPage,
  SeasonPage,
  StaticPage,
  UserProfilePage,
  VsMatrixPage,
} from './pages/InfoPages'
import { MegamiDetailPage, MegamiListPage } from './pages/MegamiPages'
import { QuickRefPage } from './pages/QuickRefPage'
import {
  AttackCheckPage,
  RandomMegamiPage,
  SimulatorPage,
  ToolsIndexPage,
  TriSelectPage,
} from './pages/ToolsPages'
import { useRouter } from './router'

function RouteView() {
  const { pathname } = useRouter()
  const normalized = pathname.replace(/\/+$/, '') || '/'

  if (normalized === '/') return <HomePage />

  if (normalized === '/megami') return <MegamiListPage />
  if (normalized.startsWith('/megami/')) {
    return <MegamiDetailPage slug={decodeURIComponent(normalized.slice('/megami/'.length))} />
  }

  if (normalized === '/card') return <CardListPage />
  if (normalized.startsWith('/card/')) {
    return <CardDetailPage slug={decodeURIComponent(normalized.slice('/card/'.length))} />
  }

  if (normalized === '/quick') return <QuickRefPage />

  if (normalized === '/tool') return <ToolsIndexPage />
  if (normalized === '/tool/simulator') return <SimulatorPage />
  if (normalized === '/tool/tri') return <TriSelectPage />
  if (normalized === '/tool/attack-check') return <AttackCheckPage />
  if (normalized === '/tool/random') return <RandomMegamiPage />

  if (normalized === '/build') return <BuildListPage />
  if (normalized === '/build/new') return <BuildCreatePage />
  if (normalized.startsWith('/build/')) {
    return <BuildDetailPage id={decodeURIComponent(normalized.slice('/build/'.length))} />
  }

  if (normalized.startsWith('/pair/')) {
    return <PairAggregatePage pairSlug={decodeURIComponent(normalized.slice('/pair/'.length))} />
  }

  if (normalized === '/meta') return <MetaPage />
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
  if (normalized === '/bbs') return <BbsPage />
  if (normalized === '/news') return <NewsPage />

  if (normalized.startsWith('/user/')) {
    return <UserProfilePage userId={decodeURIComponent(normalized.slice('/user/'.length))} />
  }

  if (normalized === '/about') return <StaticPage page="about" />
  if (normalized === '/terms') return <StaticPage page="terms" />
  if (normalized === '/privacy') return <StaticPage page="privacy" />
  if (normalized === '/credits') return <StaticPage page="credits" />
  if (normalized === '/contact') return <StaticPage page="contact" />

  return <NotFoundPage />
}

export default function App() {
  return (
    <AppProvider>
      <RouteView />
    </AppProvider>
  )
}

import { useCallback, useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react'

export interface RouteLocation {
  pathname: string
  search: string
  params: URLSearchParams
}

function readLocation(): RouteLocation {
  const pathname = window.location.pathname || '/'
  const search = window.location.search || ''
  return {
    pathname,
    search,
    params: new URLSearchParams(search),
  }
}

export function navigate(to: string, options?: { replace?: boolean; scroll?: boolean }) {
  const url = new URL(to, window.location.origin)
  const nextFull = url.pathname + url.search + url.hash
  if (options?.replace) {
    window.history.replaceState({}, '', nextFull)
  } else {
    window.history.pushState({}, '', nextFull)
  }
  window.dispatchEvent(new PopStateEvent('popstate'))
  if (!url.hash && options?.scroll !== false) {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
}

export function useRouter() {
  const [loc, setLoc] = useState<RouteLocation>(() => readLocation())

  useEffect(() => {
    const onPop = () => setLoc(readLocation())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const push = useCallback((to: string) => navigate(to), [])
  const replace = useCallback((to: string) => navigate(to, { replace: true }), [])

  return { ...loc, push, replace }
}

interface AppLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string
}

export function AppLink({ to, onClick, children, ...rest }: AppLinkProps) {
  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e)
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0 ||
      rest.target === '_blank'
    ) {
      return
    }
    if (to.startsWith('http://') || to.startsWith('https://')) {
      return
    }
    e.preventDefault()
    navigate(to)
  }

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  )
}

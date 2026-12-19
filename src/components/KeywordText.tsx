import { Fragment, useMemo } from 'react'
import { useApp } from '../context/AppContext'
import { isOriginVariant } from '../engine/counterEngine'
import { AppLink } from '../router'

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function KeywordText({ text }: { text: string }) {
  const { catalog } = useApp()

  const { kwMap, kwRegex } = useMemo(() => {
    const map = new Map<string, string>()
    for (const m of catalog.megami) {
      const kw = (m.keywordAbility ?? '').trim()
      if (!kw || kw === '-') continue
      const originVariant =
        catalog.variants.find((v) => v.megamiSlug === m.slug && isOriginVariant(v.variantType)) ??
        catalog.variants.find((v) => v.megamiSlug === m.slug)
      const targetSlug = originVariant?.slug ?? m.slug
      for (const token of kw.split(/[・/／,、\s]+/).map((s) => s.trim()).filter(Boolean)) {
        if (token && token !== '-' && !map.has(token)) {
          map.set(token, targetSlug)
        }
      }
    }
    const keys = [...map.keys()].sort((a, b) => b.length - a.length)
    const regex = keys.length > 0 ? new RegExp(`(${keys.map(escapeRegex).join('|')})`, 'g') : null
    return { kwMap: map, kwRegex: regex }
  }, [catalog.megami, catalog.variants])

  if (!text) return null
  if (!kwRegex) return <span>{text}</span>

  const parts = text.split(kwRegex)
  return (
    <span>
      {parts.map((part, idx) => {
        const megamiSlug = kwMap.get(part)
        if (megamiSlug) {
          return (
            <AppLink key={idx} to={`/megami/${megamiSlug}`} className="keyword-link">
              {part}
            </AppLink>
          )
        }
        return <Fragment key={idx}>{part}</Fragment>
      })}
    </span>
  )
}

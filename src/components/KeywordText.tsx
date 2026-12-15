import { Fragment } from 'react'
import { AppLink } from '../router'

const KEYWORD_MEGAMI_MAP: Record<string, string> = {
  決闘: 'yurina',
  八相: 'saine',
  連火: 'himika',
  境地: 'tokoyo',
  設置: 'oboro',
  遠心: 'hagane',
  灰塵: 'utsuro',
  機巧: 'kururu',
  凍結: 'korunu',
}

const KEYWORD_REGEX = new RegExp(`(${Object.keys(KEYWORD_MEGAMI_MAP).join('|')})`, 'g')

export function KeywordText({ text }: { text: string }) {
  if (!text) return null
  const parts = text.split(KEYWORD_REGEX)
  return (
    <>
      {parts.map((part, idx) => {
        const megamiSlug = KEYWORD_MEGAMI_MAP[part]
        if (megamiSlug) {
          return (
            <AppLink key={idx} to={`/megami/${megamiSlug}`} className="keyword-link">
              {part}
            </AppLink>
          )
        }
        return <Fragment key={idx}>{part}</Fragment>
      })}
    </>
  )
}

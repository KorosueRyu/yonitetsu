const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a',
  'hr',
  'div',
  'span',
  'code',
  'pre',
])

function isSafeHref(href: string): boolean {
  const trimmed = href.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('/')) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

/** 攻略記事のリッチテキストHTMLを安全なタグ・属性のみにサニタイズする。 */
export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml || typeof DOMParser === 'undefined') return ''
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html')

  const sanitizeNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent ?? '')
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null
    }
    const el = node as Element
    const tag = el.tagName.toLowerCase()

    if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
      return null
    }

    if (!ALLOWED_TAGS.has(tag)) {
      const frag = document.createDocumentFragment()
      for (const child of Array.from(el.childNodes)) {
        const cleanChild = sanitizeNode(child)
        if (cleanChild) frag.appendChild(cleanChild)
      }
      return frag
    }

    const cleanEl = document.createElement(tag)
    if (tag === 'a') {
      const href = el.getAttribute('href') ?? ''
      if (isSafeHref(href)) {
        cleanEl.setAttribute('href', href.trim())
        if (!href.trim().startsWith('/')) {
          cleanEl.setAttribute('target', '_blank')
          cleanEl.setAttribute('rel', 'noopener noreferrer')
        }
      }
    }

    for (const child of Array.from(el.childNodes)) {
      const cleanChild = sanitizeNode(child)
      if (cleanChild) cleanEl.appendChild(cleanChild)
    }
    return cleanEl
  }

  const container = document.createElement('div')
  for (const child of Array.from(doc.body.childNodes)) {
    const cleanChild = sanitizeNode(child)
    if (cleanChild) container.appendChild(cleanChild)
  }
  return container.innerHTML
}

/** HTMLから検索・抜粋用のプレーンテキストを取り出す。 */
export function stripHtmlToText(html: string): string {
  if (!html) return ''
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  }
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

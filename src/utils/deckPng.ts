import { formatLabel, formatMegamiDisplayName } from '../engine/counterEngine'
import type { CatalogData, DeckSelection, FormatCode, ResolvedCard } from '../types/domain'

export interface DeckPngParams {
  catalog: CatalogData
  resolvedCards: ResolvedCard[]
  format: FormatCode
  seasonCode: string
  title: string
  body: string
  selfVariants: string[]
  opponentVariants: string[]
  deck: DeckSelection
}

function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null)
      return
    }
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl)
  return res.blob()
}

export async function renderDeckPngDataUrl(
  canvas: HTMLCanvasElement,
  params: DeckPngParams
): Promise<string | null> {
  const {
    catalog,
    resolvedCards,
    format,
    seasonCode,
    title,
    body,
    selfVariants,
    opponentVariants,
    deck,
  } = params

  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const shortLabelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? formatMegamiDisplayName(m.name, v, false) : slug
  }

  const findCard = (slug: string) =>
    resolvedCards.find((c) => c.card.slug === slug && selfVariants.includes(c.variant.slug)) ??
    resolvedCards.find((c) => c.card.slug === slug)

  const normalCards = deck.normals.map(findCard)
  const trumpCards = deck.trumps.map(findCard)

  const [normalBackImg, trumpBackImg, normalImgs, trumpImgs] = await Promise.all([
    loadImage('/images/cards/cardback_normal.png'),
    loadImage('/images/cards/cardback_special.png'),
    Promise.all(normalCards.map((c) => loadImage(c?.version.imagePath))),
    Promise.all(trumpCards.map((c) => loadImage(c?.version.imagePath))),
  ])

  const width = 1240
  const height = 716
  const scale = 2
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.scale(scale, scale)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 3
  ctx.strokeRect(14, 14, width - 28, height - 28)

  const seasonName = catalog.seasons.find((s) => s.code === seasonCode)?.name ?? seasonCode
  const pairTitle = selfVariants.map(shortLabelFor).join(' × ')
  const mainTitle = title.trim() || '眼前構築'

  ctx.fillStyle = '#f8fafc'
  ctx.font = 'bold 26px sans-serif'
  ctx.fillText(mainTitle, 40, 56, 680)

  ctx.fillStyle = '#94a3b8'
  ctx.font = '15px sans-serif'
  ctx.fillText(`フォーマット：${formatLabel(format)} ／ シーズン：${seasonName}`, 40, 84)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#e2e8f0'
  ctx.font = 'bold 17px sans-serif'
  ctx.fillText(pairTitle, width - 40, 54, 460)

  if (opponentVariants.length > 0) {
    ctx.fillStyle = '#94a3b8'
    ctx.font = '14px sans-serif'
    const oppText = `想定対面：${opponentVariants.map(shortLabelFor).join(' × ')}`
    ctx.fillText(oppText, width - 40, 80, 460)
  }
  ctx.textAlign = 'left'

  const cardW = 152
  const cardH = 212
  const gap = 16
  const startX = 40

  const drawSlot = (
    x: number,
    y: number,
    img: HTMLImageElement | null,
    backImg: HTMLImageElement | null,
    cardName?: string,
    isEmpty?: boolean
  ) => {
    ctx.save()
    if (isEmpty) {
      ctx.globalAlpha = 0.55
    }
    const targetImg = img ?? backImg
    if (targetImg) {
      ctx.drawImage(targetImg, x, y, cardW, cardH)
    } else {
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(x, y, cardW, cardH)
    }
    ctx.strokeStyle = isEmpty ? '#475569' : '#64748b'
    ctx.lineWidth = 1.5
    ctx.strokeRect(x, y, cardW, cardH)

    const overlayText = isEmpty ? '自由枠' : !img ? cardName : undefined
    if (overlayText) {
      ctx.globalAlpha = 0.92
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)'
      ctx.fillRect(x + 10, y + cardH / 2 - 18, cardW - 20, 36)
      ctx.fillStyle = '#f8fafc'
      ctx.font = 'bold 15px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(overlayText, x + cardW / 2, y + cardH / 2 + 5, cardW - 24)
      ctx.textAlign = 'left'
    }
    ctx.restore()
  }

  ctx.fillStyle = '#38bdf8'
  ctx.font = 'bold 18px sans-serif'
  ctx.fillText(`通常札 (${deck.normals.length}/7)`, startX, 118)

  for (let i = 0; i < 7; i++) {
    const x = startX + i * (cardW + gap)
    const card = normalCards[i]
    const img = normalImgs[i] ?? null
    drawSlot(x, 132, img, normalBackImg, card?.card.name, i >= deck.normals.length)
  }

  ctx.fillStyle = '#f59e0b'
  ctx.font = 'bold 18px sans-serif'
  ctx.fillText(`切札 (${deck.trumps.length}/3)`, startX, 382)

  for (let i = 0; i < 3; i++) {
    const x = startX + i * (cardW + gap)
    const card = trumpCards[i]
    const img = trumpImgs[i] ?? null
    drawSlot(x, 396, img, trumpBackImg, card?.card.name, i >= deck.trumps.length)
  }

  const infoX = startX + 3 * (cardW + gap) + 16
  const infoW = width - 40 - infoX
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(infoX, 396, infoW, cardH)
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 1
  ctx.strokeRect(infoX, 396, infoW, cardH)

  ctx.fillStyle = '#cbd5e1'
  ctx.font = '13px sans-serif'
  const bodyText = body.trim() || '（本文なし）'
  const maxTextW = infoW - 32
  const maxLines = 9
  const lines: string[] = []
  for (const rawLine of bodyText.split(/\r?\n/)) {
    if (rawLine === '') {
      lines.push('')
      if (lines.length >= maxLines) break
      continue
    }
    let current = ''
    for (const ch of rawLine) {
      const test = current + ch
      if (ctx.measureText(test).width > maxTextW && current.length > 0) {
        lines.push(current)
        current = ch
        if (lines.length >= maxLines) break
      } else {
        current = test
      }
    }
    if (lines.length >= maxLines) break
    if (current) lines.push(current)
    if (lines.length >= maxLines) break
  }
  lines.slice(0, maxLines).forEach((ln, idx) => {
    ctx.fillText(ln, infoX + 16, 422 + idx * 20, maxTextW)
  })

  ctx.fillStyle = '#1e293b'
  ctx.fillRect(28, height - 86, width - 56, 58)
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '13px sans-serif'
  ctx.fillText(
    'ふるよに徹底攻略（非公式ファンサイト）｜『桜降る代に決闘を』 https://furuyoni.sekiseiro.com/',
    40,
    height - 58
  )
  ctx.fillText(
    'ふるよに再演コモンズ / BakaFire, TOKIAME (https://furuyoni.sekiseiro.com/re/add-contents/commons/)',
    40,
    height - 38
  )

  return canvas.toDataURL('image/png')
}

import type { CatalogData, DeckSelection, PostType, ReferenceLink } from '../types/domain'

export interface PostDraft {
  id: string
  savedAt: string
  title: string
  body: string
  self1: string
  self2: string
  self3: string
  opp1: string
  opp2: string
  deck: DeckSelection
  selectedStyleTags: string[]
  strengths: string
  weaknesses: string
  mustBanVariants: string[]
  banCriteria: string
  easyToBanVariants: string[]
  pairPostMap: Record<string, string[]>
  references?: ReferenceLink[]
}

function getDraftListKey(postType: PostType): string {
  return `yonitetsu_drafts_${postType}_v2`
}

function getLegacyDraftKey(postType: PostType): string {
  return `yonitetsu_draft_${postType}_v1`
}

export function createDraftId(): string {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

export function readPostDrafts(postType: PostType): PostDraft[] {
  try {
    const raw = localStorage.getItem(getDraftListKey(postType))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter((d): d is PostDraft => Boolean(d && typeof d === 'object' && d.id))
      }
    }
    const legacyRaw = localStorage.getItem(getLegacyDraftKey(postType))
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Omit<PostDraft, 'id'> & { id?: string }
      if (legacy && typeof legacy === 'object') {
        const migrated: PostDraft = {
          ...legacy,
          id: legacy.id || createDraftId(),
        }
        localStorage.setItem(getDraftListKey(postType), JSON.stringify([migrated]))
        localStorage.removeItem(getLegacyDraftKey(postType))
        return [migrated]
      }
    }
  } catch {
    // ignore
  }
  return []
}

export function upsertPostDraft(postType: PostType, draft: PostDraft): PostDraft[] {
  const existing = readPostDrafts(postType).filter((d) => d.id !== draft.id)
  const next = [draft, ...existing]
  localStorage.setItem(getDraftListKey(postType), JSON.stringify(next))
  return next
}

export function formatDraftDisplayTitle(
  draft: PostDraft,
  postType: PostType,
  catalog: CatalogData
): string {
  const trimmed = draft.title.trim()
  if (trimmed) return trimmed
  const slugs = (postType === 'sanjitsu' ? [draft.self1, draft.self2, draft.self3] : [draft.self1, draft.self2])
    .filter(Boolean)
  if (slugs.length === 0) return '（無題）'
  return slugs
    .map((slug) => {
      const v = catalog.variants.find((x) => x.slug === slug)
      return v?.weapon || slug
    })
    .join('×')
}

export function formatDraftSavedAt(savedAt: string): string {
  return savedAt.replace(/^\d{4}-/, '')
}

export function deletePostDraft(postType: PostType, draftId: string): PostDraft[] {
  const next = readPostDrafts(postType).filter((d) => d.id !== draftId)
  try {
    localStorage.setItem(getDraftListKey(postType), JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}

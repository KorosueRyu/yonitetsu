import { useState } from 'react'
import { formatLabel } from '../engine/counterEngine'
import type { BuildPost } from '../types/domain'

interface PairDeckAttachmentEditorProps {
  candidateDecks: BuildPost[]
  allDecks?: BuildPost[]
  selectedIds: string[]
  onChange: (nextIds: string[]) => void
}

export function PairDeckAttachmentEditor({
  candidateDecks,
  allDecks = candidateDecks,
  selectedIds,
  onChange,
}: PairDeckAttachmentEditorProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [pendingId, setPendingId] = useState('')

  const attachedPosts = selectedIds
    .map((id) => allDecks.find((d) => d.id === id))
    .filter((d): d is BuildPost => Boolean(d))

  const q = searchQuery.trim().toLowerCase()
  const remainingCandidates = candidateDecks.filter((d) => {
    if (selectedIds.includes(d.id)) return false
    if (!q) return true
    return `${d.title} ${d.authorName}`.toLowerCase().includes(q)
  })

  const effectivePendingId = remainingCandidates.some((d) => d.id === pendingId)
    ? pendingId
    : (remainingCandidates[0]?.id ?? '')

  const handleAdd = () => {
    if (!effectivePendingId) return
    onChange([...selectedIds, effectivePendingId])
    setPendingId('')
    setSearchQuery('')
  }

  const handleRemove = (targetId: string) => {
    onChange(selectedIds.filter((id) => id !== targetId))
  }

  if (candidateDecks.length === 0 && attachedPosts.length === 0) {
    return <span className="muted">該当する構築案なし（投稿後に追加投稿可）</span>
  }

  return (
    <div className="pair-attach-editor">
      {attachedPosts.length > 0 && (
        <div className="pair-attach-list">
          {attachedPosts.map((d) => (
            <div key={d.id} className="pair-attach-item">
              <span>
                {d.title}（{d.authorName} / {formatLabel(d.format)} / {d.seasonCode}）
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => handleRemove(d.id)}
                aria-label={`${d.title} を削除`}
                title="削除"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {candidateDecks.some((d) => !selectedIds.includes(d.id)) && (
        <div className="pair-attach-controls">
          <input
            type="search"
            className="pair-attach-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="構築案を検索..."
            aria-label="添付する構築案を検索"
          />
          <select
            className="pair-attach-select"
            value={effectivePendingId}
            onChange={(e) => setPendingId(e.target.value)}
            aria-label="添付する構築案を選択"
          >
            {remainingCandidates.length === 0 ? (
              <option value="">一致する構築案がありません</option>
            ) : (
              remainingCandidates.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}（{d.authorName} / {formatLabel(d.format)} / {d.seasonCode}）
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={handleAdd}
            disabled={!effectivePendingId}
            aria-label="構築案を追加"
            title="追加"
          >
            ＋
          </button>
        </div>
      )}
    </div>
  )
}

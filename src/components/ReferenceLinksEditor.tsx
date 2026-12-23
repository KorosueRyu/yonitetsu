import type { ReferenceLink } from '../types/domain'

export function isValidExternalHttpUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function sanitizeReferenceLinks(links: ReferenceLink[] | undefined): ReferenceLink[] {
  if (!Array.isArray(links)) return []
  return links
    .map((item) => ({
      title: (item.title ?? '').trim(),
      url: (item.url ?? '').trim(),
    }))
    .filter((item) => isValidExternalHttpUrl(item.url))
}

interface ReferenceLinksEditorProps {
  value: ReferenceLink[]
  onChange: (next: ReferenceLink[]) => void
}

/** 外部参考記事URLを複数登録できる編集UI。 */
export function ReferenceLinksEditor({ value, onChange }: ReferenceLinksEditorProps) {
  const addRow = () => {
    onChange([...value, { title: '', url: '' }])
  }

  const updateRow = (idx: number, patch: Partial<ReferenceLink>) => {
    onChange(value.map((row, i) => (i === idx ? { ...row, ...patch } : row)))
  }

  const removeRow = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx))
  }

  return (
    <div className="reference-editor">
      <div className="panel-header">
        <strong className="megami-select-label">参考（外部記事URL・任意・複数追加可）</strong>
        <button type="button" className="btn btn-sm" onClick={addRow}>
          ＋ 参考URLを追加
        </button>
      </div>
      {value.length > 0 && (
        <div className="reference-editor-list mt-xs">
          {value.map((row, idx) => (
            <div key={idx} className="reference-editor-row">
              <input
                type="text"
                value={row.title}
                onChange={(e) => updateRow(idx, { title: e.target.value })}
                placeholder="記事タイトル・メモ（任意）"
                aria-label={`参考記事タイトル ${idx + 1}`}
              />
              <input
                type="url"
                value={row.url}
                onChange={(e) => updateRow(idx, { url: e.target.value })}
                placeholder="https://..."
                aria-label={`参考記事URL ${idx + 1}`}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => removeRow(idx)}
                aria-label={`参考URL ${idx + 1} を削除`}
                title="削除"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** 詳細ページ用の参考リンク表示パネル。 */
export function ReferenceLinksSection({ references }: { references?: ReferenceLink[] }) {
  const valid = sanitizeReferenceLinks(references)
  if (valid.length === 0) return null

  return (
    <section className="panel">
      <h2>参考</h2>
      <ul className="compact-list mt-xs">
        {valid.map((ref, idx) => (
          <li key={`${ref.url}-${idx}`}>
            <a href={ref.url} target="_blank" rel="noopener noreferrer">
              {ref.title || ref.url} ↗
            </a>
            {ref.title && <span className="muted small-text"> ({ref.url})</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

import { useEffect, useRef } from 'react'

interface RichTextEditorProps {
  value: string
  onChange: (html: string) => void
  placeholder?: string
}

/** contentEditable ベースの簡易リッチテキストエディタ。 */
export function RichTextEditor({
  value,
  onChange,
  placeholder = '記事の本文を入力してください...',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    if (document.activeElement !== el && el.innerHTML !== value) {
      el.innerHTML = value
    }
  }, [value])

  const emitChange = () => {
    const el = editorRef.current
    if (!el) return
    onChange(el.innerHTML)
  }

  const exec = (command: string, arg?: string) => {
    const el = editorRef.current
    if (!el) return
    el.focus()
    document.execCommand(command, false, arg)
    emitChange()
  }

  const insertLink = () => {
    const url = window.prompt('リンク先のURLを入力してください（https://... または /card/...）', 'https://')
    if (!url) return
    const trimmed = url.trim()
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://') && !trimmed.startsWith('/')) {
      window.alert('http://、https://、または / から始まるURLを入力してください。')
      return
    }
    exec('createLink', trimmed)
  }

  return (
    <div className="rich-editor">
      <div className="rich-editor-toolbar" role="toolbar" aria-label="書式ツールバー">
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'h2')} title="大見出し">
          H2
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'h3')} title="小見出し">
          H3
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'p')} title="段落">
          本文
        </button>
        <span className="rich-toolbar-sep" aria-hidden="true" />
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('bold')} title="太字">
          <strong>B</strong>
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('italic')} title="斜体">
          <em>I</em>
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('underline')} title="下線">
          <u>U</u>
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('strikeThrough')} title="取り消し線">
          <s>S</s>
        </button>
        <span className="rich-toolbar-sep" aria-hidden="true" />
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertUnorderedList')} title="箇条書きリスト">
          • リスト
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertOrderedList')} title="番号付きリスト">
          1. リスト
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'blockquote')} title="引用">
          引用
        </button>
        <span className="rich-toolbar-sep" aria-hidden="true" />
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={insertLink} title="リンク挿入">
          リンク
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertHorizontalRule')} title="区切り線">
          ― 線
        </button>
        <button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('removeFormat')} title="書式クリア">
          書式解除
        </button>
      </div>
      <div
        ref={editorRef}
        className="rich-editor-content"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={emitChange}
        onBlur={emitChange}
      />
    </div>
  )
}

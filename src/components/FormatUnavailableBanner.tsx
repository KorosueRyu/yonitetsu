import { useApp } from '../context/AppContext'
import { formatLabel, isVariantAvailable } from '../engine/counterEngine'
import type { FormatCode } from '../types/domain'

const FORMATS: FormatCode[] = ['kigen', 'kanzen', 'koten']

export function FormatUnavailableBanner({
  variantSlug,
  entityName,
}: {
  variantSlug: string
  entityName: string
}) {
  const { catalog, format, setFormat, seasonCode } = useApp()

  const availableFormats = FORMATS.filter((f) =>
    isVariantAvailable(catalog, variantSlug, f, seasonCode)
  )

  return (
    <div className="notice-box warn-box" role="alert">
      <strong>
        【このフォーマット（{formatLabel(format)}）では使用不可】
      </strong>
      <p>
        {entityName} は現在選択中のフォーマット「{formatLabel(format)}」のカードプールに含まれていません。
      </p>
      {availableFormats.length > 0 && (
        <div className="inline-actions">
          <span>使用可能なフォーマットへ切り替え：</span>
          {availableFormats.map((f) => (
            <button
              key={f}
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setFormat(f)}
            >
              {formatLabel(f)}へ切替
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

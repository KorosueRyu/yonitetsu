interface NumericPreset {
  label: string
  min: string
  max: string
}

interface NumericRangeFilterCardProps {
  label: string
  minVal: string
  maxVal: string
  onMinChange: (v: string) => void
  onMaxChange: (v: string) => void
  minBound?: number
  maxBound?: number
  presets: NumericPreset[]
}

function stepValue(
  current: string,
  delta: number,
  minBound: number,
  maxBound: number
): string {
  if (current === '') {
    return delta > 0 ? String(Math.max(minBound, 0)) : ''
  }
  const n = Number(current)
  if (Number.isNaN(n)) return ''
  const next = n + delta
  if (next < minBound) return ''
  return String(Math.min(maxBound, next))
}

function formatRangeBadge(minVal: string, maxVal: string): string | null {
  if (minVal === '' && maxVal === '') return null
  if (minVal !== '' && maxVal !== '') {
    return minVal === maxVal ? minVal : `${minVal}〜${maxVal}`
  }
  if (minVal !== '') return `${minVal}以上`
  return `${maxVal}以下`
}

export function NumericRangeFilterCard({
  label,
  minVal,
  maxVal,
  onMinChange,
  onMaxChange,
  minBound = 0,
  maxBound = 15,
  presets,
}: NumericRangeFilterCardProps) {
  const badge = formatRangeBadge(minVal, maxVal)

  return (
    <div className={`numeric-filter-card${badge ? ' is-active' : ''}`}>
      <div className="numeric-filter-head">
        <span className="numeric-filter-title">{label}</span>
        <div className="numeric-filter-actions">
          {badge && <span className="tag-group-badge">{badge}</span>}
          {badge && (
            <button
              type="button"
              className="btn-link btn-xs"
              onClick={() => {
                onMinChange('')
                onMaxChange('')
              }}
            >
              クリア
            </button>
          )}
        </div>
      </div>

      <div className="numeric-range-inputs">
        <div className="numeric-stepper">
          <button
            type="button"
            className="numeric-step-btn"
            aria-label={`${label} 最小を減らす`}
            onClick={() => onMinChange(stepValue(minVal, -1, minBound, maxBound))}
          >
            −
          </button>
          <input
            type="number"
            min={minBound}
            max={maxBound}
            value={minVal}
            onChange={(e) => onMinChange(e.target.value)}
            placeholder="最小"
            aria-label={`${label} 最小`}
          />
          <button
            type="button"
            className="numeric-step-btn"
            aria-label={`${label} 最小を増やす`}
            onClick={() => onMinChange(stepValue(minVal, 1, minBound, maxBound))}
          >
            ＋
          </button>
        </div>

        <span className="numeric-range-sep">〜</span>

        <div className="numeric-stepper">
          <button
            type="button"
            className="numeric-step-btn"
            aria-label={`${label} 最大を減らす`}
            onClick={() => onMaxChange(stepValue(maxVal, -1, minBound, maxBound))}
          >
            −
          </button>
          <input
            type="number"
            min={minBound}
            max={maxBound}
            value={maxVal}
            onChange={(e) => onMaxChange(e.target.value)}
            placeholder="最大"
            aria-label={`${label} 最大`}
          />
          <button
            type="button"
            className="numeric-step-btn"
            aria-label={`${label} 最大を増やす`}
            onClick={() => onMaxChange(stepValue(maxVal, 1, minBound, maxBound))}
          >
            ＋
          </button>
        </div>
      </div>

      <div className="numeric-preset-row">
        {presets.map((p) => {
          const isSelected = minVal === p.min && maxVal === p.max
          return (
            <button
              key={p.label}
              type="button"
              className={`numeric-preset-btn${isSelected ? ' active' : ''}`}
              onClick={() => {
                if (isSelected) {
                  onMinChange('')
                  onMaxChange('')
                } else {
                  onMinChange(p.min)
                  onMaxChange(p.max)
                }
              }}
            >
              {p.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

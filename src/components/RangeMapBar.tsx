import { computeRangeMap } from '../engine/counterEngine'

interface RangeMapBarProps {
  rangeMin: number | null
  rangeMax: number | null
  ranges?: number[]
  title?: string
}

export function RangeMapBar({
  rangeMin,
  rangeMax,
  ranges,
  title = '間合マップ（0〜10）',
}: RangeMapBarProps) {
  const hasRanges = (ranges && ranges.length > 0) || (rangeMin !== null && rangeMax !== null)
  if (!hasRanges) {
    return null
  }

  const cells = computeRangeMap(rangeMin, rangeMax, 0, 0, ranges)

  return (
    <div className="range-map-box">
      <div className="range-map-header">
        <strong>{title}</strong>
      </div>

      <div className="range-map-grid" role="img" aria-label={`適正間合 ${rangeMin}〜${rangeMax} の間合マップ`}>
        {cells.map((cell) => {
          const isHit = cell.status !== 'out'
          return (
            <div
              key={cell.range}
              className={`range-cell ${isHit ? 'status-hit' : 'status-out'}`}
              title={`間合${cell.range}: ${isHit ? '命中' : '適正外'}`}
            >
              <span className="range-num mono">{cell.range}</span>
            </div>
          )
        })}
      </div>

      <div className="range-legend">
        <span>
          <span className="legend-chip status-hit">命中</span> 適正間合
        </span>
        <span>
          <span className="legend-chip status-out">適正外</span> 適正外
        </span>
      </div>
    </div>
  )
}

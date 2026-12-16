import { useState } from 'react'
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
  const [expandFar, setExpandFar] = useState(0)
  const [expandNear, setExpandNear] = useState(0)

  const hasRanges = (ranges && ranges.length > 0) || (rangeMin !== null && rangeMax !== null)
  if (!hasRanges) {
    return null
  }

  const cells = computeRangeMap(rangeMin, rangeMax, expandFar, expandNear, ranges)

  return (
    <div className="range-map-box">
      <div className="range-map-header">
        <strong>{title}</strong>
        <div className="range-map-toggles">
          <label className="inline-check">
            <input
              type="checkbox"
              checked={expandFar === 1}
              onChange={(e) => setExpandFar(e.target.checked ? 1 : 0)}
            />
            距離拡大（遠+1）を重ねる
          </label>
          <label className="inline-check">
            <input
              type="checkbox"
              checked={expandNear === 1}
              onChange={(e) => setExpandNear(e.target.checked ? 1 : 0)}
            />
            距離拡大（近+1）を重ねる
          </label>
        </div>
      </div>

      <div className="range-map-grid" role="img" aria-label={`適正間合 ${rangeMin}〜${rangeMax} の間合マップ`}>
        {cells.map((cell) => (
          <div
            key={cell.range}
            className={`range-cell status-${cell.status}`}
            title={`間合${cell.range}: ${cell.label}`}
          >
            <span className="range-num mono">{cell.range}</span>
            <span className="range-sym">{cell.symbol}</span>
          </div>
        ))}
      </div>

      <div className="range-legend">
        <span>
          <span className="legend-chip status-locked">●</span> 1歩ステップ回避不可
        </span>
        <span>
          <span className="legend-chip status-evadable">△</span> 1歩ステップ（端）で回避可
        </span>
        {(expandFar > 0 || expandNear > 0) && (
          <span>
            <span className="legend-chip status-expanded_only">◆</span> 距離拡大時のみ命中
          </span>
        )}
        <span>
          <span className="legend-chip status-out">－</span> 適正外
        </span>
      </div>
    </div>
  )
}

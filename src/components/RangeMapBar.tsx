import { computeRangeMap, formatRange, getVersionRanges, shortModeLabel } from '../engine/counterEngine'
import type { CardVersion } from '../types/domain'

export interface RangeMapModeRow {
  mode: string
  label: string
  rangeMin: number | null
  rangeMax: number | null
  ranges?: number[]
}

interface RangeMapBarProps {
  rangeMin: number | null
  rangeMax: number | null
  ranges?: number[]
  title?: string
  modeRows?: RangeMapModeRow[]
  activeMode?: string
}

export function RangeMapBar({
  rangeMin,
  rangeMax,
  ranges,
  title = '間合マップ（0〜10）',
  modeRows,
  activeMode = '',
}: RangeMapBarProps) {
  const validModeRows = (modeRows ?? []).filter(
    (m) => (m.ranges && m.ranges.length > 0) || (m.rangeMin !== null && m.rangeMax !== null)
  )

  // 複数モードがあり、すべて間合いが完全一致する場合は統一表記（1段）にする
  const allModesIdentical =
    validModeRows.length > 1 &&
    validModeRows.every((m) => {
      const a = getVersionRanges({ ranges: validModeRows[0].ranges ?? [], rangeMin: validModeRows[0].rangeMin, rangeMax: validModeRows[0].rangeMax })
      const b = getVersionRanges({ ranges: m.ranges ?? [], rangeMin: m.rangeMin, rangeMax: m.rangeMax })
      return a.length === b.length && a.every((v, i) => v === b[i])
    })

  const showMultiRows = validModeRows.length > 1 && !allModesIdentical

  if (!showMultiRows) {
    const single = validModeRows.length === 1 ? validModeRows[0] : allModesIdentical ? validModeRows[0] : null
    const effMin = single ? single.rangeMin : rangeMin
    const effMax = single ? single.rangeMax : rangeMax
    const effRanges = single ? single.ranges : ranges
    const hasRanges = (effRanges && effRanges.length > 0) || (effMin !== null && effMax !== null)
    if (!hasRanges) {
      return null
    }

    const cells = computeRangeMap(effMin, effMax, 0, 0, effRanges)

    return (
      <div className="range-map-box">
        <div className="range-map-header">
          <strong>{title}</strong>
        </div>

        <div className="range-map-grid" role="img" aria-label={`適正間合 ${effMin}〜${effMax} の間合マップ`}>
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

  return (
    <div className="range-map-box">
      <div className="range-map-header">
        <strong>{title}</strong>
      </div>

      <div className="range-map-multi">
        {validModeRows.map((m) => {
          const cells = computeRangeMap(m.rangeMin, m.rangeMax, 0, 0, m.ranges)
          const hasSelection = activeMode !== ''
          const isSelected = activeMode === m.mode
          const rowClass = hasSelection
            ? isSelected
              ? 'range-map-mode-row is-active'
              : 'range-map-mode-row is-dimmed'
            : 'range-map-mode-row'
          return (
            <div key={m.mode} className={rowClass}>
              <span className="range-mode-label">{m.label}</span>
              <div
                className="range-map-grid"
                role="img"
                aria-label={`${m.label}の適正間合 ${m.rangeMin}〜${m.rangeMax} の間合マップ`}
              >
                {cells.map((cell) => {
                  const isHit = cell.status !== 'out'
                  return (
                    <div
                      key={cell.range}
                      className={`range-cell ${isHit ? 'status-hit' : 'status-out'}`}
                      title={`${m.label} 間合${cell.range}: ${isHit ? '命中' : '適正外'}`}
                    >
                      <span className="range-num mono">{cell.range}</span>
                    </div>
                  )
                })}
              </div>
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

export function CompactRangeMap({ version }: { version: CardVersion }) {
  const modes = version.modes ?? []
  const validModes = modes.filter(
    (m) => m.ranges.length > 0 || (m.rangeMin !== null && m.rangeMax !== null)
  )

  const allModesIdentical =
    validModes.length > 1 &&
    validModes.every((m) => {
      const a = getVersionRanges(validModes[0])
      const b = getVersionRanges(m)
      return a.length === b.length && a.every((v, i) => v === b[i])
    })

  const renderGrid = (
    ranges: number[],
    rangeMin: number | null,
    rangeMax: number | null,
    label?: string
  ) => {
    const cells = computeRangeMap(rangeMin, rangeMax, 0, 0, ranges)
    return (
      <div className="compact-range-row" key={label ?? '_single'}>
        {label && <span className="compact-range-label">{label}</span>}
        <div className="compact-range-grid" aria-label={formatRange(version)}>
          {cells.map((cell) => {
            const isHit = cell.status !== 'out'
            return (
              <span
                key={cell.range}
                className={`compact-range-cell mono ${isHit ? 'status-hit' : 'status-out'}`}
              >
                {cell.range}
              </span>
            )
          })}
        </div>
      </div>
    )
  }

  if (validModes.length > 1 && !allModesIdentical) {
    return (
      <div className="compact-range-map" title={formatRange(version)}>
        {validModes.map((m) =>
          renderGrid(m.ranges, m.rangeMin, m.rangeMax, shortModeLabel(m.modeLabel))
        )}
      </div>
    )
  }

  const single = validModes.length > 0 ? validModes[0] : version
  const list = getVersionRanges(single)
  if (list.length === 0) {
    return <span className="muted">-</span>
  }

  return (
    <div className="compact-range-map" title={formatRange(version)}>
      {renderGrid(single.ranges, single.rangeMin, single.rangeMax)}
    </div>
  )
}

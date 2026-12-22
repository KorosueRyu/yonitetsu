import { Fragment } from 'react'
import { useApp } from '../context/AppContext'
import { formatDamageParts, formatRange, formatSimpleRange } from '../engine/counterEngine'
import { AppLink } from '../router'
import type { ResolvedCard } from '../types/domain'
import { CardTypeBadges } from './CardBadges'
import { MegamiCellBadges } from './MegamiCellBadges'
import { CompactRangeMap } from './RangeMapBar'
import { RechargeInfo, isEmptyAttackEffect } from './RechargeInfo'

export function CardSearchResultTable({ items }: { items: ResolvedCard[] }) {
  const { catalog, format, seasonCode, simpleCardView } = useApp()

  return (
    <div className="table-wrap">
      <table className="data-table simple-card-table">
        <thead>
          <tr>
            <th>カード名</th>
            <th>メガミ</th>
            <th>種別</th>
            <th className="simple-mobile-hide">消費</th>
            <th className="simple-pc-only">適正間合</th>
            <th className="col-damage simple-mobile-hide">
              {simpleCardView ? 'ダメージ' : 'ダメージ・納'}
            </th>
            <th className="simple-mobile-hide">効果要約</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const hasRange = formatRange(item.version) !== '-'
            const hasLine2 = hasRange && item.version.cardType !== 'attack'
            return (
              <Fragment key={item.card.slug}>
                <tr
                  className={`card-type-${item.version.cardType}${hasLine2 ? ' has-simple-line2' : ''}`}
                >
                  <td data-label="カード名" rowSpan={hasRange && !simpleCardView ? 2 : undefined}>
                    <AppLink to={`/card/${item.card.slug}`} className="strong-link">
                      {item.card.name}
                    </AppLink>
                    {item.isBanned && <span className="mini-tag ban-tag">禁止</span>}
                  </td>
                  <td data-label="メガミ" rowSpan={hasRange && !simpleCardView ? 2 : undefined}>
                    <MegamiCellBadges
                      catalog={catalog}
                      card={item.card}
                      variant={item.variant}
                      megami={item.megami}
                      format={format}
                      seasonCode={seasonCode}
                    />
                  </td>
                  <td data-label="種別">
                    <CardTypeBadges kind={item.card.kind} version={item.version} />
                  </td>
                  <td
                    data-label="消費"
                    className={`mono simple-mobile-hide${item.card.kind !== 'trump' ? ' mobile-empty-hide' : ''}`}
                  >
                    {item.card.kind === 'trump'
                      ? item.version.flareCost !== null
                        ? item.version.flareCost
                        : '-'
                      : '-'}
                  </td>
                  <td
                    data-label="適正間合"
                    className={`desktop-hide simple-pc-show${!hasRange ? ' mobile-empty-hide' : ''}${item.version.cardType === 'attack' ? ' simple-mobile-hide' : ''}`}
                  >
                    <span className="simple-mobile-hide">
                      <CompactRangeMap version={item.version} />
                    </span>
                    <span className="simple-mobile-only mono">
                      {formatSimpleRange(item.version)}
                    </span>
                  </td>
                  <td
                    data-label={
                      item.version.cardType === 'attack'
                        ? 'ダメージ'
                        : item.version.cardType === 'grant'
                          ? '納'
                          : 'ダメージ・納'
                    }
                    className="mono col-damage simple-mobile-hide"
                  >
                    {item.version.cardType === 'attack' ? (
                      (() => {
                        const parts = formatDamageParts(item.version)
                        if (parts.length === 0) return '-'
                        if (parts.length === 1) return <span className="nowrap">{parts[0]}</span>
                        return (
                          <span className="damage-mode-list">
                            {parts.map((part, idx) => (
                              <span key={idx} className="damage-mode-item nowrap">
                                {part}
                                {idx < parts.length - 1 && (
                                  <span className="mobile-only-inline">{'\u00A0/\u00A0'}</span>
                                )}
                              </span>
                            ))}
                          </span>
                        )
                      })()
                    ) : !simpleCardView && item.version.chargeCost !== null ? (
                      <span className="nowrap">
                        <span className="desktop-only-inline">納</span>
                        {item.version.chargeCost}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td
                    data-label="効果要約"
                    rowSpan={hasRange && !simpleCardView ? 2 : undefined}
                    className={`simple-mobile-hide${
                      isEmptyAttackEffect(item.version, item.tags) ? ' mobile-empty-hide' : ''
                    }`}
                  >
                    <div className="effect-cell-stack">
                      <div>{item.version.effectText}</div>
                      <RechargeInfo
                        tags={item.tags}
                        rechargeCondition={item.version.rechargeCondition}
                        className="recharge-cell recharge-cell-below"
                      />
                    </div>
                  </td>
                </tr>
                {hasRange && !simpleCardView && (
                  <tr className={`card-type-${item.version.cardType} card-range-subrow`}>
                    <td colSpan={3} className="card-range-subcell">
                      <CompactRangeMap version={item.version} />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

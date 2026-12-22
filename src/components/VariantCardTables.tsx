import { Fragment } from 'react'
import { useApp } from '../context/AppContext'
import {
  cardHasVariant,
  formatDamageParts,
  formatRange,
  formatSimpleRange,
  isOriginCardUsableInAnother,
  isOriginVariant,
  parseObtainFrom,
  resolveCardVersion,
} from '../engine/counterEngine'
import { AppLink } from '../router'
import type { CardVersion, CatalogData, FormatCode, MegamiVariant } from '../types/domain'
import { CardTypeBadges } from './CardBadges'
import { KeywordText } from './KeywordText'
import { CompactRangeMap } from './RangeMapBar'
import { RechargeInfo, isEmptyAttackEffect } from './RechargeInfo'

export function renderDamageCell(version: CardVersion) {
  const parts = formatDamageParts(version)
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
}

export function resolveVariantCardList(
  catalog: CatalogData,
  variant: MegamiVariant,
  format: FormatCode,
  seasonCode: string
) {
  const resolveForVariant = (targetVariantSlug: string) =>
    catalog.cards
      .filter((c) => cardHasVariant(c, targetVariantSlug))
      .map((c) => {
        const version = resolveCardVersion(catalog, c, format, seasonCode, targetVariantSlug)
        if (!version) return null
        const appSlot = c.appearances?.find((a) => a.variantSlug === targetVariantSlug)?.slot
        return {
          card: {
            ...c,
            slot: version.slot ?? appSlot ?? c.slot,
            name: version.name ?? c.name,
            reading: version.reading !== undefined ? version.reading : c.reading,
            kind: version.kind ?? c.kind,
            isExtra: version.isExtra !== undefined ? version.isExtra : c.isExtra,
            obtainFrom: version.obtainFrom !== undefined ? version.obtainFrom : c.obtainFrom,
          },
          version,
          tags: catalog.cardVersionTags.filter((t) => t.cardVersionId === version.id),
          ban: catalog.cardBans.find(
            (b) => b.cardSlug === c.slug && b.seasonCode === seasonCode && b.format === format
          ),
        }
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))

  const ownItems = resolveForVariant(variant.slug)
  if (isOriginVariant(variant.variantType)) {
    return ownItems
  }

  const originVariant = catalog.variants.find(
    (v) => v.megamiSlug === variant.megamiSlug && isOriginVariant(v.variantType)
  )
  if (!originVariant) {
    return ownItems
  }

  const originItems = resolveForVariant(originVariant.slug).filter((x) =>
    isOriginCardUsableInAnother(catalog, x.card, originVariant.slug, variant.slug)
  )

  return [...ownItems, ...originItems].sort((a, b) =>
    a.card.slot.localeCompare(b.card.slot, undefined, { numeric: true })
  )
}

export type VariantCardListItem = ReturnType<typeof resolveVariantCardList>[number]

export function VariantCardGroupTables({
  items,
  catalog,
}: {
  items: VariantCardListItem[]
  catalog: CatalogData
}) {
  const { simpleCardView } = useApp()
  const groups = (
    [
      {
        title: '通常札',
        items: items.filter((x) => !x.card.isExtra && x.card.kind === 'normal'),
        showType: true,
        showKind: false,
        showObtainFrom: false,
        obtainFromLabel: '取得元',
        showFlare: false,
        showCharge: true,
        alwaysShow: true,
      },
      {
        title: '切札',
        items: items.filter((x) => !x.card.isExtra && x.card.kind === 'trump'),
        showType: true,
        showKind: false,
        showObtainFrom: false,
        obtainFromLabel: '取得元',
        showFlare: true,
        showCharge: true,
        alwaysShow: true,
      },
      {
        title: 'その他',
        items: items.filter((x) => !x.card.isExtra && x.card.kind === 'other'),
        showType: true,
        showKind: true,
        showObtainFrom: false,
        obtainFromLabel: '取得元',
        showFlare: false,
        showCharge: true,
        alwaysShow: false,
      },
      {
        title: '追加札',
        items: items.filter((x) => Boolean(x.card.isExtra)),
        showType: true,
        showKind: true,
        showObtainFrom: true,
        obtainFromLabel: '取得元',
        showFlare: true,
        showCharge: true,
        alwaysShow: false,
      },
      {
        title: '効果攻撃',
        items: items.filter((x) => !x.card.isExtra && x.card.kind === 'object'),
        showType: false,
        showKind: false,
        showObtainFrom: false,
        obtainFromLabel: '発生源',
        showFlare: false,
        showCharge: false,
        alwaysShow: false,
      },
    ] as const
  ).filter((group) => group.alwaysShow || group.items.length > 0)

  return (
    <>
      {groups.map((group) => (
        <div key={group.title} className="mt-md">
          <h3>
            {group.title}（{group.items.length}枚）
          </h3>
          <div className="table-wrap">
            <table className="data-table simple-card-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>カード名</th>
                  {group.showObtainFrom && (
                    <th className="simple-mobile-hide">{group.obtainFromLabel}</th>
                  )}
                  {group.showFlare && <th className="simple-mobile-hide">消費</th>}
                  <th className={group.showType ? undefined : 'simple-mobile-only'}>種別</th>
                  <th className="simple-pc-only">間合</th>
                  <th className="simple-mobile-hide">ダメージ</th>
                  {group.showCharge && <th className="simple-mobile-hide">納</th>}
                  <th className="simple-mobile-hide">効果</th>
                </tr>
              </thead>
              <tbody>
                {group.items.map(({ card, version, tags, ban }) => {
                  const obtainRefs = parseObtainFrom(card.obtainFrom).map((ref) => ({
                    ref,
                    target: catalog.cards.find((c) => c.slug === ref || c.name === ref),
                  }))
                  const hasRange = formatRange(version) !== '-'
                  const hasLine2 = hasRange && version.cardType !== 'attack'
                  const midColSpan =
                    (group.showFlare ? 1 : 0) +
                    (group.showType ? 1 : 0) +
                    1 +
                    (group.showCharge ? 1 : 0)
                  return (
                    <Fragment key={card.slug}>
                      <tr
                        className={`card-type-${version.cardType}${hasLine2 ? ' has-simple-line2' : ''}`}
                      >
                        <td
                          data-label="No"
                          rowSpan={hasRange && !simpleCardView ? 2 : undefined}
                          className="mono mobile-hide"
                        >
                          {card.slot}
                        </td>
                        <td data-label="カード名" rowSpan={hasRange && !simpleCardView ? 2 : undefined}>
                          <div className="card-name-cell">
                            <AppLink to={`/card/${card.slug}`} className="strong-link">
                              {card.name}
                            </AppLink>
                            {ban && <span className="mini-tag ban-tag">禁止</span>}
                            {card.kind === 'trump' && version.flareCost !== null && (
                              <span className="mini-tag sub-cost mobile-only-inline simple-mobile-hide">
                                消費{version.flareCost}
                              </span>
                            )}
                          </div>
                        </td>
                        {group.showObtainFrom && (
                          <td
                            data-label={group.obtainFromLabel}
                            rowSpan={hasRange && !simpleCardView ? 2 : undefined}
                            className="simple-mobile-hide"
                          >
                            {obtainRefs.length === 0 ? (
                              <span className="muted">-</span>
                            ) : (
                              <div>
                                {obtainRefs.map((item, idx) => (
                                  <span key={`${item.ref}-${idx}`}>
                                    {idx > 0 && '、'}
                                    {item.target ? (
                                      <AppLink to={`/card/${item.target.slug}`}>
                                        {item.target.name}
                                      </AppLink>
                                    ) : (
                                      item.ref
                                    )}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                        )}
                        {group.showFlare && (
                          <td data-label="消費" className="mono mobile-hide">
                            {version.flareCost !== null ? version.flareCost : '-'}
                          </td>
                        )}
                        <td
                          data-label="種別"
                          className={group.showType ? undefined : 'simple-mobile-only'}
                        >
                          <CardTypeBadges
                            kind={card.kind}
                            version={version}
                            showKindInDetailed={group.showKind}
                            showTypeInDetailed={group.showType}
                            showChargeInDetailedMobile
                          />
                        </td>
                        <td
                          data-label="間合"
                          className={`desktop-hide simple-pc-show${!hasRange ? ' mobile-empty-hide' : ''}${version.cardType === 'attack' ? ' simple-mobile-hide' : ''}`}
                        >
                          <span className="simple-mobile-hide">
                            <CompactRangeMap version={version} />
                          </span>
                          <span className="simple-mobile-only mono">
                            {formatSimpleRange(version)}
                          </span>
                        </td>
                        <td
                          data-label="ダメージ"
                          className={`mono col-damage simple-mobile-hide${version.cardType !== 'attack' ? ' mobile-empty-hide' : ''}`}
                        >
                          {renderDamageCell(version)}
                        </td>
                        {group.showCharge && (
                          <td data-label="納" className="mono mobile-hide simple-mobile-hide">
                            {version.chargeCost !== null ? version.chargeCost : '-'}
                          </td>
                        )}
                        <td
                          data-label="効果"
                          rowSpan={hasRange && !simpleCardView ? 2 : undefined}
                          className={`simple-mobile-hide${
                            isEmptyAttackEffect(version, tags) ? ' mobile-empty-hide' : ''
                          }`}
                        >
                          <div className="effect-cell-stack">
                            <div>
                              <KeywordText text={version.effectText} />
                            </div>
                            <RechargeInfo
                              tags={tags}
                              rechargeCondition={version.rechargeCondition}
                              className="recharge-cell recharge-cell-below"
                            />
                          </div>
                        </td>
                      </tr>
                      {hasRange && !simpleCardView && (
                        <tr className={`card-type-${version.cardType} card-range-subrow`}>
                          <td colSpan={midColSpan} className="card-range-subcell">
                            <CompactRangeMap version={version} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </>
  )
}

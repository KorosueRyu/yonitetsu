import {
  cardKindLabel,
  cardKindSimpleLabel,
  cardTypeLabel,
  cardTypeSimpleLabel,
  formatSimpleAttackSummary,
  formatSimpleRange,
  subtypeLabel,
  subtypeSimpleLabel,
} from '../engine/counterEngine'
import type { CardKind, CardVersion } from '../types/domain'

interface CardTypeBadgesProps {
  kind: CardKind
  version: CardVersion
  showKindInDetailed?: boolean
  showTypeInDetailed?: boolean
  showChargeInDetailedMobile?: boolean
  includeDamageInSimple?: boolean
}

/**
 * カードの分類・種別・サブタイプバッヂを描画する。
 * 携帯版・PC版シンプル表示時は短縮表記に切り替わる。
 */
export function CardTypeBadges({
  kind,
  version,
  showKindInDetailed = true,
  showTypeInDetailed = true,
  showChargeInDetailedMobile = false,
  includeDamageInSimple = true,
}: CardTypeBadgesProps) {
  const attackDetail = includeDamageInSimple
    ? formatSimpleAttackSummary(version)
    : formatSimpleRange(version)
  return (
    <div className="badge-row">
      <span className={`kind-badge ${kind}${showKindInDetailed ? '' : ' simple-mobile-only'}`}>
        <span className="simple-mobile-hide">{cardKindLabel(kind)}</span>
        <span className="simple-mobile-only">
          {cardKindSimpleLabel(kind, version.flareCost)}
        </span>
      </span>
      <span
        className={`type-badge type-${version.cardType}${showTypeInDetailed ? '' : ' simple-mobile-only'}`}
      >
        <span className="simple-mobile-hide">{cardTypeLabel(version.cardType)}</span>
        <span className="simple-mobile-only">
          {cardTypeSimpleLabel(version.cardType, version.chargeCost, attackDetail)}
        </span>
      </span>
      {version.subtypes.map((s) => (
        <span key={s} className={`mini-tag sub-${s}`}>
          <span className="simple-mobile-hide">{subtypeLabel(s)}</span>
          <span className="simple-mobile-only">{subtypeSimpleLabel(s)}</span>
        </span>
      ))}
      {showChargeInDetailedMobile &&
        version.cardType === 'grant' &&
        version.chargeCost !== null && (
          <span className="mini-tag sub-charge mobile-only-inline simple-mobile-hide">
            納{version.chargeCost}
          </span>
        )}
    </div>
  )
}

import { KeywordText } from './KeywordText'
import type { CardVersion, CardVersionTag } from '../types/domain'

export function isEmptyAttackEffect(
  version: Pick<CardVersion, 'cardType' | 'effectText'>,
  tags: CardVersionTag[]
): boolean {
  if (version.cardType !== 'attack') return false
  const text = version.effectText.trim()
  if (text !== '' && text !== '-') return false
  return !tags.some((t) => t.tagCode === 'reprise_it' || t.tagCode === 'instant_reprise')
}

/**
 * カードの「再起」「即再起」バッヂと再起条件を表示する。
 */
export function RechargeInfo({
  tags,
  rechargeCondition,
  emptyFallback = null,
  className = 'recharge-cell',
}: {
  tags: CardVersionTag[]
  rechargeCondition: string | null
  emptyFallback?: string | null
  className?: string
}) {
  const hasReprise = tags.some((t) => t.tagCode === 'reprise_it')
  const hasInstantReprise = tags.some((t) => t.tagCode === 'instant_reprise')
  if (!hasReprise && !hasInstantReprise) {
    if (emptyFallback !== null) {
      return rechargeCondition ? <KeywordText text={rechargeCondition} /> : <>{emptyFallback}</>
    }
    return null
  }
  return (
    <div className={className}>
      {hasReprise && <span className="reprise-badge">再起</span>}
      {hasInstantReprise && <span className="reprise-badge instant">即再起</span>}
      {rechargeCondition && <KeywordText text={rechargeCondition} />}
    </div>
  )
}

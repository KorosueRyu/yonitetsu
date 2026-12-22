import { AppLink } from '../router'
import { useApp } from '../context/AppContext'
import { CardTypeBadges } from './CardBadges'
import { KeywordText } from './KeywordText'
import { MegamiCellBadges } from './MegamiCellBadges'
import {
  COUNTER_LEVEL_LABELS,
  cardKindLabel,
  formatMegamiDisplayName,
} from '../engine/counterEngine'
import type { AttackCountersResult } from '../engine/counterEngine'
import type { ReactionNegationRow, TimingKind } from '../types/domain'

const TIMING_ORDER: { key: TimingKind; title: string; desc: string }[] = [
  { key: 'before_attack', title: '攻撃前', desc: '先に仕込む・リソースを奪う' },
  { key: 'on_attack', title: '攻撃時付随', desc: '攻撃側の性質として対応をすり抜ける' },
  { key: 'state', title: '状態操作', desc: '八相・境地などの有効条件そのものを外す' },
]

export function AttackCounterTable({ result }: { result: AttackCountersResult }) {
  const { catalog, format, seasonCode } = useApp()
  if (result.unblockable) {
    return (
      <div className="notice-box warn-box">
        <strong>《対応不可》攻撃：</strong> この攻撃に対しては相手も自分も《対応》札を使用できません（打ち消し・回避表の対象外）。
      </div>
    )
  }

  const groups: {
    key: string
    label: string
    outcomeType: AttackCountersResult['rows'][number]['outcomeType']
    rows: AttackCountersResult['rows']
  }[] = []
  for (const row of result.rows) {
    const key = String(row.counterLevel ?? 'note')
    const label = row.counterLevel ? COUNTER_LEVEL_LABELS[row.counterLevel] : '補足'
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.rows.push(row)
    } else {
      groups.push({
        key,
        label,
        outcomeType: row.outcomeType,
        rows: [row],
      })
    }
  }

  return (
    <div className="timing-groups">
      {result.attackNotes.length > 0 && (
        <div className="notice-box info-box">
          {result.attackNotes.map((n, i) => (
            <p key={i}>{n.note}</p>
          ))}
        </div>
      )}
      {groups.length === 0 ? (
        <p className="muted">条件に合致する対応札が見つかりませんでした。</p>
      ) : (
        groups.map((group, gIdx) => (
          <div key={`${group.key}-${gIdx}`} className="timing-group">
            <h4 className="timing-heading">
              <span className={`outcome-badge outcome-${group.outcomeType}`}>
                {group.label}
              </span>
              <span className="muted">（{group.rows.length}件）</span>
            </h4>
            <div className="table-wrap">
              <table className="data-table simple-card-table">
                <thead>
                  <tr>
                    <th>対策レベル</th>
                    <th>カード名</th>
                    <th>メガミ</th>
                    <th>種別</th>
                    <th className="simple-mobile-hide">有効条件</th>
                    <th className="simple-mobile-hide">結果</th>
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((row, idx) => (
                    <tr
                      key={`${row.reaction.version.id}-${row.counterLevel ?? row.outcomeType}-${idx}`}
                      className={`card-type-${row.reaction.version.cardType}`}
                    >
                      <td data-label="対策レベル">
                        <span className={`outcome-badge outcome-${row.outcomeType}`}>
                          {row.counterLevel ? COUNTER_LEVEL_LABELS[row.counterLevel] : '補足'}
                        </span>
                      </td>
                      <td data-label="カード名">
                        <AppLink to={`/card/${row.reaction.card.slug}`} className="strong-link">
                          {row.reaction.card.name}
                        </AppLink>
                        {row.isOverride && <span className="mini-tag override-tag">注記</span>}
                      </td>
                      <td data-label="メガミ">
                        <MegamiCellBadges
                          catalog={catalog}
                          card={row.reaction.card}
                          variant={row.reaction.variant}
                          megami={row.reaction.megami}
                          format={format}
                          seasonCode={seasonCode}
                        />
                      </td>
                      <td data-label="種別">
                        <CardTypeBadges
                          kind={row.reaction.card.kind}
                          version={row.reaction.version}
                          includeDamageInSimple={false}
                        />
                      </td>
                      <td
                        data-label="有効条件"
                        className="simple-mobile-hide"
                        style={{ whiteSpace: 'pre-line' }}
                      >
                        <KeywordText text={row.conditionsText} />
                      </td>
                      <td data-label="結果" className="simple-mobile-hide">
                        <div className="outcome-badge-stack">
                          {row.resultText.split('\n').map((line, lineIdx) => (
                            <span key={lineIdx} className={`outcome-badge outcome-${row.outcomeType}`}>
                              <KeywordText text={line} />
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}
    </div>
  )
}

export function ReactionNegationTable({ rows }: { rows: ReactionNegationRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="muted">
        タグ突き合わせで直接該当する無効化手段はありません（汎用的な《対応不可》付与カード等がある場合は以下に表示されます）。
      </p>
    )
  }

  return (
    <div className="timing-groups">
      {TIMING_ORDER.map((group) => {
        const groupRows = rows.filter((r) => r.timing === group.key)
        if (groupRows.length === 0) return null
        return (
          <div key={group.key} className="timing-group">
            <h4 className="timing-heading">
              <span className={`timing-badge timing-${group.key}`}>{group.title}</span>
              <span className="muted"> — {group.desc}</span>
            </h4>
            <div className="table-wrap">
              <table className="data-table simple-card-table">
                <thead>
                  <tr>
                    <th>カード名</th>
                    <th>メガミ</th>
                    <th>種別</th>
                    <th>対象条件</th>
                    <th>無効化の仕組み</th>
                  </tr>
                </thead>
                <tbody>
                  {groupRows.map((row, idx) => (
                    <tr key={`${row.card.version.id}-${idx}`} className={`card-type-${row.card.version.cardType}`}>
                      <td data-label="カード名">
                        <AppLink to={`/card/${row.card.card.slug}`} className="strong-link">
                          {row.card.card.name}
                        </AppLink>
                      </td>
                      <td data-label="メガミ">
                        <AppLink to={`/megami/${row.card.variant.slug}`} className="megami-cell-link">
                          <span>
                            {formatMegamiDisplayName(row.card.megami.name, row.card.variant)}
                          </span>
                        </AppLink>
                      </td>
                      <td data-label="種別">
                        <span className={`kind-badge ${row.card.card.kind}`}>
                          {cardKindLabel(row.card.card.kind)}
                        </span>
                      </td>
                      <td data-label="対象条件">
                        <KeywordText text={row.matchedCondition} />
                      </td>
                      <td data-label="無効化の仕組み">
                        <KeywordText text={row.reason} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </div>
  )
}

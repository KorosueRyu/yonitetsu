import { useEffect, useMemo, useState } from 'react'
import { FormatUnavailableBanner } from '../components/FormatUnavailableBanner'
import { Layout } from '../components/Layout'
import { useApp } from '../context/AppContext'
import {
  cardTypeLabel,
  formatDamage,
  formatLabel,
  formatRange,
  isVariantAvailable,
  resolveCardVersion,
} from '../engine/counterEngine'
import { AppLink, useRouter } from '../router'

export function MegamiListPage() {
  const { catalog, format, seasonCode } = useApp()
  const { params } = useRouter()

  const [query, setQuery] = useState(params.get('q') ?? '')
  const [weaponFilter, setWeaponFilter] = useState('')
  const [setFilter, setSetFilter] = useState('')
  const [variantFilter, setVariantFilter] = useState<'' | 'origin' | 'another'>('')
  const [kigenOnly, setKigenOnly] = useState(false)

  useEffect(() => {
    document.title = 'メガミ図鑑一覧｜ふるよに徹底攻略（よに徹）'
  }, [])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const weapons = useMemo(() => [...new Set(catalog.megami.map((m) => m.weapon))], [catalog.megami])
  const sets = useMemo(
    () => [...new Set(catalog.variants.map((v) => v.setName).filter((s): s is string => Boolean(s)))],
    [catalog.variants]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return catalog.variants.filter((v) => {
      if (!isVariantAvailable(catalog, v.slug, format, seasonCode)) return false
      const m = megamiMap.get(v.megamiSlug)
      if (!m) return false
      if (q) {
        const hay = `${m.name} ${m.weapon} ${v.title ?? ''} ${v.roleLabel ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (weaponFilter && m.weapon !== weaponFilter) return false
      if (setFilter && v.setName !== setFilter) return false
      if (variantFilter === 'origin' && v.variantType !== 'origin') return false
      if (variantFilter === 'another' && v.variantType === 'origin') return false
      if (kigenOnly && !isVariantAvailable(catalog, v.slug, 'kigen', seasonCode)) return false
      return true
    })
  }, [catalog, format, seasonCode, megamiMap, query, weaponFilter, setFilter, variantFilter, kigenOnly])

  return (
    <Layout breadcrumbs={[{ label: 'メガミ図鑑' }]}>
      <section className="panel">
        <div className="panel-header">
          <h1>メガミ図鑑（{formatLabel(format)}）</h1>
          <span className="muted">{filtered.length}柱表示中</span>
        </div>

        <div className="filter-grid">
          <label>
            キーワード
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="メガミ名・武器・戦術..."
            />
          </label>
          <label>
            象徴武器
            <select value={weaponFilter} onChange={(e) => setWeaponFilter(e.target.value)}>
              <option value="">すべて</option>
              {weapons.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </label>
          <label>
            収録セット
            <select value={setFilter} onChange={(e) => setSetFilter(e.target.value)}>
              <option value="">すべて</option>
              {sets.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            オリジン／アナザー
            <select
              value={variantFilter}
              onChange={(e) => setVariantFilter(e.target.value as '' | 'origin' | 'another')}
            >
              <option value="">すべて</option>
              <option value="origin">オリジンのみ</option>
              <option value="another">アナザーのみ</option>
            </select>
          </label>
        </div>

        <label className="inline-check mt-sm">
          <input
            type="checkbox"
            checked={kigenOnly}
            onChange={(e) => setKigenOnly(e.target.checked)}
          />
          起源戦でも使用可能なメガミのみに絞る
        </label>

        <div className="table-wrap mt-md">
          <table className="data-table">
            <thead>
              <tr>
                <th>メガミ</th>
                <th>区分</th>
                <th>象徴武器</th>
                <th>得意間合</th>
                <th>戦術タイプ</th>
                <th>難易度</th>
                <th>収録</th>
                <th>起源戦</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => {
                const m = megamiMap.get(v.megamiSlug)!
                const kigenOk = isVariantAvailable(catalog, v.slug, 'kigen', seasonCode)
                return (
                  <tr key={v.slug}>
                    <td>
                      <AppLink to={`/megami/${v.slug}`} className="strong-link">
                        {m.name}
                        {v.variantType !== 'origin' ? `（${v.title}）` : ''}
                      </AppLink>
                    </td>
                    <td>{v.variantType === 'origin' ? 'オリジン' : 'アナザー'}</td>
                    <td>{m.weapon}</td>
                    <td className="mono">{v.bestRange ?? '-'}</td>
                    <td>{v.roleLabel ?? '-'}</td>
                    <td>{v.difficulty ?? '-'}</td>
                    <td>{v.setName ?? '-'}</td>
                    <td>{kigenOk ? '○' : '×'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  )
}

export function MegamiDetailPage({ slug }: { slug: string }) {
  const {
    catalog,
    format,
    seasonCode,
    setSeasonCode,
    posts,
    vsVotes,
    getCardAdoptionRate,
  } = useApp()

  const variant = catalog.variants.find((v) => v.slug === slug)
  const megami = variant ? catalog.megami.find((m) => m.slug === variant.megamiSlug) : undefined

  useEffect(() => {
    if (megami && variant) {
      const label = variant.variantType === 'origin' ? megami.name : `${megami.name}（${variant.title}）`
      document.title = `${label}の対策と使い方｜ふるよに徹底攻略`
    } else {
      document.title = 'メガミが見つかりません｜ふるよに徹底攻略'
    }
  }, [megami, variant])

  if (!variant || !megami) {
    return (
      <Layout breadcrumbs={[{ label: 'メガミ図鑑', to: '/megami/' }, { label: '不明' }]}>
        <section className="panel">
          <h1>指定されたメガミは見つかりませんでした</h1>
          <p>
            <AppLink to="/megami/">メガミ図鑑一覧へ戻る</AppLink>
          </p>
        </section>
      </Layout>
    )
  }

  const available = isVariantAvailable(catalog, variant.slug, format, seasonCode)
  const kigenAvailable = isVariantAvailable(catalog, variant.slug, 'kigen', seasonCode)
  const siblingVariants = catalog.variants.filter((v) => v.megamiSlug === megami.slug)

  const editorial = catalog.megamiEditorials.find(
    (e) => e.variantSlug === variant.slug && e.seasonCode === seasonCode && e.status === 'published'
  )

  const cards = catalog.cards
    .filter((c) => c.variantSlug === variant.slug)
    .map((c) => ({
      card: c,
      version: resolveCardVersion(catalog, c, format, seasonCode),
      ban: catalog.cardBans.find(
        (b) => b.cardSlug === c.slug && b.seasonCode === seasonCode && b.format === format
      ),
    }))
    .filter((x): x is { card: typeof x.card; version: NonNullable<typeof x.version>; ban: typeof x.ban } =>
      Boolean(x.version)
    )

  const relatedPosts = posts.filter(
    (p) => p.format === format && (p.selfVariants.includes(variant.slug) || p.opponentVariants.includes(variant.slug))
  )

  const relatedUpdates = catalog.cardUpdates.filter((u) =>
    cards.some((c) => c.card.slug === u.cardSlug)
  )

  const relatedVs = vsVotes.filter(
    (v) => v.variantA === variant.slug || v.variantB === variant.slug
  )

  const availablePool = catalog.variants.filter((v) =>
    isVariantAvailable(catalog, v.slug, format, seasonCode)
  )
  const currentIdx = availablePool.findIndex((v) => v.slug === variant.slug)
  const prevVariant = currentIdx > 0 ? availablePool[currentIdx - 1] : null
  const nextVariant =
    currentIdx >= 0 && currentIdx < availablePool.length - 1 ? availablePool[currentIdx + 1] : null
  const megamiMap = new Map(catalog.megami.map((m) => [m.slug, m]))
  const cardMap = new Map(cards.map((c) => [c.card.slug, c]))

  const watchCards = cards.filter(
    (c) => c.card.kind === 'trump' || c.version.subtypes.includes('reaction')
  )

  return (
    <Layout
      breadcrumbs={[
        { label: 'メガミ図鑑', to: '/megami/' },
        { label: `${megami.name}${variant.variantType !== 'origin' ? `（${variant.title}）` : ''}` },
      ]}
    >
      {!available && (
        <FormatUnavailableBanner
          variantSlug={variant.slug}
          entityName={`${megami.name}${variant.title ? `（${variant.title}）` : ''}`}
        />
      )}

      {/* 1. ヘッダー */}
      <section className="panel">
        <div className="entity-header">
          <div>
            <h1>
              {megami.name}
              {variant.variantType !== 'origin' && (
                <span className="variant-sub">（アナザー：{variant.title}）</span>
              )}
            </h1>
            <p className="muted">
              象徴武器：{megami.weapon} ／ プール系列：
              {variant.poolSeries === 'shinmaku' ? '新幕（古典戦枠）' : '再演'}
            </p>
          </div>
          <div className="inline-actions">
            <AppLink to={`/quick/?o1=${variant.slug}`} className="btn btn-sm btn-primary">
              早見表で見る
            </AppLink>
            <AppLink to={`/tool/simulator/?s1=${variant.slug}`} className="btn btn-sm">
              シミュレータで組む
            </AppLink>
          </div>
        </div>

        {/* バリアントタブ & シーズンタブ（URL不変） */}
        <div className="subtab-bar">
          {siblingVariants.length > 1 && (
            <div className="tab-group">
              <span className="tab-label">版：</span>
              {siblingVariants.map((sv) => (
                <AppLink
                  key={sv.slug}
                  to={`/megami/${sv.slug}`}
                  className={`tab-btn ${sv.slug === variant.slug ? 'active' : ''}`}
                >
                  {sv.variantType === 'origin' ? 'オリジン' : sv.title ?? sv.variantType}
                </AppLink>
              ))}
            </div>
          )}
          <div className="tab-group">
            <span className="tab-label">シーズン：</span>
            {catalog.seasons.map((s) => (
              <button
                key={s.code}
                type="button"
                className={`tab-btn ${seasonCode === s.code ? 'active' : ''}`}
                onClick={() => setSeasonCode(s.code)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap mt-md">
          <table className="kv-table">
            <tbody>
              <tr>
                <th>得意間合</th>
                <td className="mono">{variant.bestRange ?? '-'}</td>
                <th>戦術タイプ</th>
                <td>{variant.roleLabel ?? '-'}</td>
              </tr>
              <tr>
                <th>難易度</th>
                <td>{variant.difficulty ?? '-'}</td>
                <th>収録セット</th>
                <td>{variant.setName ?? '-'}</td>
              </tr>
              <tr>
                <th>起源戦使用可否</th>
                <td>{kigenAvailable ? '使用可能' : '使用不可'}</td>
                <th>フォーマット状態</th>
                <td>
                  {available ? `${formatLabel(format)}で使用可` : `${formatLabel(format)}では使用不可`}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 2. 一言でいうと（結論最上部） */}
        <div className="conclusion-box mt-md">
          <strong>一言でいうと：</strong>{' '}
          {editorial?.summary ?? '対策・解説は現在準備中です（※数値データとカード一覧のみ表示）。'}
        </div>
      </section>

      {/* 3. 相手にしたときの対策 */}
      <section className="panel">
        <h2>相手にしたときの対策</h2>
        {!editorial ? (
          <div className="notice-box info-box">
            <strong>対策は準備中：</strong> このメガミ（または選択中シーズン）の編集対策欄は未作成です。下の「警戒カード・カード一覧」から各カードの自動生成対策表を確認できます。
          </div>
        ) : (
          <>
            <p>{editorial.counterText}</p>
            {editorial.avoidActions.length > 0 && (
              <div className="mt-sm">
                <h3>やってはいけないこと</h3>
                <ul className="bullet-list">
                  {editorial.avoidActions.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
            {editorial.deckCheck.length > 0 && (
              <div className="mt-sm">
                <h3>眼前構築チェック（積みたいカードの種類）</h3>
                <ul className="bullet-list">
                  {editorial.deckCheck.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        <h3 className="mt-md">警戒すべきカード（切札・主要対応）</h3>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>カード名</th>
                <th>枠</th>
                <th>間合</th>
                <th>ダメ / 消費</th>
                <th>効果要約</th>
              </tr>
            </thead>
            <tbody>
              {watchCards.map(({ card, version }) => (
                <tr key={card.slug}>
                  <td>
                    <AppLink to={`/card/${card.slug}`} className="strong-link">
                      {card.name}
                    </AppLink>
                  </td>
                  <td>
                    <span className={`kind-badge ${card.kind}`}>
                      {card.kind === 'trump' ? '切札' : '通常'}
                    </span>
                  </td>
                  <td className="mono">{formatRange(version)}</td>
                  <td className="mono">
                    {version.cardType === 'attack'
                      ? formatDamage(version)
                      : version.flareCost !== null
                        ? `フレア${version.flareCost}`
                        : '-'}
                  </td>
                  <td>{version.effectText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. 自分で使うとき */}
      <section className="panel">
        <h2>自分で使うとき</h2>
        {editorial ? (
          <>
            {editorial.winCondition && (
              <p>
                <strong>主な勝ち筋：</strong> {editorial.winCondition}
              </p>
            )}
            {editorial.usageText && <p>{editorial.usageText}</p>}
            <p className="muted">
              具体的な2柱ペアの構築・対面別の細かな解説は{' '}
              <AppLink to={`/build/?v=${variant.slug}`}>このメガミを含む投稿一覧</AppLink> をご覧ください。
            </p>
          </>
        ) : (
          <p className="muted">使い方ガイドは準備中です。</p>
        )}
      </section>

      {/* 5. カード11枚一覧（自動＋一言評価） */}
      <section className="panel">
        <div className="panel-header">
          <h2>カード一覧（通常7・切札4）</h2>
          <span className="auto-label">採用率は投稿から自動集計</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>枠</th>
                <th>カード名</th>
                <th>種別</th>
                <th>間合</th>
                <th>ダメ / 消費</th>
                <th>採用率</th>
                <th>一言評価</th>
              </tr>
            </thead>
            <tbody>
              {cards.map(({ card, version, ban }) => {
                const adopt = getCardAdoptionRate(card.slug, variant.slug)
                const note = editorial?.cardNotes?.[card.slug]
                return (
                  <tr key={card.slug}>
                    <td className="mono">{card.slot}</td>
                    <td>
                      <AppLink to={`/card/${card.slug}`} className="strong-link">
                        {card.name}
                      </AppLink>
                      {ban && <span className="mini-tag ban-tag">禁止</span>}
                    </td>
                    <td>
                      <span className={`kind-badge ${card.kind}`}>
                        {card.kind === 'trump' ? '切札' : '通常'}
                      </span>{' '}
                      <small>{cardTypeLabel(version.cardType)}</small>
                    </td>
                    <td className="mono">{formatRange(version)}</td>
                    <td className="mono">
                      {version.cardType === 'attack'
                        ? formatDamage(version)
                        : version.flareCost !== null
                          ? `フレア${version.flareCost}`
                          : version.chargeCost !== null
                            ? `納${version.chargeCost}`
                            : '-'}
                    </td>
                    <td className="mono">
                      {adopt.pct !== null ? `${adopt.pct}% (${adopt.count}/${adopt.total})` : '-'}
                    </td>
                    <td>{note ?? <span className="muted">-</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 6. 自動欄（関連投稿・相性投票・更新履歴） */}
      <section className="grid-2">
        <div className="panel">
          <div className="panel-header">
            <h2>関連投稿</h2>
            <span className="auto-label">自動集計</span>
          </div>
          {relatedPosts.length === 0 ? (
            <p className="muted">このフォーマットの関連投稿はまだありません。</p>
          ) : (
            <ul className="compact-list">
              {relatedPosts.map((p) => (
                <li key={p.id}>
                  <span className="mini-tag">{p.postType}</span>{' '}
                  <AppLink to={`/build/${p.id}`}>{p.title}</AppLink>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2>相性投票集計・更新履歴</h2>
            <span className="auto-label">自動集計</span>
          </div>
          {relatedVs.length > 0 && (
            <ul className="compact-list">
              {relatedVs.map((vs, idx) => {
                const isA = vs.variantA === variant.slug
                const otherSlug = isA ? vs.variantB : vs.variantA
                const other = catalog.variants.find((x) => x.slug === otherSlug)
                const otherMegami = other ? megamiMap.get(other.megamiSlug) : null
                const myWins = isA ? vs.aWins : vs.bWins
                const oppWins = isA ? vs.bWins : vs.aWins
                return (
                  <li key={idx}>
                    対 <AppLink to={`/megami/${otherSlug}`}>{otherMegami?.name ?? otherSlug}</AppLink>：
                    有利 {myWins} / 五分 {vs.even} / 不利 {oppWins}
                  </li>
                )
              })}
            </ul>
          )}
          {relatedUpdates.length > 0 && (
            <ul className="compact-list mt-sm">
              {relatedUpdates.map((u) => (
                <li key={u.id}>
                  <strong>{cardMap.get(u.cardSlug)?.card.name ?? u.cardSlug}</strong> ({u.seasonCode}):{' '}
                  {u.note}
                </li>
              ))}
            </ul>
          )}
          {relatedVs.length === 0 && relatedUpdates.length === 0 && (
            <p className="muted">集計データはまだありません。</p>
          )}
        </div>
      </section>

      {/* 7. 下部：入手・設定・前後リンク */}
      <section className="panel">
        <h2>入手方法・紹介</h2>
        <p>
          <strong>入手方法：</strong> {variant.acquisitionNote ?? '-'}
        </p>
        <p>
          <strong>紹介：</strong> {variant.loreIntro ?? '-'}
        </p>
        <div className="prev-next-nav mt-md">
          <div>
            {prevVariant && (
              <AppLink to={`/megami/${prevVariant.slug}`}>
                ← 前のメガミ：{megamiMap.get(prevVariant.megamiSlug)?.name}
              </AppLink>
            )}
          </div>
          <div>
            {nextVariant && (
              <AppLink to={`/megami/${nextVariant.slug}`}>
                次のメガミ：{megamiMap.get(nextVariant.megamiSlug)?.name} →
              </AppLink>
            )}
          </div>
        </div>
      </section>
    </Layout>
  )
}

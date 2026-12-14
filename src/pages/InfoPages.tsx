import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { GLOSSARY_ITEMS, NEWS_ITEMS } from '../data/communitySeed'
import { useApp } from '../context/AppContext'
import { formatDamage, formatLabel, formatRange, isVariantAvailable, resolveCardVersion } from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'

export function MetaPage() {
  const { catalog, format, seasonCode, posts } = useApp()

  useEffect(() => {
    document.title = '環境・使用率ランキング｜ふるよに徹底攻略（よに徹）'
  }, [])

  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? (v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`) : slug
  }

  const formatPosts = useMemo(
    () => posts.filter((p) => p.format === format && p.seasonCode === seasonCode),
    [posts, format, seasonCode]
  )

  const megamiRank = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of formatPosts) {
      for (const s of p.selfVariants) {
        counts.set(s, (counts.get(s) ?? 0) + 1)
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [formatPosts])

  const pairRank = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of formatPosts) {
      if (p.selfVariants.length >= 2) {
        const key = [...p.selfVariants.slice(0, 2)].sort().join('-')
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [formatPosts])

  return (
    <Layout breadcrumbs={[{ label: '環境・使用率ランキング' }]}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h1>環境・使用率ランキング（{formatLabel(format)}）</h1>
            <p className="muted">
              投稿データから自動集計したシーズン別ランキングです（現在は暫定サンプル投稿ベース）。大会結果の網羅は公式ページに委ね、本サイトでは構築動向に焦点を当てます。
            </p>
          </div>
          <span className="auto-label">投稿から自動集計</span>
        </div>

        <div className="grid-2 mt-md">
          <div className="panel">
            <h2>メガミ別 登場数ランキング</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th>順位</th>
                  <th>メガミ</th>
                  <th>投稿数</th>
                </tr>
              </thead>
              <tbody>
                {megamiRank.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="muted">
                      集計対象データがありません。
                    </td>
                  </tr>
                ) : (
                  megamiRank.map(([slug, count], idx) => (
                    <tr key={slug}>
                      <td className="mono">{idx + 1}</td>
                      <td>
                        <AppLink to={`/megami/${slug}`}>{labelFor(slug)}</AppLink>
                      </td>
                      <td className="mono">{count}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="panel">
            <h2>ペア別 登場数ランキング</h2>
            <table className="data-table">
              <thead>
                <tr>
                  <th>順位</th>
                  <th>ペア</th>
                  <th>投稿数</th>
                </tr>
              </thead>
              <tbody>
                {pairRank.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="muted">
                      集計対象データがありません。
                    </td>
                  </tr>
                ) : (
                  pairRank.map(([pairSlug, count], idx) => (
                    <tr key={pairSlug}>
                      <td className="mono">{idx + 1}</td>
                      <td>
                        <AppLink to={`/pair/${pairSlug}`}>{pairSlug}</AppLink>
                      </td>
                      <td className="mono">{count}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </Layout>
  )
}

export function VsMatrixPage({ focusSlug }: { focusSlug?: string }) {
  const { catalog, format, seasonCode, vsVotes, castVsVote, user, loginAs } = useApp()

  useEffect(() => {
    document.title = '相性投票マトリクス｜ふるよに徹底攻略（よに徹）'
  }, [])

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])
  const labelFor = (slug: string) => {
    const v = catalog.variants.find((x) => x.slug === slug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    return v && m ? (v.variantType === 'origin' ? m.name : `${m.name}（${v.title}）`) : slug
  }

  const [varA, setVarA] = useState(focusSlug ?? availableVariants[0]?.slug ?? 'yurina')
  const [varB, setVarB] = useState(availableVariants[2]?.slug ?? 'saine')

  const displayedVotes = focusSlug
    ? vsVotes.filter((v) => v.variantA === focusSlug || v.variantB === focusSlug)
    : vsVotes

  return (
    <Layout breadcrumbs={[{ label: '相性投票マトリクス' }]}>
      <section className="panel">
        <h1>相性投票（メガミ対面マトリクス）</h1>
        <p className="muted">メガミ同士の相性投票結果です。投票にはアカウント連携が必要です。</p>

        <div className="panel mt-md">
          <h2>投票する</h2>
          <div className="filter-grid">
            <label>
              メガミ A
              <select value={varA} onChange={(e) => setVarA(e.target.value)}>
                {availableVariants.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {labelFor(v.slug)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              メガミ B
              <select value={varB} onChange={(e) => setVarB(e.target.value)}>
                {availableVariants.map((v) => (
                  <option key={v.slug} value={v.slug}>
                    {labelFor(v.slug)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {user ? (
            <div className="inline-actions mt-sm">
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={varA === varB}
                onClick={() => castVsVote(varA, varB, 'a')}
              >
                {labelFor(varA)} 有利
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={varA === varB}
                onClick={() => castVsVote(varA, varB, 'even')}
              >
                五分
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={varA === varB}
                onClick={() => castVsVote(varA, varB, 'b')}
              >
                {labelFor(varB)} 有利
              </button>
            </div>
          ) : (
            <div className="inline-actions mt-sm">
              <span className="muted">投票にはログインが必要です：</span>
              <button type="button" className="btn btn-sm" onClick={() => loginAs('demo')}>
                デモログイン
              </button>
            </div>
          )}
        </div>

        <div className="table-wrap mt-md">
          <table className="data-table">
            <thead>
              <tr>
                <th>メガミ A</th>
                <th>メガミ B</th>
                <th>A 有利</th>
                <th>五分</th>
                <th>B 有利</th>
              </tr>
            </thead>
            <tbody>
              {displayedVotes.map((v, i) => (
                <tr key={i}>
                  <td>
                    <AppLink to={`/megami/${v.variantA}`}>{labelFor(v.variantA)}</AppLink>
                  </td>
                  <td>
                    <AppLink to={`/megami/${v.variantB}`}>{labelFor(v.variantB)}</AppLink>
                  </td>
                  <td className="mono">{v.aWins}</td>
                  <td className="mono">{v.even}</td>
                  <td className="mono">{v.bWins}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Layout>
  )
}

export function SeasonPage({ seasonId }: { seasonId?: string }) {
  const { catalog, format, seasonCode } = useApp()
  const targetSeason = seasonId ?? seasonCode
  const seasonObj = catalog.seasons.find((s) => s.code === targetSeason) ?? catalog.seasons[0]

  useEffect(() => {
    document.title = `${seasonObj?.name ?? 'シーズン'} 更新・禁止改定｜ふるよに徹底攻略`
  }, [seasonObj])

  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.slug, c])), [catalog.cards])
  const updates = catalog.cardUpdates.filter((u) => u.seasonCode === targetSeason)
  const bans = catalog.cardBans.filter((b) => b.seasonCode === targetSeason)

  return (
    <Layout breadcrumbs={[{ label: 'シーズン更新', to: `/season/${targetSeason}` }, { label: seasonObj?.name ?? targetSeason }]}>
      <section className="panel">
        <div className="panel-header">
          <h1>{seasonObj?.name ?? targetSeason} 更新・禁止改定</h1>
          <div className="tab-group">
            {catalog.seasons.map((s) => (
              <AppLink
                key={s.code}
                to={`/season/${s.code}`}
                className={`tab-btn ${s.code === targetSeason ? 'active' : ''}`}
              >
                {s.name}
              </AppLink>
            ))}
          </div>
        </div>

        <h2 className="mt-md">更新カード一覧・新旧比較</h2>
        {updates.length === 0 ? (
          <p className="muted">このシーズンの更新記録はありません。</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>カード名</th>
                  <th>変更メモ</th>
                  <th>過去版 → 現行版（間合 / ダメ）</th>
                </tr>
              </thead>
              <tbody>
                {updates.map((u) => {
                  const card = cardMap.get(u.cardSlug)
                  const prevVer = card
                    ? resolveCardVersion(catalog, card, format, catalog.seasons[0].code)
                    : null
                  const curVer = card ? resolveCardVersion(catalog, card, format, targetSeason) : null
                  return (
                    <tr key={u.id}>
                      <td>
                        <AppLink to={`/card/${u.cardSlug}`} className="strong-link">
                          {card?.name ?? u.cardSlug}
                        </AppLink>
                      </td>
                      <td>{u.note}</td>
                      <td className="mono">
                        {prevVer && curVer
                          ? `${formatRange(prevVer)} (${formatDamage(prevVer)}) → ${formatRange(curVer)} (${formatDamage(curVer)})`
                          : '-'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <h2 className="mt-md">フォーマット別 禁止カード（{targetSeason}）</h2>
        {bans.length === 0 ? (
          <p className="muted">登録された禁止カードはありません。</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>フォーマット</th>
                  <th>カード名</th>
                  <th>理由・補足</th>
                </tr>
              </thead>
              <tbody>
                {bans.map((b, idx) => (
                  <tr key={idx}>
                    <td>{formatLabel(b.format)}</td>
                    <td>
                      <AppLink to={`/card/${b.cardSlug}`}>
                        {cardMap.get(b.cardSlug)?.name ?? b.cardSlug}
                      </AppLink>
                    </td>
                    <td>{b.reason ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Layout>
  )
}

export function GuidePage() {
  useEffect(() => {
    document.title = 'ルール・初心者ガイド・用語集｜ふるよに徹底攻略'
  }, [])

  return (
    <Layout breadcrumbs={[{ label: 'ルール・初心者・用語集' }]}>
      <section className="panel">
        <h1>初心者ガイド・基本用語集</h1>
        <p className="muted">
          『桜降る代に決闘を』で特定の切札や対応札に負けたときに確認したい基本概念を整理しています。
        </p>
        <dl className="glossary-list mt-md">
          {GLOSSARY_ITEMS.map((g) => (
            <div key={g.term} className="glossary-item">
              <dt>{g.term}</dt>
              <dd>{g.desc}</dd>
            </div>
          ))}
        </dl>
      </section>
    </Layout>
  )
}

export function QaListPage() {
  const { catalog } = useApp()
  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.slug, c])), [catalog.cards])

  useEffect(() => {
    document.title = '裁定Q&A｜ふるよに徹底攻略（よに徹）'
  }, [])

  return (
    <Layout breadcrumbs={[{ label: '裁定Q&A' }]}>
      <section className="panel">
        <h1>裁定・ルールQ&A</h1>
        <p className="muted">対策表やステップ対応周りで初心者が迷いやすいポイントをまとめています。</p>
        <div className="ruling-list mt-md">
          {catalog.rulings.map((r) => (
            <div key={r.id} className="ruling-item">
              {r.cardSlug && (
                <div className="mb-xs">
                  <AppLink to={`/card/${r.cardSlug}`} className="mini-tag">
                    {cardMap.get(r.cardSlug)?.name ?? r.cardSlug}
                  </AppLink>
                </div>
              )}
              <p>
                <strong>Q.</strong> {r.question}
              </p>
              <p>
                <strong>A.</strong> {r.answer}
              </p>
            </div>
          ))}
        </div>
      </section>
    </Layout>
  )
}

export function BbsPage() {
  const { bbsTopics, addBbsTopic, addBbsReply, user, loginAs } = useApp()
  const [cat, setCat] = useState<'qa' | 'match' | 'discussion'>('qa')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [replyText, setReplyText] = useState<Record<string, string>>({})

  useEffect(() => {
    document.title = 'コミュニティBBS（知恵袋・対戦募集）｜ふるよに徹底攻略'
  }, [])

  const submitTopic = (e: FormEvent) => {
    e.preventDefault()
    if (addBbsTopic(cat, title, body)) {
      setTitle('')
      setBody('')
    }
  }

  return (
    <Layout breadcrumbs={[{ label: 'コミュニティBBS' }]}>
      <section className="panel">
        <h1>コミュニティ（知恵袋・対戦募集BBS）</h1>
        {!user ? (
          <div className="notice-box info-box mt-sm">
            トピック作成・返信にはアカウント連携が必要です。
            <button type="button" className="btn btn-sm btn-primary ml-sm" onClick={() => loginAs('demo')}>
              デモログイン
            </button>
          </div>
        ) : (
          <form onSubmit={submitTopic} className="panel mt-md">
            <h2>新規トピック投稿</h2>
            <div className="filter-grid">
              <label>
                カテゴリ
                <select value={cat} onChange={(e) => setCat(e.target.value as 'qa' | 'match' | 'discussion')}>
                  <option value="qa">質問・知恵袋</option>
                  <option value="match">対戦募集</option>
                  <option value="discussion">雑談・考察</option>
                </select>
              </label>
              <label>
                タイトル
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required />
              </label>
            </div>
            <label className="block-label mt-sm">
              本文
              <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} required />
            </label>
            <button type="submit" className="btn btn-sm btn-primary mt-sm">
              投稿する
            </button>
          </form>
        )}

        <div className="bbs-list mt-md">
          {bbsTopics.map((t) => (
            <article key={t.id} className="panel mt-sm">
              <div className="inline-actions">
                <span className="mini-tag">{t.category}</span>
                <strong>{t.title}</strong>
              </div>
              <p className="muted small-text">
                {t.authorName} / {t.createdAt}
              </p>
              <p>{t.body}</p>
              {t.replies.length > 0 && (
                <ul className="compact-list mt-sm">
                  {t.replies.map((r) => (
                    <li key={r.id}>
                      <strong>{r.authorName}</strong> ({r.createdAt}): {r.body}
                    </li>
                  ))}
                </ul>
              )}
              {user && (
                <div className="inline-actions mt-sm">
                  <input
                    type="text"
                    value={replyText[t.id] ?? ''}
                    onChange={(e) => setReplyText({ ...replyText, [t.id]: e.target.value })}
                    placeholder="返信を入力..."
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      if (addBbsReply(t.id, replyText[t.id] ?? '')) {
                        setReplyText({ ...replyText, [t.id]: '' })
                      }
                    }}
                  >
                    返信
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </Layout>
  )
}

export function NewsPage() {
  useEffect(() => {
    document.title = '更新情報・ニュース｜ふるよに徹底攻略（よに徹）'
  }, [])

  return (
    <Layout breadcrumbs={[{ label: '更新情報' }]}>
      <section className="panel">
        <h1>更新情報・お知らせ</h1>
        <ul className="compact-list mt-md">
          {NEWS_ITEMS.map((n) => (
            <li key={n.id}>
              <span className="mono muted">{n.date}</span> <span className="mini-tag">{n.category}</span>{' '}
              {n.link ? <AppLink to={n.link}>{n.title}</AppLink> : <strong>{n.title}</strong>}
              <p>{n.summary}</p>
            </li>
          ))}
        </ul>
      </section>
    </Layout>
  )
}

export function UserProfilePage({ userId }: { userId: string }) {
  const { user, posts, bookmarks } = useApp()

  useEffect(() => {
    document.title = 'アカウント・マイページ｜ふるよに徹底攻略'
  }, [])

  const myPosts = posts.filter((p) => p.userId === userId)
  const bookmarkedPosts = posts.filter((p) => bookmarks.includes(p.id))

  return (
    <Layout breadcrumbs={[{ label: 'ユーザーページ' }]}>
      <section className="panel">
        <h1>{user?.id === userId ? user.name : `ユーザー (${userId})`}</h1>
        <div className="grid-2 mt-md">
          <div className="panel">
            <h2>投稿一覧（{myPosts.length}件）</h2>
            <ul className="compact-list">
              {myPosts.map((p) => (
                <li key={p.id}>
                  <AppLink to={`/build/${p.id}`}>{p.title}</AppLink>
                </li>
              ))}
            </ul>
          </div>
          <div className="panel">
            <h2>ブックマーク（{bookmarkedPosts.length}件）</h2>
            <ul className="compact-list">
              {bookmarkedPosts.map((p) => (
                <li key={p.id}>
                  <AppLink to={`/build/${p.id}`}>{p.title}</AppLink>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </Layout>
  )
}

export function StaticPage({ page }: { page: 'about' | 'terms' | 'privacy' | 'credits' | 'contact' }) {
  const titles = {
    about: 'このサイトについて',
    terms: '利用規約',
    privacy: 'プライバシーポリシー',
    credits: '権利表記・クレジット',
    contact: 'お問い合わせ',
  }

  useEffect(() => {
    document.title = `${titles[page]}｜ふるよに徹底攻略（よに徹）`
  }, [page])

  return (
    <Layout breadcrumbs={[{ label: titles[page] }]}>
      <section className="panel">
        <h1>{titles[page]}</h1>
        {page === 'about' && (
          <div className="prose-body mt-md">
            <p>
              <strong>ふるよに徹底攻略（よに徹）</strong>は、ボードゲーム『桜降る代に決闘を』の非公式攻略・対策データベースです。強い切札に負けた初心者がカード名から即座に対策を調べられるよう、図鑑と自動生成対策表を中心軸としています。
            </p>
            <p>
              現在掲載されているカード数値・解説の一部は開発検証用の暫定データです。本番データ投入前に公式カードリストと照合する運用としています。
            </p>
          </div>
        )}
        {page === 'credits' && (
          <div className="prose-body mt-md">
            <p>本サイトは公式二次創作ガイドラインおよびふるよに再演コモンズの方針を遵守して設計・運用されます。</p>
            <ul>
              <li>
                原作：『桜降る代に決闘を』（
                <a href="https://furuyoni.sekiseiro.com/" target="_blank" rel="noreferrer">
                  https://furuyoni.sekiseiro.com/
                </a>
                ）
              </li>
              <li>
                素材・設定資料参照：ふるよに再演コモンズ / BakaFire, TOKIAME（
                <a
                  href="https://furuyoni.sekiseiro.com/re/add-contents/commons/"
                  target="_blank"
                  rel="noreferrer"
                >
                  https://furuyoni.sekiseiro.com/re/add-contents/commons/
                </a>
                ）
              </li>
            </ul>
            <p>
              コモンズの「画像を単に羅列しただけのページ」禁止条項に基づき、編集解説が未作成のページではカード画像を表示しません。
            </p>
          </div>
        )}
        {page === 'terms' && (
          <div className="prose-body mt-md">
            <p>本サイトは非公式ファンサイトです。投稿コンテンツの責任は各投稿者に帰属し、公序良俗・公式ガイドラインに反する投稿は非表示とする場合があります。</p>
          </div>
        )}
        {page === 'privacy' && (
          <div className="prose-body mt-md">
            <p>対戦フォーマット選択の保持には Cookie を使用し、最近見た早見表やローカル検証用の投稿・ブックマークはブラウザの localStorage に保存されます。</p>
          </div>
        )}
        {page === 'contact' && (
          <div className="prose-body mt-md">
            <p>誤植・裁定情報の訂正や権利者様からのご連絡窓口（運営準備中のためプレースホルダ表示）。</p>
          </div>
        )}
      </section>
    </Layout>
  )
}

export function NotFoundPage() {
  const { pathname } = useRouter()
  useEffect(() => {
    document.title = 'ページが見つかりません｜ふるよに徹底攻略'
  }, [])
  return (
    <Layout breadcrumbs={[{ label: '404' }]}>
      <section className="panel">
        <h1>ページが見つかりませんでした ({pathname})</h1>
        <button type="button" className="btn btn-primary btn-sm mt-sm" onClick={() => navigate('/')}>
          トップページへ戻る
        </button>
      </section>
    </Layout>
  )
}

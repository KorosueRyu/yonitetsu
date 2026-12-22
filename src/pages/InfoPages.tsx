import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Layout } from '../components/Layout'
import { GLOSSARY_ITEMS, NEWS_ITEMS } from '../data/communitySeed'
import { useApp } from '../context/AppContext'
import { formatDamage, formatLabel, formatRange, resolveCardVersion } from '../engine/counterEngine'
import { AppLink, navigate, useRouter } from '../router'
import {
  deletePostDraft,
  formatDraftDisplayTitle,
  formatDraftSavedAt,
  readPostDrafts,
  type PostDraft,
} from '../utils/drafts'

export function SeasonPage({ seasonId }: { seasonId?: string }) {
  const { catalog, format, seasonCode } = useApp()
  const targetSeason = seasonId ?? seasonCode
  const seasonObj = catalog.seasons.find((s) => s.code === targetSeason) ?? catalog.seasons[0]

  useEffect(() => {
    document.title = `${seasonObj?.name ?? 'シーズン'} 更新・禁止改定｜ふるよに徹底攻略`
  }, [seasonObj])

  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.slug, c])), [catalog.cards])
  const updates = catalog.cardUpdates.filter((u) => u.seasonCode === targetSeason)
  const bans = catalog.cardBans.filter((b) => b.seasonCode === targetSeason && b.format === format)
  const targetSeasonIdx = catalog.seasons.findIndex((s) => s.code === targetSeason)
  const prevSeasonCode =
    targetSeasonIdx > 0 ? catalog.seasons[targetSeasonIdx - 1].code : catalog.seasons[0]?.code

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

        {seasonObj?.updateUrl && (
          <p className="mt-sm">
            <strong>公式カード更新記事：</strong>{' '}
            <a href={seasonObj.updateUrl} target="_blank" rel="noopener noreferrer">
              {seasonObj.updateUrl} ↗
            </a>
          </p>
        )}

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
                  <th>過去版 → 現行版（間合 / ダメージ）</th>
                </tr>
              </thead>
              <tbody>
                {updates.map((u) => {
                  const card = cardMap.get(u.cardSlug)
                  const prevVer =
                    card && prevSeasonCode
                      ? resolveCardVersion(catalog, card, format, prevSeasonCode)
                      : null
                  const curVer = card ? resolveCardVersion(catalog, card, format, targetSeason) : null
                  const prevName = prevVer?.name ?? card?.name ?? u.cardSlug
                  const curName = curVer?.name ?? card?.name ?? u.cardSlug
                  const hasNameChange = Boolean(prevVer && curVer && prevName !== curName)
                  return (
                    <tr key={u.id}>
                      <td>
                        <AppLink to={`/card/${u.cardSlug}`} className="strong-link">
                          {curName}
                        </AppLink>
                        {hasNameChange && (
                          <div className="muted small-text">
                            名称変更：{prevName} → {curName}
                          </div>
                        )}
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

        <h2 className="mt-md">
          禁止カード（{formatLabel(format)} / {targetSeason}）
        </h2>
        {bans.length === 0 ? (
          <p className="muted">このフォーマットで登録された禁止カードはありません。</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>カード名</th>
                  <th>禁止条件</th>
                  <th>理由・補足</th>
                  <th>更新記事</th>
                </tr>
              </thead>
              <tbody>
                {bans.map((b, idx) => (
                  <tr key={idx}>
                    <td>
                      <AppLink to={`/card/${b.cardSlug}`}>
                        {cardMap.get(b.cardSlug)?.name ?? b.cardSlug}
                      </AppLink>
                    </td>
                    <td>{b.banCondition ?? '-'}</td>
                    <td>{b.reason ?? '-'}</td>
                    <td>
                      {b.sourceUrl ? (
                        <a href={b.sourceUrl} target="_blank" rel="noopener noreferrer">
                          記事 ↗
                        </a>
                      ) : (
                        '-'
                      )}
                    </td>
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
  const { catalog } = useApp()

  useEffect(() => {
    document.title = 'ルール・初心者ガイド・用語集｜ふるよに徹底攻略'
  }, [])

  const items =
    catalog.guideItems && catalog.guideItems.length > 0
      ? catalog.guideItems
      : GLOSSARY_ITEMS.map((g, idx) => ({
        id: idx + 1,
        sortOrder: (idx + 1) * 10,
        category: '',
        term: g.term,
        description: g.desc,
      }))

  return (
    <Layout breadcrumbs={[{ label: 'ルール・初心者・用語集' }]}>
      <section className="panel">
        <h1>初心者ガイド・基本用語集（暫定）</h1>
        <p className="muted">
          『桜降る代に決闘を』で特定の切札や対応札に負けたときに確認したい基本概念を整理しています。
        </p>
        <dl className="glossary-list mt-md">
          {items.map((g) => (
            <div key={g.id} className="glossary-item">
              <dt>
                {g.category && <span className="mini-tag">{g.category}</span>}{' '}
                {g.term}
              </dt>
              <dd>{g.description}</dd>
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
    document.title = '裁定Q&A｜ふるよに徹底攻略'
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
export function NewsPage() {
  useEffect(() => {
    document.title = '更新情報・ニュース｜ふるよに徹底攻略'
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
  const { catalog, user, posts, bookmarks } = useApp()

  useEffect(() => {
    document.title = 'アカウント・マイページ｜ふるよに徹底攻略'
  }, [])

  const myPosts = posts.filter((p) => p.userId === userId)
  const bookmarkedPosts = posts.filter((p) => bookmarks.includes(p.id))
  const isSelf = user?.id === userId
  const [deckDrafts, setDeckDrafts] = useState<PostDraft[]>(() =>
    isSelf ? readPostDrafts('deck') : []
  )
  const [sanjitsuDrafts, setSanjitsuDrafts] = useState<PostDraft[]>(() =>
    isSelf ? readPostDrafts('sanjitsu') : []
  )

  useEffect(() => {
    setDeckDrafts(isSelf ? readPostDrafts('deck') : [])
    setSanjitsuDrafts(isSelf ? readPostDrafts('sanjitsu') : [])
  }, [isSelf])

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
        {isSelf && (deckDrafts.length > 0 || sanjitsuDrafts.length > 0) && (
          <div className="panel mt-md">
            <h2>保存中の下書き（{deckDrafts.length + sanjitsuDrafts.length}件）</h2>
            <ul className="compact-list">
              {deckDrafts.map((d) => (
                <li key={d.id} className="inline-actions">
                  <AppLink to={`/build/new?draft=${encodeURIComponent(d.id)}`}>
                    {formatDraftDisplayTitle(d, 'deck', catalog)}
                    <span className="muted small-text">（{formatDraftSavedAt(d.savedAt)}）</span>
                  </AppLink>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setDeckDrafts(deletePostDraft('deck', d.id))}
                  >
                    削除
                  </button>
                </li>
              ))}
              {sanjitsuDrafts.map((d) => (
                <li key={d.id} className="inline-actions">
                  <AppLink to={`/sanjitsu/new?draft=${encodeURIComponent(d.id)}`}>
                    三拾一捨：{formatDraftDisplayTitle(d, 'sanjitsu', catalog)}
                    <span className="muted small-text">（{formatDraftSavedAt(d.savedAt)}）</span>
                  </AppLink>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSanjitsuDrafts(deletePostDraft('sanjitsu', d.id))}
                  >
                    削除
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </Layout>
  )
}

interface ContactComment {
  id: string
  category: 'ご要望' | '不具合・誤植報告' | 'その他'
  authorName: string
  body: string
  createdAt: string
}

const LS_CONTACT_COMMENTS = 'yonitetsu_contact_comments_v1'

function loadContactComments(): ContactComment[] {
  try {
    const raw = localStorage.getItem(LS_CONTACT_COMMENTS)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as ContactComment[]) : []
  } catch {
    return []
  }
}

export function StaticPage({ page }: { page: 'about' | 'terms' | 'privacy' | 'credits' | 'contact' }) {
  const { user } = useApp()
  const [contactComments, setContactComments] = useState<ContactComment[]>(loadContactComments)
  const [contactCategory, setContactCategory] = useState<ContactComment['category']>('ご要望')
  const [contactName, setContactName] = useState('')
  const [contactBody, setContactBody] = useState('')
  const [contactSaved, setContactSaved] = useState(false)

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = contactBody.trim()
    if (!trimmed) return
    const nextItem: ContactComment = {
      id: `contact-${Date.now()}`,
      category: contactCategory,
      authorName: contactName.trim() || user?.name || '匿名',
      body: trimmed,
      createdAt: new Date().toISOString().slice(0, 10),
    }
    const nextList = [nextItem, ...contactComments]
    setContactComments(nextList)
    try {
      localStorage.setItem(LS_CONTACT_COMMENTS, JSON.stringify(nextList))
    } catch {
      // ignore storage errors
    }
    setContactBody('')
    setContactSaved(true)
    setTimeout(() => setContactSaved(false), 2500)
  }
  const titles = {
    about: 'このサイトについて',
    terms: '利用規約',
    privacy: 'プライバシーポリシー',
    credits: '権利表記・クレジット',
    contact: 'お問い合わせ・ご要望',
  }

  useEffect(() => {
    document.title = `${titles[page]}｜ふるよに徹底攻略`
  }, [page])

  return (
    <Layout breadcrumbs={[{ label: titles[page] }]}>
      <section className="panel">
        <h1>{titles[page]}</h1>
        {page === 'about' && (
          <div className="prose-body mt-md">
            <p>
              <strong>ふるよに徹底攻略</strong>は、ボードゲーム『桜降る代に決闘を』の非公式攻略・対策データベースです。強い切札に負けた初心者がカード名から即座に対策を調べられるよう、図鑑と自動生成対策表を中心軸としています。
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
          <div className="mt-md">
            <div className="prose-body">
              <p>
                誤植・裁定情報の訂正、機能へのご要望、不具合報告などはこちらからコメントをお寄せください。
              </p>
            </div>

            <form onSubmit={handleContactSubmit} className="comment-form mt-md">
              <div className="filter-grid">
                <label>
                  種別
                  <select
                    value={contactCategory}
                    onChange={(e) =>
                      setContactCategory(e.target.value as ContactComment['category'])
                    }
                  >
                    <option value="ご要望">ご要望</option>
                    <option value="不具合・誤植報告">不具合・誤植報告</option>
                    <option value="その他">その他</option>
                  </select>
                </label>
                <label>
                  お名前（任意）
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder={user ? `${user.name}（空欄時）` : '匿名'}
                  />
                </label>
              </div>
              <label className="block-label mt-sm">
                コメント内容
                <textarea
                  rows={4}
                  value={contactBody}
                  onChange={(e) => setContactBody(e.target.value)}
                  placeholder="ご要望・誤植や不具合の内容をご記入ください..."
                  required
                />
              </label>
              <div className="inline-actions mt-sm">
                <button type="submit" className="btn btn-primary btn-sm">
                  コメントを投稿
                </button>
                {contactSaved && <span className="muted">投稿しました。</span>}
              </div>
            </form>

            <div className="mt-md">
              <h3>投稿されたコメント（{contactComments.length}件）</h3>
              {contactComments.length === 0 ? (
                <p className="muted mt-xs">まだコメントはありません。</p>
              ) : (
                <ul className="comment-list mt-sm">
                  {contactComments.map((c) => (
                    <li key={c.id} className="comment-item">
                      <div className="comment-head">
                        <span className="mini-tag">{c.category}</span>{' '}
                        <strong>{c.authorName}</strong>
                        <span className="mono muted">{c.createdAt}</span>
                      </div>
                      <p className="mt-xs" style={{ whiteSpace: 'pre-wrap' }}>
                        {c.body}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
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

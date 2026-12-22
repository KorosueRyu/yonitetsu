import { useEffect, useMemo, useState } from 'react'
import { CardSearchResultTable } from '../components/CardSearchResultTable'
import { Layout } from '../components/Layout'
import { MegamiVariantSelect } from '../components/MegamiVariantSelect'
import { SnsShareButtons } from '../components/SnsShareButtons'
import { useApp } from '../context/AppContext'
import {
  formatLabel,
  formatMegamiDisplayName,
  isOriginCardUsableInAnother,
  isOriginVariant,
  isVariantAvailable,
} from '../engine/counterEngine'
import { navigate, useRouter } from '../router'
import type { ResolvedCard } from '../types/domain'

export function QuickRefPage() {
  const {
    catalog,
    format,
    seasonCode,
    resolvedCards,
    theme,
    toggleTheme,
    recentQuickPairs,
    recordQuickPair,
  } = useApp()
  const { params } = useRouter()

  const availableVariants = useMemo(
    () => catalog.variants.filter((v) => isVariantAvailable(catalog, v.slug, format, seasonCode)),
    [catalog, format, seasonCode]
  )
  const megamiMap = useMemo(() => new Map(catalog.megami.map((m) => [m.slug, m])), [catalog.megami])

  const [opp1, setOpp1] = useState(params.get('o1') ?? 'yurina')
  const [opp2, setOpp2] = useState(params.get('o2') ?? 'tokoyo')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    document.title = '対戦早見表｜ふるよに徹底攻略'
  }, [])

  useEffect(() => {
    if (opp1 && opp2 && opp1 !== opp2) {
      recordQuickPair(opp1, opp2)
    }
  }, [opp1, opp2, recordQuickPair])

  useEffect(() => {
    const p = new URLSearchParams()
    if (opp1) p.set('o1', opp1)
    if (opp2) p.set('o2', opp2)
    const nextUrl = `/quick/?${p.toString()}`
    if (window.location.pathname + window.location.search !== nextUrl) {
      navigate(nextUrl, { replace: true, scroll: false })
    }
  }, [opp1, opp2])

  const oppSlugs = useMemo(() => [opp1, opp2].filter(Boolean), [opp1, opp2])
  const opp1MegamiSlug = catalog.variants.find((v) => v.slug === opp1)?.megamiSlug
  const opp2MegamiSlug = catalog.variants.find((v) => v.slug === opp2)?.megamiSlug

  const resolvePoolForVariants = (targetSlugs: string[]): ResolvedCard[] => {
    const map = new Map<string, ResolvedCard>()
    for (const vs of targetSlugs) {
      const v = catalog.variants.find((x) => x.slug === vs)
      if (!v) continue
      for (const rc of resolvedCards) {
        if (rc.variant.slug === v.slug && !rc.isBanned && !map.has(rc.card.slug)) {
          map.set(rc.card.slug, rc)
        }
      }
      if (!isOriginVariant(v.variantType)) {
        const originV = catalog.variants.find(
          (ov) => ov.megamiSlug === v.megamiSlug && isOriginVariant(ov.variantType)
        )
        if (originV) {
          for (const rc of resolvedCards) {
            if (
              rc.variant.slug === originV.slug &&
              !rc.isBanned &&
              !map.has(rc.card.slug) &&
              isOriginCardUsableInAnother(catalog, rc.card, originV.slug, v.slug)
            ) {
              map.set(rc.card.slug, rc)
            }
          }
        }
      }
    }
    return [...map.values()]
  }

  const oppCards = useMemo(
    () => resolvePoolForVariants(oppSlugs),
    [catalog, resolvedCards, oppSlugs]
  )

  const oppReactions = useMemo(
    () =>
      oppCards.filter(
        (c) =>
          c.version.subtypes.includes('reaction') ||
          c.tags.some((t) => t.tagCode === 'reaction_timing')
      ),
    [oppCards]
  )

  const oppWatchCards = useMemo(
    () => oppCards.filter((c) => c.tags.some((t) => t.tagCode === 'watch_card')),
    [oppCards]
  )

  const copyShareUrl = () => {
    const url = new URL(window.location.href)
    url.searchParams.set('fmt', format)
    navigator.clipboard?.writeText(url.toString())
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const labelFor = (vSlug: string) => {
    const v = catalog.variants.find((x) => x.slug === vSlug)
    const m = v ? megamiMap.get(v.megamiSlug) : undefined
    if (!v || !m) return vSlug
    return formatMegamiDisplayName(m.name, v, false)
  }

  const shareUrl = `${window.location.origin}/quick/?o1=${encodeURIComponent(opp1)}&o2=${encodeURIComponent(opp2)}&fmt=${encodeURIComponent(format)}`
  const sharePairLabel = [opp1, opp2].filter(Boolean).map(labelFor).join(' × ')
  const shareText = sharePairLabel
    ? `対戦早見表：${sharePairLabel}（${formatLabel(format)}）｜ふるよに徹底攻略 #ふるよに`
    : `対戦早見表（${formatLabel(format)}）｜ふるよに徹底攻略 #ふるよに`

  const handleShareQuickRef = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: '対戦早見表｜ふるよに徹底攻略',
          text: shareText,
          url: shareUrl,
        })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }
    copyShareUrl()
  }

  return (
    <Layout breadcrumbs={[{ label: '対戦早見表' }]}>
      <section className="panel quick-panel">
        <div className="panel-header">
          <div>
            <h1>対戦早見表（{formatLabel(format)}）</h1>
          </div>
          <div className="inline-actions">
            <button type="button" className="btn btn-sm" onClick={toggleTheme}>
              {theme === 'dark' ? '☀ ライト' : '🌙 ダーク'}
            </button>
            <SnsShareButtons
              url={shareUrl}
              text={shareText}
              onShare={handleShareQuickRef}
            />
            <button type="button" className="btn btn-sm btn-primary" onClick={copyShareUrl}>
              {copied ? 'URLをコピーしました' : '共有URLをコピー'}
            </button>
          </div>
        </div>

        <div className="filter-grid megami-select-grid">
          <MegamiVariantSelect
            label="対面メガミ 1柱目"
            value={opp1}
            onChange={setOpp1}
            megamiList={catalog.megami}
            availableVariants={availableVariants}
            excludedMegamiSlugs={[opp2MegamiSlug]}
          />
          <MegamiVariantSelect
            label="対面メガミ 2柱目"
            value={opp2}
            onChange={setOpp2}
            megamiList={catalog.megami}
            availableVariants={availableVariants}
            excludedMegamiSlugs={[opp1MegamiSlug]}
          />
        </div>

        {recentQuickPairs.length > 0 && (
          <div className="mt-sm">
            <select
              aria-label="最近見た組み合わせ"
              value=""
              onChange={(e) => {
                const val = e.target.value
                if (!val) return
                const [v1, v2] = val.split('|')
                if (v1) setOpp1(v1)
                if (v2) setOpp2(v2)
              }}
            >
              <option value="">最近見た組み合わせ</option>
              {recentQuickPairs.map((rp) => {
                const val = `${rp.v1}|${rp.v2}`
                return (
                  <option key={val} value={val}>
                    {labelFor(rp.v1)} × {labelFor(rp.v2)}
                  </option>
                )
              })}
            </select>
          </div>
        )}
      </section>

      {/* 相手の対応札一覧 */}
      <section className="panel quick-large">
        <h2>相手の対応札一覧（{oppReactions.length}枚）</h2>
        {oppReactions.length === 0 ? (
          <p className="muted">選択された組み合わせに対応札はありません。</p>
        ) : (
          <CardSearchResultTable items={oppReactions} />
        )}
      </section>

      {/* 相手の警戒カード一覧（手動 watch_card タグ付き） */}
      <section className="panel quick-large">
        <div className="panel-header">
          <h2>相手の警戒カード（{oppWatchCards.length}枚）</h2>
        </div>
        {oppWatchCards.length === 0 ? (
          <p className="muted">
            選択された組み合わせに警戒タグ（<code>watch_card</code>）が付与されたカードはありません。
          </p>
        ) : (
          <CardSearchResultTable items={oppWatchCards} />
        )}
      </section>

    </Layout>
  )
}

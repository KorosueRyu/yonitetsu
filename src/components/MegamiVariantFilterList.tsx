import { formatMegamiDisplayName, getVariantShortCode } from '../engine/counterEngine'
import type { Megami, MegamiVariant } from '../types/domain'

interface MegamiVariantFilterListProps {
  megamiList: Megami[]
  availableVariants: MegamiVariant[]
  selectedSlugs: string[]
  onToggle: (slug: string) => void
  className?: string
}

export function MegamiVariantFilterList({
  megamiList,
  availableVariants,
  selectedSlugs,
  onToggle,
  className = 'megami-filter-list',
}: MegamiVariantFilterListProps) {
  return (
    <div className={className}>
      {megamiList
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((mg) => {
          const variants = availableVariants.filter((v) => v.megamiSlug === mg.slug)
          if (variants.length === 0) return null
          return (
            <div key={mg.slug} className="megami-filter-group">
              <span className="megami-filter-label">{mg.name}：</span>
              <div className="megami-filter-toggles">
                {variants.map((v) => {
                  const selected = selectedSlugs.includes(v.slug)
                  const shortCode = getVariantShortCode(v)
                  const label =
                    variants.filter((x) => x.weapon === v.weapon).length > 1 && shortCode
                      ? `${shortCode}:${v.weapon || v.title || ''}`
                      : v.weapon || shortCode || v.title || v.slug
                  return (
                    <button
                      key={v.slug}
                      type="button"
                      className={`megami-toggle-btn ${selected ? 'active' : ''}`}
                      onClick={() => onToggle(v.slug)}
                      aria-pressed={selected}
                      title={formatMegamiDisplayName(mg.name, v)}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
    </div>
  )
}

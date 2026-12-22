import {
  formatMegamiDisplayName,
  getVariantShortCode,
  isOriginVariant,
} from '../engine/counterEngine'
import type { Megami, MegamiVariant } from '../types/domain'

interface MegamiVariantSelectProps {
  label: string
  value: string
  onChange: (variantSlug: string) => void
  megamiList: Megami[]
  availableVariants: MegamiVariant[]
  excludedMegamiSlugs?: (string | undefined)[]
  allowEmpty?: boolean
  emptyLabel?: string
}

export function MegamiVariantSelect({
  label,
  value,
  onChange,
  megamiList,
  availableVariants,
  excludedMegamiSlugs = [],
  allowEmpty = false,
  emptyLabel = 'なし',
}: MegamiVariantSelectProps) {
  const excludedSet = new Set(excludedMegamiSlugs.filter((s): s is string => Boolean(s)))
  const currentVariant = availableVariants.find((v) => v.slug === value)
  const currentMegamiSlug = currentVariant?.megamiSlug ?? ''

  const selectableMegami = megamiList
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .filter((mg) => {
      if (mg.slug !== currentMegamiSlug && excludedSet.has(mg.slug)) return false
      return availableVariants.some((v) => v.megamiSlug === mg.slug)
    })

  const currentVariants = currentMegamiSlug
    ? availableVariants.filter((v) => v.megamiSlug === currentMegamiSlug)
    : []

  const handleMegamiChange = (nextMegamiSlug: string) => {
    if (!nextMegamiSlug) {
      onChange('')
      return
    }
    const candidates = availableVariants.filter((v) => v.megamiSlug === nextMegamiSlug)
    const origin = candidates.find((v) => isOriginVariant(v.variantType)) ?? candidates[0]
    if (origin) {
      onChange(origin.slug)
    }
  }

  return (
    <div className="megami-variant-select">
      <span className="megami-select-label">{label}</span>
      <div className="megami-select-row">
        <select
          value={currentMegamiSlug}
          onChange={(e) => handleMegamiChange(e.target.value)}
          aria-label={label}
        >
          {allowEmpty && <option value="">{emptyLabel}</option>}
          {selectableMegami.map((mg) => (
            <option key={mg.slug} value={mg.slug}>
              {mg.name}
            </option>
          ))}
        </select>

        {currentVariants.length > 0 && (
          <div
            className="megami-filter-toggles"
            role="group"
            aria-label={`${label} バージョン選択`}
          >
            {currentVariants.map((v) => {
              const active = v.slug === value
              const btnLabel = v.weapon || getVariantShortCode(v) || v.title || v.slug
              const mg = megamiList.find((m) => m.slug === v.megamiSlug)
              return (
                <button
                  key={v.slug}
                  type="button"
                  className={`megami-toggle-btn ${active ? 'active' : ''}`}
                  onClick={() => onChange(v.slug)}
                  aria-pressed={active}
                  title={mg ? formatMegamiDisplayName(mg.name, v) : btnLabel}
                >
                  {btnLabel}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

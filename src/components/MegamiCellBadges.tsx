import {
  formatMegamiDisplayName,
  getVariantShortCode,
  isOriginCardUsableInAnother,
  isOriginVariant,
  isVariantAvailable,
} from '../engine/counterEngine'
import { AppLink } from '../router'
import type { Card, CatalogData, FormatCode, Megami, MegamiVariant } from '../types/domain'

interface MegamiCellBadgesProps {
  catalog: CatalogData
  card: Card
  variant: MegamiVariant
  megami: Megami
  format: FormatCode
  seasonCode: string
}

export function MegamiCellBadges({
  catalog,
  card,
  variant,
  megami,
  format,
  seasonCode,
}: MegamiCellBadgesProps) {
  const appearanceVariantSlugs = (card.appearances ?? [])
    .map((a) => a.variantSlug)
    .filter((vs) => vs !== variant.slug && isVariantAvailable(catalog, vs, format, seasonCode))

  const inheritedAnotherSlugs = isOriginVariant(variant.variantType)
    ? catalog.variants
        .filter(
          (av) =>
            av.megamiSlug === variant.megamiSlug &&
            !isOriginVariant(av.variantType) &&
            av.slug !== variant.slug &&
            isVariantAvailable(catalog, av.slug, format, seasonCode) &&
            isOriginCardUsableInAnother(catalog, card, variant.slug, av.slug)
        )
        .map((av) => av.slug)
    : []

  const otherVariants = [...new Set([...appearanceVariantSlugs, ...inheritedAnotherSlugs])]
    .map((vs) => catalog.variants.find((v) => v.slug === vs))
    .filter((v): v is MegamiVariant => Boolean(v))

  const baseShortCode = getVariantShortCode(variant)
  const baseMegamiName = baseShortCode ? `${megami.name}${baseShortCode}` : megami.name
  const mainWeaponLabel = variant.weapon || baseShortCode || variant.title || ''

  return (
    <div className="megami-cell-stack">
      <AppLink
        to={`/megami/${variant.slug}`}
        className="megami-cell-link simple-mobile-hide"
        title={formatMegamiDisplayName(megami.name, variant)}
      >
        <span className="nowrap">{baseMegamiName}</span>
      </AppLink>
      {(mainWeaponLabel || otherVariants.length > 0) && (
        <div className="megami-also-variants">
          {mainWeaponLabel && (
            <AppLink
              to={`/megami/${variant.slug}`}
              className="variant-chip-link"
              title={formatMegamiDisplayName(megami.name, variant)}
            >
              {mainWeaponLabel}
            </AppLink>
          )}
          {otherVariants.map((av) => {
            const am = catalog.megami.find((m) => m.slug === av.megamiSlug)
            const fullName = am ? formatMegamiDisplayName(am.name, av) : av.slug
            const shortLabel =
              av.megamiSlug === megami.slug
                ? av.weapon || getVariantShortCode(av) || av.title || av.slug
                : am
                  ? formatMegamiDisplayName(am.name, av, false)
                  : av.slug
            return (
              <AppLink
                key={av.slug}
                to={`/megami/${av.slug}`}
                className="variant-chip-link"
                title={fullName}
              >
                {shortLabel}
              </AppLink>
            )
          })}
        </div>
      )}
    </div>
  )
}

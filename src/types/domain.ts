export type FormatCode = 'kigen' | 'kanzen' | 'koten'
export type PoolSeries = 're' | 'shinmaku'
export type VariantType =
  | 'origin'
  | 'origin1'
  | 'origin2'
  | 'origin3'
  | 'another1'
  | 'another2'
  | 'another3'
export type CardKind = 'normal' | 'trump' | 'other' | 'object'
export type CardType = 'attack' | 'action' | 'grant' | 'variable' | 'other'
export type TagCategory = 'condition' | 'effect' | 'after_attack' | 'property' | 'unique' | 'style'
export type TimingKind = 'before_attack' | 'on_attack' | 'state'
export type PostType = 'deck' | 'sanjitsu'

export interface Season {
  code: string
  name: string
  startsOn: string
  isCurrent: boolean
  isUnreleased?: boolean
  updateUrl?: string | null
}

export interface Megami {
  slug: string
  name: string
  sortOrder: number
  keywordAbility?: string | null
}

export interface MegamiVariant {
  megamiSlug: string
  slug: string
  variantType: VariantType
  title: string | null
  weapon: string | null
  roleLabel: string | null
  difficulty: string | null
  setName: string | null
  poolSeries: PoolSeries
  releasedSeasonCode: string | null
  loreIntro: string | null
  tarotImagePath: string | null
  sdImagePath: string | null
  status?: 'active' | 'lore_only'
}

export interface CardAppearance {
  variantSlug: string
  slot: string
}

export interface Card {
  slug: string
  variantSlug: string
  slot: string
  appearances?: CardAppearance[]
  name: string
  reading: string | null
  kind: CardKind
  isExtra?: boolean
  obtainFrom?: string | null
  counterText?: string | null
}

export interface CardVersionMode {
  mode: string
  modeLabel: string
  sortOrder: number
  cardType: CardType | null
  subtypes: string[] | null
  ranges: number[]
  rangeMin: number | null
  rangeMax: number | null
  auraDamage: number | null
  lifeDamage: number | null
  chargeCost: number | null
  effectText: string
}

export interface CardVersion {
  id: string
  cardSlug: string
  variantSlug?: string
  variantSlugs?: string[]
  slot?: string
  seasonCode: string
  poolSeries: PoolSeries
  name?: string
  reading?: string | null
  kind?: CardKind
  isExtra?: boolean
  obtainFrom?: string | null
  cardType: CardType
  subtypes: string[]
  ranges: number[]
  rangeMin: number | null
  rangeMax: number | null
  auraDamage: number | null
  lifeDamage: number | null
  flareCost: number | null
  rechargeCondition: string | null
  chargeCost: number | null
  effectText: string
  sourceRef: string | null
  imagePath: string | null
  modes?: CardVersionMode[]
}

export interface CardBan {
  cardSlug: string
  seasonCode: string
  format: FormatCode
  banCondition?: string | null
  reason: string | null
  sourceUrl?: string | null
}

export interface TagDef {
  category: TagCategory
  code: string
  parentCode?: string | null
  name: string
  description: string | null
  variantSlugs?: string[]
}

export interface CardVersionTag {
  cardVersionId: string
  tagCode: string
  mode?: string | null
  params: Record<string, unknown>
  timing: TimingKind | null
}

export interface CounterOverride {
  attackVersionId: string
  reactionVersionId: string | null
  outcome: 'negate' | 'evade' | 'reduce' | 'ineffective' | 'note'
  note: string
}

export interface MegamiEditorial {
  variantSlug: string
  seasonCode: string
  summary: string | null
  counterText: string | null
  usageText: string | null
  winCondition: string | null
  avoidActions: string[]
  deckCheck: string[]
  cardNotes: Record<string, string>
  status: 'draft' | 'published'
}

export interface CardEditorial {
  cardSlug: string
  seasonCode: string
  summary: string | null
  counterText: string | null
  usageText: string | null
  status: 'draft' | 'published'
}

export interface Ruling {
  id: number
  cardSlug: string | null
  question: string
  answer: string
  sourceUrl: string | null
}

export interface MegamiTerm {
  id: number
  variantSlug: string
  sortOrder: number
  term: string
  description: string
  imagePath: string | null
}

export interface GuideItem {
  id: number
  sortOrder: number
  category: string
  term: string
  description: string
}

export interface CardUpdate {
  id: number
  cardSlug: string
  seasonCode: string
  note: string
}

export interface CatalogData {
  generatedAt: string
  seasons: Season[]
  megami: Megami[]
  variants: MegamiVariant[]
  cards: Card[]
  cardVersions: CardVersion[]
  cardBans: CardBan[]
  tags: TagDef[]
  cardVersionTags: CardVersionTag[]
  counterOverrides: CounterOverride[]
  megamiEditorials: MegamiEditorial[]
  cardEditorials: CardEditorial[]
  rulings: Ruling[]
  guideItems?: GuideItem[]
  megamiTerms?: MegamiTerm[]
  cardUpdates: CardUpdate[]
}

export interface ResolvedCard {
  card: Card
  variant: MegamiVariant
  megami: Megami
  version: CardVersion
  tags: CardVersionTag[]
  isBanned: boolean
  banReason: string | null
}

export interface CounterTableRow {
  reaction: ResolvedCard
  counterLevel?: 1 | 2 | 4 | 5 | 6
  outcomeType: 'negate' | 'evade' | 'reduce' | 'recover' | 'override'
  conditionsText: string
  resultText: string
  isOverride: boolean
  overrideNote?: string
}

export interface ReactionNegationRow {
  card: ResolvedCard
  timing: TimingKind
  timingLabel: string
  reason: string
  matchedCondition: string
}

export interface RangeMapCell {
  range: number
  inBaseRange: boolean
  inExpandedRange: boolean
  evadableByAway1: boolean
  evadableByToward1: boolean
  status: 'out' | 'evadable' | 'locked' | 'expanded_only'
  symbol: string
  label: string
}

export interface BoardState {
  currentRange: number
  opponentAura: number
  opponentLife: number
  opponentFlare: number
  opponentConcentration: number
  opponentHandCount: number
  dust: number
}

export interface BoardPlayability {
  playable: boolean
  reasons: string[]
}

export type RangeMatchMode = 'contains' | 'overlaps' | 'exact'

export interface CardSearchFilter {
  query?: string
  variantSlug?: string
  variantSlugs?: string[]
  kind?: CardKind | ''
  kinds?: string[]
  cardType?: CardType | ''
  cardTypes?: CardType[]
  subtype?: string
  subtypes?: string[]
  rangeMode?: RangeMatchMode
  ranges?: number[]
  rangeMin?: number | null
  rangeMax?: number | null
  minAuraDamage?: number | null
  maxAuraDamage?: number | null
  minLifeDamage?: number | null
  maxLifeDamage?: number | null
  minFlareCost?: number | null
  maxFlareCost?: number | null
  minChargeCost?: number | null
  maxChargeCost?: number | null
  tagCodes?: string[]
  availableTags?: TagDef[]
  mode?: string
  modes?: string[]
  includeObjects?: boolean
  sortBy?: 'name' | 'rangeMin' | 'auraDamage' | 'lifeDamage' | 'flareCost'
}

export interface UserProfile {
  id: string
  name: string
  provider: 'email' | 'google' | 'x' | 'discord' | 'demo'
  email?: string | null
  avatarUrl?: string | null
}

export interface AuthProvidersStatus {
  email: boolean
  google: boolean
  x: boolean
  discord: boolean
}

export interface DeckSelection {
  normals: string[]
  trumps: string[]
}

export interface MatchupVariation {
  id: string
  label: string
  deck: DeckSelection
}

export interface SanjitsuPairLink {
  pairKey: string
  variantA: string
  variantB: string
  postId: string | null
  postIds?: string[]
}

export interface SanjitsuSelectionData {
  strengths: string
  weaknesses: string
  mustBanVariants: string[]
  banCriteria: string
  easyToBanVariants: string[]
  pairLinks: SanjitsuPairLink[]
}

export interface ReferenceLink {
  title: string
  url: string
}

export interface BuildPost {
  id: string
  userId: string
  authorName: string
  postType: PostType
  format: FormatCode
  seasonCode: string
  title: string
  body: string
  selfVariants: string[]
  opponentVariants: string[]
  deck: DeckSelection | null
  variations: MatchupVariation[]
  sanjitsu?: SanjitsuSelectionData | null
  styleTags?: string[]
  references?: ReferenceLink[]
  createdAt: string
  ratingCount: number
  forkedFromId?: string
}

export interface PostComment {
  id: string
  postId: string
  userId: string
  authorName: string
  body: string
  createdAt: string
}

export type ArticleCategory = 'strategy' | 'matchup' | 'beginner' | 'report' | 'other'

export interface StrategyArticle {
  id: string
  userId: string
  authorName: string
  category: ArticleCategory
  format: FormatCode
  seasonCode: string
  title: string
  bodyHtml: string
  relatedVariants: string[]
  references?: ReferenceLink[]
  createdAt: string
  updatedAt?: string
  ratingCount: number
}

export interface ArticleComment {
  id: string
  articleId: string
  userId: string
  authorName: string
  body: string
  createdAt: string
}

export interface BbsTopic {
  id: string
  category: 'qa' | 'match' | 'discussion'
  title: string
  authorName: string
  body: string
  createdAt: string
  replies: { id: string; authorName: string; body: string; createdAt: string }[]
}

export interface NewsItem {
  id: string
  date: string
  category: 'update' | 'ban' | 'site'
  title: string
  summary: string
  link?: string
}

export interface PopularItemRef {
  itemType: 'card' | 'megami'
  slug: string
  viewCount?: number
}

export interface PopularDisplayItem extends PopularItemRef {
  to: string
  shortLabel: string
  sidebarLabel: string
}

import type { Product, FinderPreferenceKey } from '../types'

export type Family = FinderPreferenceKey
export type Strength = 'light' | 'moderate' | 'strong' | 'any'
export type Style = 'masculine' | 'feminine' | 'unisex' | 'any'
export type ProductKind = 'Perfumes' | 'Attars' | 'Testers'
export interface FinderAnswers { likes: Family[]; dislikes: Family[]; strength: Strength; style: Style }
export const emptyAnswers = (): FinderAnswers => ({ likes: [], dislikes: [], strength: 'any', style: 'any' })
export const familyLabels: Record<Family, string> = { fresh: 'Fresh', sweet: 'Sweet', woody: 'Woody', oud: 'Oud', spicy: 'Spicy', floral: 'Floral' }
export const strengthLabels: Record<Strength, string> = { light: 'Light and subtle', moderate: 'Moderate and balanced', strong: 'Strong and bold', any: 'No preference' }
export const styleLabels: Record<Style, string> = { masculine: 'Masculine', feminine: 'Feminine', unisex: 'Unisex', any: 'No preference' }

export function normalizeScent(value: unknown): string {
  return (typeof value === 'string' ? value : '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
}
// Owner-confirmed equivalence only. Never generically remove designer names,
// concentration/version suffixes, or otherwise collapse distinct fragrances.
const verifiedInspirationNames = new Map([
  ['office for men by fragrance one', 'Office for Men'],
  ['office for men', 'Office for Men'],
])
// Equivalent note spellings only. No product names, designer catalogues or product mappings.
const noteAliases: Record<string, string> = {
  'agar wood': 'oud', agarwood: 'oud', oudh: 'oud', 'oud wood': 'oud',
  'cedar wood': 'cedar', cedarwood: 'cedar', 'sandal wood': 'sandalwood',
  'white musk': 'musk', 'musky notes': 'musk', 'woody notes': 'woods', 'wood notes': 'woods',
  'spicy notes': 'spices', 'floral notes': 'florals', 'citrus notes': 'citrus',
  'pink peppercorn': 'pink pepper', 'black peppercorn': 'black pepper',
  'tonka beans': 'tonka bean', 'vanilla bean': 'vanilla', 'vanilla beans': 'vanilla',
  'orange blossom': 'orange flower', 'lily of valley': 'lily of the valley',
  'lemon zest': 'lemon', 'mandarin orange': 'mandarin', blackcurrant: 'black currant',
  'aromatic spices': 'spices',
}
const noteKey = (value: string) => { const key = normalizeScent(value); return noteAliases[key] ?? key }
// Conservative scent associations from recorded notes. Oriental/amber/leather do
// not imply oud, and citrus/fruity do not automatically imply sweetness.
export const scentClassification: Readonly<Record<Family, readonly string[]>> = {
  fresh: ['bergamot', 'lemon', 'lime', 'orange', 'blood orange', 'mandarin', 'blood mandarin', 'grapefruit', 'citrus', 'mint', 'peppermint', 'spearmint', 'green notes', 'green apple', 'aquatic notes', 'marine notes', 'sea notes', 'ozonic notes', 'lavender', 'basil', 'rosemary', 'sage', 'neroli'],
  sweet: ['vanilla', 'tonka bean', 'caramel', 'honey', 'praline', 'chocolate', 'cacao', 'cocoa', 'sugar', 'cotton candy', 'candy', 'marshmallow', 'toffee'],
  woody: ['woods', 'cedar', 'sandalwood', 'vetiver', 'patchouli', 'guaiac wood', 'cashmere wood', 'oakmoss', 'cypress', 'birch', 'palisander', 'rosewood'],
  oud: ['oud'],
  spicy: ['spices', 'cinnamon', 'cardamom', 'clove', 'cloves', 'nutmeg', 'ginger', 'black pepper', 'pink pepper', 'pepper', 'saffron', 'cumin', 'anise'],
  floral: ['florals', 'rose', 'bulgarian rose', 'turkish rose', 'jasmine', 'jasmine sambac', 'peony', 'iris', 'violet', 'lily', 'lily of the valley', 'tuberose', 'orange flower', 'freesia', 'magnolia', 'ylang ylang', 'orchid', 'gardenia', 'lotus', 'osmanthus'],
}
const families = Object.keys(familyLabels) as Family[]
const genericNotes = new Set(['musk', 'amber', 'woods', 'spices', 'florals', 'citrus', 'fruity notes', 'aromatic notes', 'sweet notes', 'fresh notes', 'notes'])
const familyWords: Record<Family, RegExp> = {
  fresh: /\b(fresh|citrus|aquatic|marine|green)\b/, sweet: /\b(sweet|gourmand)\b/,
  woody: /\b(woody|woods)\b/, oud: /\b(oud|oudh|agarwood)\b/,
  spicy: /\b(spicy|spice)\b/, floral: /\b(floral|florals)\b/,
}
export interface FragranceProfile {
  product: Product; kind: ProductKind; inspiration: string; inspirationKey: string
  layers: [Set<string>, Set<string>, Set<string>]; notes: Set<string>
  families: Set<Family>; familyEvidence: Partial<Record<Family, string[]>>
  strength: Exclude<Strength, 'any'> | null; style: Exclude<Style, 'any'> | null
}
export interface FavouriteChoice { key: string; label: string; article: FragranceProfile; profiles: FragranceProfile[]; search: string }
export interface FragranceMatch { profile: FragranceProfile; tier: 'inspiration' | 'similar' | 'preferences' | 'browse' | 'alternative'; reasons: string[]; score: number }
export interface DiscoveryResults { matches: FragranceMatch[]; alternatives: FragranceMatch[] }
const stableText = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' }) || a.localeCompare(b, 'en')
const ordered = (items: FragranceMatch[]) => items.sort((a, b) => b.score - a.score || stableText(a.profile.product.name, b.profile.product.name) || stableText(a.profile.product.id, b.profile.product.id))
const overlap = <T,>(a: Set<T>, b: Set<T>): T[] => [...a].filter(value => b.has(value))
const jaccard = (a: Set<string>, b: Set<string>) => { const n = overlap(a, b).length; return a.size + b.size - n ? n / (a.size + b.size - n) : 0 }

function kindOf(p: Product): ProductKind | null {
  if (p.commerceKind === 'tester') return 'Testers'
  if (p.commerceKind !== 'standard') return null
  if (p.isAttar || /^attars?$/i.test(typeof p.category === 'string' ? p.category.trim() : '')) return 'Attars'
  return /^(perfumes?|eau de parfum|extrait de parfum)$/i.test(typeof p.category === 'string' ? p.category.trim() : '') ? 'Perfumes' : null
}
function savedStyle(p: Product): FragranceProfile['style'] {
  if (p.genderVerified !== true) return null
  const value = normalizeScent(p.gender)
  if (['men', 'male', 'masculine'].includes(value)) return 'masculine'
  if (['women', 'female', 'feminine'].includes(value)) return 'feminine'
  return value === 'unisex' ? 'unisex' : null
}
function savedStrength(p: Product): FragranceProfile['strength'] {
  // Only explicit saved projection labels; never longevity, concentration,
  // product kind, marketing description or an invented tester-source relationship.
  const value = normalizeScent(p.sillage)
  if (['light', 'soft', 'subtle', 'light and subtle', 'intimate'].includes(value)) return 'light'
  if (['moderate', 'balanced', 'moderate and balanced'].includes(value)) return 'moderate'
  return ['strong', 'bold', 'strong and bold', 'heavy', 'enormous'].includes(value) ? 'strong' : null
}
export function buildFragranceCatalogue(products: Product[]): FragranceProfile[] {
  const seen = new Set<string>()
  return (Array.isArray(products) ? products : []).flatMap(product => {
    if (!product || typeof product !== 'object') return []
    const kind = kindOf(product)
    if (!kind || product.status !== 'Published' || product.active !== true || typeof product.id !== 'string' || typeof product.slug !== 'string' || typeof product.name !== 'string' || !product.slug.trim() || !product.name.trim() || seen.has(product.id)) return []
    seen.add(product.id)
    const layers = [product.notes?.top, product.notes?.middle, product.notes?.base].map(notes => new Set((Array.isArray(notes) ? notes : []).map(noteKey).filter(Boolean))) as FragranceProfile['layers']
    const notes = new Set(layers.flatMap(layer => [...layer]))
    const familyEvidence: FragranceProfile['familyEvidence'] = {}
    const rawFamily = normalizeScent(product.fragranceProfile ?? '') // Not the mapper's fallback family.
    for (const family of families) {
      const evidence = [...notes].filter(note => scentClassification[family].includes(note))
      if (familyWords[family].test(rawFamily)) evidence.unshift(`Saved profile: ${product.fragranceProfile}`)
      if (evidence.length) familyEvidence[family] = evidence
    }
    const recordedInspiration = typeof product.inspiredBy === 'string' ? product.inspiredBy.trim() : ''
    const inspiration = verifiedInspirationNames.get(normalizeScent(recordedInspiration)) ?? recordedInspiration
    const inspirationKey = normalizeScent(inspiration.replace(/^(?:inspired by|impression of)\s*:?\s*/i, '')).split(' ').filter(Boolean).sort().join(' ')
    return [{ product, kind, inspiration, inspirationKey, layers, notes,
      families: new Set(families.filter(f => familyEvidence[f]?.length)), familyEvidence,
      strength: savedStrength(product), style: savedStyle(product) }]
  })
}
export function favouriteChoices(profiles: FragranceProfile[]): FavouriteChoice[] {
  const groups = new Map<string, FragranceProfile[]>()
  for (const profile of profiles) {
    const key = profile.inspirationKey ? `inspiration:${profile.inspirationKey}` : `product:${profile.product.id}`
    groups.set(key, [...(groups.get(key) ?? []), profile])
  }
  return [...groups].map(([key, items]) => {
    const priority: Record<ProductKind, number> = { Perfumes: 0, Attars: 1, Testers: 2 }
    const sorted = [...items].sort((a, b) => priority[a.kind] - priority[b.kind] || stableText(a.product.name, b.product.name) || stableText(a.product.id, b.product.id))
    const names = [...new Set(sorted.map(p => p.product.name))]
    const label = sorted[0].inspiration || sorted[0].product.name
    return { key, label, article: sorted[0], profiles: sorted, search: normalizeScent([label, ...names].join(' ')) }
  }).sort((a, b) => stableText(a.label, b.label) || stableText(a.key, b.key))
}
export function similarFragrances(profiles: FragranceProfile[], selected: FavouriteChoice[]): FragranceMatch[] {
  if (!Array.isArray(selected) || selected.some(choice => !choice || typeof choice.key !== 'string' || !Array.isArray(choice.profiles))) throw new RangeError('Invalid favourite selection.')
  selected = [...new Map(selected.map(choice => [choice.key, choice])).values()]
  if (selected.length > 2) throw new RangeError('Choose at most two favourite fragrances.')
  if (!selected.length) return []
  const matches: FragranceMatch[] = []
  for (const profile of profiles) {
    const comparisons: FragranceMatch[] = []
    for (const favourite of selected) for (const seed of favourite.profiles) {
      if (profile.inspirationKey && profile.inspirationKey === seed.inspirationKey) {
        comparisons.push({ profile, tier: 'inspiration', score: 1000, reasons: [`Same recorded inspiration: ${favourite.label}.`] })
        continue
      }
      const a = new Set([...profile.notes].filter(n => !genericNotes.has(n)))
      const b = new Set([...seed.notes].filter(n => !genericNotes.has(n)))
      const common = overlap(a, b).sort(stableText)
      const sharedFamilies = overlap(profile.families, seed.families)
      // Compare coverage of the shorter recorded profile, rather than penalizing
      // a detailed fragrance for every additional note in the union. A note can
      // legitimately occur in different stages of two fragrance compositions.
      const coverage = Math.min(a.size, b.size) ? common.length / Math.min(a.size, b.size) : 0
      const supportedLayers = (layers: FragranceProfile['layers']) => layers.filter(layer => common.some(note => layer.has(note))).length
      if (common.length < 2 || !sharedFamilies.length || supportedLayers(profile.layers) < 2 || supportedLayers(seed.layers) < 2) continue
      if (!(coverage >= .35 || (common.length >= 3 && sharedFamilies.length >= 2 && coverage >= .25))) continue
      // Secondary shared notes must not erase a different recorded overall profile.
      // Unclassified saved families (e.g. Oriental) remain distinct, not invented Oud.
      const primary = (p: FragranceProfile) => {
        const raw = normalizeScent(p.product.fragranceProfile)
        return new Set([...families.filter(f => familyWords[f].test(raw)), ...raw.split(' ').filter(word => ['oriental', 'aromatic', 'fruity', 'leathery'].includes(word))])
      }
      const primaryA = primary(profile), primaryB = primary(seed)
      const supportedBridge = [...primaryA, ...primaryB].every(f => sharedFamilies.some(shared => shared === f))
      if (primaryA.size && primaryB.size && !overlap(primaryA, primaryB).length && !supportedBridge && common.length / Math.max(a.size, b.size) < .5) continue
      const layers = [0, 1, 2].map(i => jaccard(new Set([...profile.layers[i]].filter(n => !genericNotes.has(n))), new Set([...seed.layers[i]].filter(n => !genericNotes.has(n)))))
      const score = coverage * 40 + (layers[0] * 2 + layers[1] * 3 + layers[2] * 2) * 5 + sharedFamilies.length * 2
      comparisons.push({ profile, tier: 'similar', score, reasons: [`Broader similarity to ${favourite.label}: shared ${common.slice(0, 4).join(', ')} notes.`, ...(sharedFamilies.length ? [`Related ${sharedFamilies.map(f => familyLabels[f]).join(' / ')} characteristics.`] : [])] })
    }
    const best = ordered(comparisons)[0]
    if (best) matches.push(best)
  }
  return ordered(matches) // Each catalogue identity remains separate, including testers/attars.
}
export function discoverFragrances(profiles: FragranceProfile[], answers: FinderAnswers): DiscoveryResults {
  if (!answers || !Array.isArray(answers.likes) || !Array.isArray(answers.dislikes) || !Object.hasOwn(strengthLabels, answers.strength) || !Object.hasOwn(styleLabels, answers.style)) throw new RangeError('Invalid fragrance preferences.')
  if ([...answers.likes, ...answers.dislikes].some(f => !families.includes(f))) throw new RangeError('Invalid fragrance family.')
  answers = { ...answers, likes: [...new Set(answers.likes)], dislikes: [...new Set(answers.dislikes)] }
  if (answers.likes.length > 3 || answers.dislikes.length > 3 || answers.likes.some(f => answers.dislikes.includes(f))) throw new RangeError('Choose up to three non-conflicting families in each question.')
  const matches: FragranceMatch[] = [], alternatives: FragranceMatch[] = []
  const unrestricted = !answers.likes.length && !answers.dislikes.length && answers.strength === 'any' && answers.style === 'any'
  for (const profile of profiles) {
    // Incomplete profiles are not presented as confirming avoidance of a family.
    if (answers.dislikes.length && (!profile.families.size || answers.dislikes.some(f => profile.families.has(f)))) continue
    const liked = answers.likes.filter(f => profile.families.has(f))
    if (answers.likes.length && !liked.length) continue
    if (answers.style !== 'any' && profile.style !== answers.style) continue
    const reasons: string[] = liked.map(f => {
      const evidence = profile.familyEvidence[f] ?? []
      const saved = evidence.find(e => e.startsWith('Saved profile:'))
      return saved ? `${familyLabels[f]} appears in the saved fragrance profile.` : `${familyLabels[f]} association from recorded ${evidence.slice(0, 3).join(', ')} notes.`
    })
    if (answers.style !== 'any') reasons.push(`Saved fragrance style: ${styleLabels[answers.style]}.`)
    if (answers.dislikes.length) reasons.push('No selected disliked characteristics identified in the recorded profile and classified notes.')
    if (unrestricted) reasons.push('Published catalogue fragrance — no personal compatibility is claimed.')
    const score = liked.length * 100 + liked.reduce((sum, f) => sum + Math.min(profile.familyEvidence[f]?.length ?? 0, 6), 0)
    if (answers.strength !== 'any' && profile.strength !== answers.strength) {
      if (profile.strength === null) alternatives.push({ profile, score, tier: 'alternative', reasons: [...reasons, 'Strength is not recorded; this is an alternative, not a confirmed strength match.'] })
      continue
    }
    if (answers.strength !== 'any') reasons.push(`Recorded projection: ${profile.product.sillage}.`)
    matches.push({ profile, score, tier: unrestricted ? 'browse' : 'preferences', reasons })
  }
  return { matches: ordered(matches), alternatives: matches.length ? [] : ordered(alternatives) }
}

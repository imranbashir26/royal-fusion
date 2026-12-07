type RecordData = Record<string, unknown>

export const fragranceCopyFields = [
  { path: 'scentFamily', label: 'Fragrance family', max: 100, defaultSelected: true },
  { path: 'notes.top', label: 'Top notes', max: 30, defaultSelected: true },
  { path: 'notes.middle', label: 'Middle notes', max: 30, defaultSelected: true },
  { path: 'notes.base', label: 'Base notes', max: 30, defaultSelected: true },
  { path: 'occasion', label: 'Occasions', max: 30, defaultSelected: true },
  { path: 'gender', label: 'Gender', max: 0, defaultSelected: true },
  { path: 'inspiredBy', label: 'Inspired By / Impression Of', max: 180, defaultSelected: true },
  { path: 'shortDescription', label: 'Short description', max: 500, defaultSelected: false },
  { path: 'description', label: 'Full description', max: 20000, defaultSelected: false },
  { path: 'longevity', label: 'Longevity', max: 80, defaultSelected: false },
  { path: 'concentration', label: 'Concentration', max: 80, defaultSelected: false },
] as const

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const at = (record: RecordData, path: string): unknown => path.split('.').reduce<unknown>((value, key) =>
  value && typeof value === 'object' ? (value as RecordData)[key] : undefined, record)
const empty = (value: unknown) => value == null || (typeof value === 'string' && !value.trim()) || (Array.isArray(value) && !value.length)

export function eligibleFragrance(source: RecordData): boolean {
  return typeof source.id === 'string' && uuid.test(source.id) &&
    ['standard', 'tester'].includes(String(source.commerceKind)) &&
    typeof source.name === 'string' && Boolean(source.name.trim()) &&
    typeof source.scentFamily === 'string' && Boolean(source.scentFamily.trim())
}

export function fragranceSourceLabel(source: RecordData): string {
  const kind = source.commerceKind === 'tester' ? 'Tester' : source.isAttar || /^\s*attars?\s*$/i.test(String(source.category ?? '')) ? 'Attar' : 'Perfume'
  return [source.name, kind, source.bottleSize, source.sku, source.status, String(source.id).slice(0, 8)].filter(Boolean).join(' · ')
}

export interface FragranceCopyPlan {
  values: Array<{ path: string; label: string; value: string | string[] }>
  overwrites: string[]
  warnings: string[]
  sourceProductId?: string
}

// Match the create contract: saved legacy values can stay on their original
// record, but cannot become invalid newly added values on a different product.
export function planFragranceCopy(source: RecordData, destination: RecordData, selected: readonly string[], linkTester = false): FragranceCopyPlan {
  if (!eligibleFragrance(source) || source.id === destination.id) throw new Error('Select an eligible fragrance source different from this product.')
  const plan: FragranceCopyPlan = { values: [], overwrites: [], warnings: [] }
  for (const field of fragranceCopyFields) {
    if (!selected.includes(field.path)) continue
    const value = at(source, field.path)
    if (empty(value)) continue // Empty source fields never erase destination values.
    const list = field.path.startsWith('notes.') || field.path === 'occasion'
    const valid = list
      ? Array.isArray(value) && value.length <= 30 && value.every(item => typeof item === 'string' &&
        Boolean(item.trim()) && item === item.trim() && !item.includes(',') && Array.from(item).length <= 30) &&
        new Set(value.map(item => String(item).toLowerCase())).size === value.length
      : typeof value === 'string' && (field.path === 'gender'
        ? ['Men', 'Women', 'Unisex'].includes(value) : value.trim().length <= field.max)
    if (!valid) {
      plan.warnings.push(`${field.label} was skipped: source values do not meet the new product limits. Existing values are unchanged.`)
      continue
    }
    const next = Array.isArray(value) ? [...value] as string[] : (value as string).trim()
    if (JSON.stringify(at(destination, field.path)) === JSON.stringify(next)) continue
    plan.values.push({ path: field.path, label: field.label, value: next })
    if (!empty(at(destination, field.path))) plan.overwrites.push(field.label)
  }
  if (linkTester && destination.commerceKind === 'tester') {
    if (source.commerceKind !== 'standard') plan.warnings.push('Tester sources cannot be linked to another tester. The existing source relationship is unchanged.')
    else if (!empty(destination.sourceProductId) && destination.sourceProductId !== source.id) {
      plan.warnings.push('This tester already has a source fragrance. Its existing relationship is unchanged.')
    } else if (empty(destination.sourceProductId)) plan.sourceProductId = String(source.id)
  }
  return plan
}

export function applyFragranceCopy(destination: RecordData, plan: FragranceCopyPlan): RecordData {
  const next = { ...destination }
  for (const { path, value } of plan.values) {
    if (!fragranceCopyFields.some(field => field.path === path)) continue
    if (path.startsWith('notes.')) next.notes = { ...(next.notes as RecordData ?? {}), [path.slice(6)]: [...value as string[]] }
    else next[path] = Array.isArray(value) ? [...value] : value
  }
  if (plan.sourceProductId && next.commerceKind === 'tester' && empty(next.sourceProductId) && next.id !== plan.sourceProductId) next.sourceProductId = plan.sourceProductId
  return next
}

const coreIdentifiers = new Set(['perfumes','attars','gift-sets','testers'])
const identifier = value => String(value ?? '').trim().toLowerCase().replace(/[\s_]+/g,'-')

export function isCoreCategory(category) {
  return coreIdentifiers.has(identifier(category.slug)) || coreIdentifiers.has(identifier(category.name))
}

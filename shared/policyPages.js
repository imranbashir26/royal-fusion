/** Fixed singletons; neither callers nor saved slugs can introduce public routes. */
export const policyPages = Object.freeze([
  { key: 'privacy-policy', id: 'policy.privacy-policy', path: '/privacy-policy', title: 'Privacy Policy' },
  { key: 'terms-and-conditions', id: 'policy.terms-and-conditions', path: '/terms-and-conditions', title: 'Terms and Conditions' },
  { key: 'shipping-policy', id: 'policy.shipping-policy', path: '/shipping-policy', title: 'Shipping & Delivery Policy' },
  { key: 'returns-refunds', id: 'policy.returns-refunds', path: '/returns-refunds', title: 'Returns, Refunds & Exchanges' },
].map(Object.freeze))

// Deliberate release holds. No environment variable, query, browser storage or
// Admin control can activate these. Changing either requires separate approval.
export const policyRelease = Object.freeze({ studioEditingEnabled: true, publicDeliveryEnabled: false })

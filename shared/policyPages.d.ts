export interface FixedPolicy { readonly key: string; readonly id: string; readonly path: '/privacy-policy' | '/terms-and-conditions' | '/shipping-policy' | '/returns-refunds'; readonly title: string }
export const policyPages: readonly FixedPolicy[]
export const policyRelease: Readonly<{ studioEditingEnabled: boolean; publicDeliveryEnabled: boolean }>

// Every backend test file appears exactly once. Native groups use fresh owned
// clusters; unit includes the existing embedded PGlite SQL regressions.
export const nativeGroups={
 guest_view020:['guest-order-view020-native.test.js'],
 whatsapp019:['whatsapp019-native.test.js'],
 release008_security:['release008-security-validation-native.test.js'],
 security_chain:['release008-platform-guard.test.js'],
 coupon_sale:['coupon-sale-native.test.js'],
 all:['orders-v2.test.js','checkout-v2-sql.test.js','checkout-v2-limits.test.js','tester-catalog-api.test.js'],
 default_acl:['post014-default-acl-hardening.test.js'],
 availability:['standard-availability-native.test.js'],
 checked_acceptance:['checked-v1-native.test.js','checked-v1-api-native.test.js'],
 checkout_retirement:['checkout-retirement-native.test.js'],
 scheduled_sale_native:['scheduled-sales-native.test.js'],
 scheduled_sale_api:['scheduled-sales-api-native.test.js'],
 compatibility:['checkout-sql.test.js','admin-phase3-checkout.test.js','admin-orders-v2.test.js','customer-account.test.js','fulfillment-v2-sql.test.js'],
 guest_claim016:['guest-claims016-native.test.js'],
 guest_claim016_line_endings:['guest-claims016-line-endings-native.test.js'],
 confirmation017:['confirmation017-native.test.js'],
 guest_claim_application:['guest-claim-application-native.test.js'],
 media_v2:['product-media-migration.test.js'],
}
// Preserve the existing manual acceptance selection while CI runs bounded groups.
export const legacyAcceptanceFiles=['post014-default-acl-hardening.test.js','standard-availability-native.test.js','checked-v1-native.test.js','checked-v1-api-native.test.js','checkout-retirement-native.test.js','scheduled-sales-native.test.js','scheduled-sales-api-native.test.js']
// These suites own their different, marker-checked bootstrap schemas. Never run
// them as unit files (their missing-input skip would conceal absent coverage).
export const dedicatedGroups={
 settings014:{files:['settings014-disposable.test.js'],runner:'test-settings014-disposable.mjs'},
 seo015:{files:['seo015-disposable.test.js'],runner:'test-seo015-disposable.mjs'},
}
export const unitFiles=[
 'whatsapp-admin.test.js',
 'fragrance-copy-read.test.js',
 'scheduled-sales-backend.test.js',
 'admin-categories-v1.test.js','admin-collections-v1.test.js','admin-fulfillment-sql.test.js','admin-media-v1.test.js',
 'admin-orders-v1.test.js','admin-phase3.test.js','admin-products-v1.test.js','admin-reports-v1.test.js','auth-backend-cookie-sessions.test.js',
 'auth-contract-foundation.test.js','blog-activation.test.js','blog-domain.test.js','blog-html.test.js','blog-sitemap.test.js',
 'catalog-normalization.test.js','catalog-variants.test.js','contact-v1.test.js','dependency-security.test.js',
 'customer-orders.test.js','customer-orders-readonly.test.js',
 'five-image-rule.test.js','fragrance-finder-v1.test.js','guest-checkout-regression.test.js','newsletter-v1.test.js',
 'orders-v1.test.js','pre013-acl-hardening.test.js','public-settings-contract.test.js','reviews-v1.test.js','sanity-blog-v1.test.js',
 'settings-v1.test.js','single-admin-transition.test.js','tester-catalog-sql.test.js','tester-minimum-schema.test.js','checkout-v2-protected.test.js','test-orchestration.test.js',
 'admin-blogs-v1.test.js','final-security-acceptance.test.js','guest-claim-application.test.js',
 'policies-v1.test.js','policy-publication-preparation.test.js','product-media-limits.test.js','product-media-v2.test.js',
 'promotions-v1.test.js','sanity-editorial-read.test.js','seo-adapter.test.js','site-discovery.test.js','testimonials-v1.test.js','video-security.test.js',
]
export function tapTotals(text){
 const counts=Object.fromEntries(['tests','pass','fail','skipped','cancelled'].map(name=>[name,Number(text.match(new RegExp('^# '+name+' (\\d+)$','m'))?.[1]??-1)]))
 if(counts.tests<=0||counts.pass!==counts.tests||counts.fail!==0||counts.skipped!==0||counts.cancelled!==0)throw Error('Incomplete or failed test execution: '+JSON.stringify(counts))
 return counts
}

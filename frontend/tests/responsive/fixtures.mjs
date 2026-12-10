// Synthetic DTOs reused from the existing focused browser contracts. No connected data.
import {productId,variantId,productRow,variantRow} from '../variantFixtures.mjs';
export {productId,variantId,productRow,variantRow};
export const reports = (()=>{
const labels = { weekly: 'Wk 47', monthly: 'Nov 16', yearly: '2026', custom: 'Range day' }
function reportFor(kind, offset = 0) {
  const value = ({ weekly: 3100, monthly: 8100, yearly: 12000, custom: 5000 })[kind] + offset * 100
  const paidValue = 1000
  const selected = {
    orders: 2, activeOrders: 2, recordedOrderValue: value, orderValue: value, paidOrderValue: paidValue, discounts: 200, merchandiseSubtotal: value, shipping: 200, averageOrderValue: value / 2,
    statusBreakdown: [{ status: 'Pending', orders: 1 }, { status: 'Delivered', orders: 1 }],
    cancelled: 0, returned: 0, registeredCustomers: 1, guestOrders: 1,
    trend: [{ label: labels[kind], from: '2026-11-16', to: '2026-11-17', orderValue: value, orders: 2 }],
    paymentMethods: [
      { method: 'Cash on Delivery', orders: 1, eligibleOrders: 1, orderValue: value - paidValue, paidOrders: 0, paidOrderValue: 0 },
      { method: 'Bank Transfer', orders: 1, eligibleOrders: 1, orderValue: paidValue, paidOrders: 1, paidOrderValue: paidValue },
    ],
    coupons: [{ code: 'ROYAL10', orders: 1, discount: 200 }],
  }
  return {
    period: { kind, offset, from: '2026-11-01', to: '2026-11-30', start: '2026-10-31T19:00:00.000Z', end: '2026-11-30T19:00:00.000Z', timeZone: 'Asia/Karachi' },
    totals: { totalOrders: 14, pendingOrders: 2 }, selected, summaryErrors: {}, inventoryError: null, topProductsError: null,
    summaries: { weekly: { orders: 1, orderValue: 3100, paidOrderValue: 0 }, monthly: { orders: 2, orderValue: 8100, paidOrderValue: 5000 }, yearly: { orders: 3, orderValue: 12000, paidOrderValue: 5000 } },
    recentOrders: [{ id: 'order-fixture', orderNumber: 'RF-FIXTURE', customer: 'Fixture Customer', total: value, status: 'Pending', paymentStatus: 'Unpaid', createdAt: '2026-11-16T07:00:00.000Z' }],
    inventory: { count: 1, lowStock: 1, outOfStock: 0, asOf: '2026-12-02T00:00:00Z', items: [{ id: 'variant-fixture', productId: 'product-fixture', product: 'Baraan', variant: '50 ml', sku: 'RF-BAR-50', stock: 3, type: 'Perfume', productStatus: 'Published', productActive: true, variantActive: true }] },
    topProducts: [{ key: 'product:product-fixture', name: 'Baraan', kind: 'normal_variant', units: 2, orderValue: value }],
    basis: 'Order value excludes cancelled, returned and refunded orders. Paid order value uses the order payment status; it is not reconciled cash receipts.',
  }
}

return reportFor('monthly');})();
export const order = (()=>{const id="90000000-0000-4000-8000-000000000001";
function detail(overrides = {}) {
  return {
    id, orderNumber: 'RF-ADMIN-FIXTURE', customerName: 'Relational Customer', email: 'fixture@example.invalid', phone: '00000000000',
    createdAt: '2026-10-02T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z', total: 6050, currency: 'PKR',
    paymentMethod: 'Cash on Delivery', paymentStatus: 'Unpaid', status: 'Pending', city: 'Karachi', province: 'Sindh',
    courier: '', trackingNumber: '', purchasedQuantity: 2, lineCount: 1, revision: '0', subtotal: 5800, discount: 0, shippingFee: 250,
    customer: { name: 'Relational Customer', email: 'fixture@example.invalid', phone: '00000000000', profileId: null, profileStatus: null },
    shipping: { address: 'Fictional Address', city: 'Karachi', province: 'Sindh', customerNotes: 'Customer shipping note' },
    items: [{ id: 'item', productId: '45852db8-8b83-425e-8d1f-4112958ed505', variantId, name: 'Baraan Snapshot', size: '50 ml', sku: 'RF-BAR-001', quantity: 2, unitPrice: 2900, lineTotal: 5800 }],
    paymentsVisible: true, canonicalPaymentId: 'payment', payments: [{ id: 'payment', provider: 'Cash on Delivery', amount: 6050, currency: 'PKR', status: 'Unpaid', reference: '', processedAt: null, createdAt: '2026-10-02T00:00:00Z' }],
    notes: [], history: [], inventory: [{ id: 'movement', variantId, quantityDelta: -2, balanceAfter: 10, reason: 'Order placed', text: '', actor: null, createdAt: '2026-10-02T00:00:00Z' }], audit: [], ...overrides,
  }
}
return detail();})();
export const packs = (()=>{
const sampleTesters = [
  {
    testerVariantId: '11111111-1111-4111-8111-111111111111',
    productId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Royal Oud 5 ml',
    sku: 'RF-OUD-5ML',
    volumeMl: 5,
    regularPrice: 500,
    salePrice: 450,
    effectivePrice: 450,
    saleActive: true,
    stockQuantity: 10,
    displayOrder: 1,
  },
  {
    testerVariantId: '22222222-2222-4222-8222-222222222222',
    productId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    name: 'Velvet Rose 5 ml',
    sku: 'RF-ROSE-5ML',
    volumeMl: 5,
    regularPrice: 400,
    salePrice: null,
    effectivePrice: 400,
    saleActive: false,
    stockQuantity: 5,
    displayOrder: 2,
  },
  {
    testerVariantId: '33333333-3333-4333-8333-333333333333',
    productId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    name: 'Amber Night 5 ml',
    sku: 'RF-AMBER-5ML',
    volumeMl: 5,
    regularPrice: 600,
    salePrice: null,
    effectivePrice: 600,
    saleActive: false,
    stockQuantity: 5,
    displayOrder: 3,
  },
]

// Mock fixed pack
const fixedPack = {
  id: '44444444-4444-4444-8444-444444444444',
  packId: '44444444-4444-4444-8444-444444444444',
  commerceKind: 'tester_pack',
  name: 'Signature Trio Discovery Set',
  slug: 'signature-trio-discovery-set',
  sku: 'RF-PACK-TRIO',
  image: '',
  gallery: [],
  description: 'Three authentic 5 ml testers of our signature perfumes.',
  shortDescription: 'Curated 3-fragrance discovery set.',
  scentFamily: 'Oriental Woody',
  categoryId: null,
  status: 'Published',
  active: true,
  catalogRevision: '2',
  definitionRevision: '1',
  mode: 'fixed',
  minimumUnits: null,
  maximumUnits: null,
  fixedRegularPrice: 1400,
  fixedSalePrice: 1250,
  regularPrice: 1400,
  salePrice: 1250,
  effectivePrice: 1250,
  saleActive: true,
  manualAvailable: true,
  available: true,
  availablePackCount: 8,
  components: [
    { ...sampleTesters[0], quantityPerPack: 1 },
    { ...sampleTesters[1], quantityPerPack: 1 },
    { ...sampleTesters[2], quantityPerPack: 1 },
  ],
  allowedVariants: [],
}

// Mock configurable pack
const configurablePack = {
  id: '55555555-5555-4555-8555-555555555555',
  packId: '55555555-5555-4555-8555-555555555555',
  commerceKind: 'tester_pack',
  name: 'Bespoke Discovery Set',
  slug: 'bespoke-discovery-set',
  sku: 'RF-PACK-BESPOKE',
  image: '',
  gallery: [],
  description: 'Choose any 3 to 5 fragrances to build your custom discovery set.',
  shortDescription: 'Build your own 3 to 5 tester pack.',
  scentFamily: 'Custom Discovery',
  categoryId: null,
  status: 'Published',
  active: true,
  catalogRevision: '3',
  definitionRevision: '2',
  mode: 'configurable',
  minimumUnits: 3,
  maximumUnits: 5,
  fixedRegularPrice: null,
  fixedSalePrice: null,
  regularPrice: null,
  salePrice: null,
  effectivePrice: null,
  saleActive: false,
  manualAvailable: true,
  available: true,
  availablePackCount: null,
  components: [],
  allowedVariants: sampleTesters,
}

return [fixedPack,configurablePack].map(p=>({...p,diagnostics:{structurallyComplete:true,hiddenOrInactiveCount:0}}));})();
export const articles = (()=>{
const articles = Array.from({ length: 12 }, (_, index) => ({
  id: `article-${index}`, title: `Fixture fragrance story ${index + 1}`, slug: `story-${index}`,
  author: 'Fixture Editorial', authorId: 'author-1', category: 'Education', categoryId: 'category-1',
  imageUrl: null, imageAlt: 'Fixture photography', status: ['published', 'draft', 'changes'][index % 3],
  publishedAt: index % 3 === 1 ? null : '2026-10-11T14:55:22.683Z', updatedAt: '2026-12-01T15:00:00Z',
  viewPath: index % 3 === 1 ? null : `/blogs/story-${index}`,
  editUrl: `http://127.0.0.1:3333/intent/edit/id=article-${index};type=blogPost`,
}))

return articles;})();
export const reviews = (()=>{
const rows = () => Array.from({ length: 12 }, (_, i) => ({
  id: `90000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, productId,
  name: `Fixture Reviewer ${i + 1}`, city: i % 2 ? 'Karachi' : '', product: 'Fixture perfume', productImage: '/fixture.webp', productStatus: 'Published', productActive: true,
  rating: i % 5 + 1, text: `Original customer review ${i + 1}. This exact feedback must never be rewritten.`, status: ['Pending', 'Approved', 'Rejected'][i % 3], featured: false,
  createdAt: `2026-11-${String(i + 1).padStart(2, '0')}T10:00:00Z`, updatedAt: '2026-12-01T00:00:00.123456Z',
}))
function counts(reviews) {
  const approved = reviews.filter(row => row.status === 'Approved')
  return { total: reviews.length, pending: reviews.filter(row => row.status === 'Pending').length, approved: approved.length, rejected: reviews.filter(row => row.status === 'Rejected').length, averageRating: approved.length ? approved.reduce((sum, row) => sum + row.rating, 0) / approved.length : null }
}
return {items:rows(),summary:counts(rows())};})();
export const finder = (()=>{
const keys = ['fresh', 'sweet', 'woody', 'oud', 'spicy', 'floral']
const names = ['Baraan', 'Heer', 'Ameeriat', 'Oud ul Abyaz', 'Royal Spice', 'Floral Fusion']
const product = (name, index, type = 'perfume') => ({
  id: `80000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, name, sku: `RF-FIX-${index + 1}`, size: type === 'tester' ? '5 ml' : type === 'attar' ? '12 ml' : '50 ml',
  scentFamily: name === 'Heer' ? 'Floral' : 'Woody', type, image: '/fixture.webp', status: 'Published', active: true, assignmentEligible: true,
  effectivePrice: type === 'tester' ? 300 : 2600, pricingAt: '2026-12-01T00:00:00Z', validUntil: null, availability: 'available',
})
const products = () => [...names.map((name, index) => product(name, index)), product('Extra Perfume', 6), product('Fixture Attar', 7, 'attar'), product('Fixture Tester', 8, 'tester')]
const catalogue=products();return keys.map((key,i)=>({id:'finder-'+key,key,label:key[0].toUpperCase()+key.slice(1),descriptors:'Fresh · Existing descriptors',copy:'Existing preference copy',iconKey:['sparkles','candy','tree-pine','droplets','flame','flower-2'][i],productId:catalogue[i].id,assignedProduct:catalogue[i],active:true,displayOrder:i,updatedAt:'2026-12-01T00:00:00.123456Z'}));})();

// Public presentation read without mutation on 10 December 2026.
export const approvedPackView={
  "name": "Build Your Own Discovery Pack",
  "slug": "build-your-own-discovery-pack",
  "sku": "RF-BYO-PACK-001",
  "description": "Create your own Royal Fusion Discovery Pack by selecting at least two 5 ml fragrance testers. Explore different fragrances or repeat your favourites. Your pack price is automatically calculated based on the selected testers.",
  "shortDescription": "Build a personal discovery set from our collection of 5 ml fragrance testers.",
  "scentFamily": "Discovery",
  "image": "https://res.cloudinary.com/cxdu7wok/image/upload/v1796060257/royal-fusion/products/drafts/5d32ddec-5d54-4c3b-8790-3bf48b8d1904/main-1796060253622-zbed8f.webp",
  "gallery": [
    "https://res.cloudinary.com/cxdu7wok/image/upload/v1796060267/royal-fusion/products/drafts/5a752f20-0065-4ef8-9a62-35c2f4605e51/gallery-1796060263123-x7ql31.webp"
  ]
}

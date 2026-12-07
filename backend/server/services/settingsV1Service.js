import {
  homepagePatchSchema, paymentsPatchSchema, settingsPatchSchema, shippingPatchSchema,
} from '../schemas/settingsV1.js'
import { acknowledgesOnlyPatch, contentContext, applyContentPatch, isRecord, isSettingsRevision, sameRevision,
  validateEffectiveContent } from '../../../shared/storeSettings.js'

export class SettingsApiError extends Error {
  constructor(status, code, message, fieldErrors) { super(message); this.status = status; this.code = code; this.fieldErrors = fieldErrors }
}

const settingFields = [
  'brandName', 'logo', 'favicon', 'currency', 'whatsappNumber', 'phoneNumber', 'emailAddress',
  'businessAddress', 'googleMapsUrl', 'instagramLink', 'facebookLink', 'tiktokLink',
  'youtubeLink', 'footerDescription', 'copyrightText', 'contactReceiverEmail',
  'announcementEnabled', 'announcementText', 'announcementCtaLabel', 'announcementCtaUrl',
]
const homepageFields = [
  'heroEyebrow', 'heroHeading', 'heroSubtitle', 'heroImage', 'heroImageAlt',
  'primaryCtaText', 'primaryCtaLink', 'secondaryCtaText', 'secondaryCtaLink',
  'collectionTitle', 'collectionText', 'promotionalBannerText',
  'featuredProductIds', 'bestSellerProductIds', 'featuredCategoryIds',
]
const shippingFields = [
  'defaultShippingFee', 'freeShippingAbove', 'deliveryTimeText', 'courierInformation',
  'shippingPolicyText', 'returnPolicyText', 'exchangePolicyText',
]
const publicSettingMap = {
  brandName: ['branding', 'brandName'], logo: ['branding', 'logoUrl'],
  favicon: ['branding', 'faviconUrl'], currency: ['branding', 'currency'],
  whatsappNumber: ['contact', 'whatsapp'], phoneNumber: ['contact', 'phone'],
  emailAddress: ['contact', 'email'], businessAddress: ['contact', 'businessAddress'],
  instagramLink: ['contact', 'instagram'], facebookLink: ['contact', 'facebook'],
  tiktokLink: ['contact', 'tiktok'], youtubeLink: ['contact', 'youtube'],
  announcementEnabled: ['commerce', 'announcementEnabled'],
  announcementText: ['commerce', 'announcementText'],
  announcementCtaLabel: ['commerce', 'announcementCtaLabel'],
  announcementCtaUrl: ['commerce', 'announcementCtaUrl'],
  footerDescription: ['settings', 'footerDescription'],
  copyrightText: ['settings', 'copyrightText'], googleMapsUrl: ['settings', 'googleMapsUrl'],
}
const publicShippingFields = new Set([
  'defaultShippingFee', 'freeShippingAbove', 'deliveryTimeText',
  'shippingPolicyText', 'returnPolicyText',
])

export class SettingsV1Service {
  constructor(client, logger = console) { this.client = client; this.logger = logger }
  requireClient() {
    if (!this.client) throw new SettingsApiError(503, 'SETTINGS_UNAVAILABLE', 'Settings are unavailable.')
    return this.client
  }

  async shippingConfiguration() {
    const client = this.requireClient()
    const [methods, rates] = await Promise.all([
      client.from('shipping_methods').select('code,name,base_fee,free_shipping_threshold,active,display_order').limit(101),
      client.from('shipping_rates').select('id').limit(501),
    ])
    if (methods.error || rates.error || !Array.isArray(methods.data) || !Array.isArray(rates.data)
      || methods.data.length > 100 || rates.data.length > 500) throw dbError()
    const items = methods.data.map(row => {
      if (typeof row.code !== 'string' || typeof row.name !== 'string' || typeof row.active !== 'boolean'
        || row.base_fee === null || row.base_fee === '' || !['number','string'].includes(typeof row.base_fee) || !Number.isFinite(Number(row.base_fee)) || Number(row.base_fee) < 0
        || row.free_shipping_threshold !== null && (!Number.isFinite(Number(row.free_shipping_threshold)) || Number(row.free_shipping_threshold) < 0)) throw dbError()
      return { code: row.code, name: row.name, active: row.active, fee: Number(row.base_fee),
        freeShippingThreshold: row.free_shipping_threshold === null ? null : Number(row.free_shipping_threshold), displayOrder: Number(row.display_order) || 0 }
    }).sort((a,b) => a.displayOrder-b.displayOrder || a.code.localeCompare(b.code))
    return { methods: items, rateCount: rates.data.length }
  }

  async get() {
    try {
      const snapshot = await this.snapshot()
      return { ...mapSettings(snapshot, snapshot.publicRows), revision: snapshot.revision,
        writeAccess: { enabled: true, code: 'RELEASE_014_READY' }, validationContext: contentContext(snapshot.publicRows) }
    } catch (error) {
      // Compatibility is READ ONLY. Never fabricate tokens or call a legacy writer.
      if (!(error instanceof SettingsApiError) || !['SETTINGS_RELEASE_UNAVAILABLE','SETTINGS_UNAVAILABLE','SETTINGS_UPDATE_UNCONFIRMED'].includes(error.code)) throw error
      return this.legacyRead()
    }
  }

  async snapshot() {
    let result
    try { result = await this.requireClient().rpc('settings_snapshot_014') }
    catch { throw unavailable() }
    if (result.error) throw rpcError(result.error)
    const s = result.data
    if (!isRecord(s) || s.contractVersion !== 14 || !isSettingsRevision(s.revision)
      || !isRecord(s.settings) || !isRecord(s.homepage) || !isRecord(s.shipping)
      || !Array.isArray(s.payments) || !Array.isArray(s.publicRows)) throw new SettingsApiError(503, 'SETTINGS_SNAPSHOT_INVALID', 'The guarded settings snapshot could not be validated. Settings remain read-only.')
    return s
  }

  async legacyRead() {
    const client = this.requireClient()
    const { data: row, error } = await client.from('site_settings')
      .select('settings,shipping,payments,homepage').eq('id', 'site').maybeSingle()
    if (error) throw dbError()
    const { data: publicRows, error: publicError } = await client.from('public_site_settings')
      .select('key,value').in('key', ['settings', 'branding', 'contact', 'commerce', 'shipping', 'payments', 'homepage'])
      .eq('active', true)
    if (publicError) throw dbError()
    const rows = (publicRows ?? []).map(r => ({ ...r, active: true }))
    return { ...mapSettings(row, rows), revision: null,
      writeAccess: { enabled: false, code: 'RELEASE_014_UNAVAILABLE' }, validationContext: contentContext(rows) }
  }

  async update(section, { patch, expectedRevision }, actor) {
    if (!isSettingsRevision(expectedRevision)) throw new SettingsApiError(428, 'SETTINGS_REVISION_REQUIRED', 'Reload settings before saving.')
    if (section === 'shipping') throw new SettingsApiError(409, 'SETTINGS_READ_ONLY', 'Shipping configuration is read-only.')
    const snapshot = await this.snapshot()
    // A read for validation is not a rebase: the ORIGINAL token must still match.
    if (!sameRevision(snapshot.revision, expectedRevision)) throw conflict()
    const context = contentContext(snapshot.publicRows)
    const checked = validateEffectiveContent(section, patch, context)
    if (!checked.ok) throw new SettingsApiError(400, 'INVALID_SETTINGS_REQUEST', 'Check the settings content and layout limits.', checked.errors)
    let response
    try {
      response = await this.requireClient().rpc('update_site_settings_section', {
        p_section: section, p_patch: patch, p_expected_revision: expectedRevision,
        p_actor_id: actor.userId, p_request_id: actor.requestId,
      })
    } catch { throw unconfirmed() }
    if (response.error) throw rpcError(response.error)
    const result = response.data
    if (!isRecord(result) || result.contractVersion !== 14 || result.section !== section
      || typeof result.changed !== 'boolean' || !isSettingsRevision(result.revision)
      || result.requestId !== actor.requestId
      || !acknowledgesOnlyPatch(section, patch, expectedRevision, result.revision)
      || result.changed && (typeof result.auditId !== 'string' || typeof result.updatedAt !== 'string' || result.revision.site === expectedRevision.site)
      || !result.changed && !sameRevision(result.revision, expectedRevision)) throw unconfirmed()
    // No fresh GET and no duplicate/best-effort audit. Do not adopt unseen edits.
    return { contractVersion: 14, section, changed: result.changed, revision: result.revision,
      updatedAt: typeof result.updatedAt === 'string' ? result.updatedAt : null,
      auditId: typeof result.auditId === 'string' ? result.auditId : null, requestId: actor.requestId,
      validationContext: section === 'payments' ? context : applyContentPatch(context, section, patch) }
  }
}

function mapSettings(row, rows) {
  const byKey = Object.fromEntries(rows.filter(r => r?.active === true).map(r => [r.key, r.value]))
  const publicSettings = {}
  for (const [field, [key, publicField]] of Object.entries(publicSettingMap)) {
    const value = object(byKey[key])[publicField] ?? object(byKey.settings)[field]
    if (value !== undefined && settingsPatchSchema.safeParse({ [field]: value }).success) publicSettings[field] = value
  }
  const publicShipping = {}
  for (const field of publicShippingFields) {
    const value = object(byKey.shipping)[field]
    if (value !== undefined && shippingPatchSchema.safeParse({ [field]: value }).success) publicShipping[field] = value
  }
  for (const [field, legacy] of [['defaultShippingFee', 'shippingFee'], ['freeShippingAbove', 'shippingThreshold']]) {
    const value = object(byKey.commerce)[legacy]
    if (publicShipping[field] === undefined && value !== undefined && shippingPatchSchema.safeParse({ [field]: value }).success) publicShipping[field] = value
  }
  return {
    settings: { ...publicSettings, ...validPick(row?.settings, settingFields, settingsPatchSchema) },
    homepage: { ...validPick(byKey.homepage, homepageFields, homepagePatchSchema), ...validPick(row?.homepage, homepageFields, homepagePatchSchema) },
    shipping: { ...publicShipping, ...validPick(row?.shipping, shippingFields, shippingPatchSchema) },
    payments: publicPayments(row?.payments, byKey.payments, object(byKey.commerce)),
  }
}
function validPick(value, fields, schema) {
  return Object.fromEntries(Object.entries(pick(object(value), fields)).filter(([key, v]) => schema.safeParse({ [key]: v }).success))
}
function unavailable() { return new SettingsApiError(503, 'SETTINGS_UNAVAILABLE', 'Settings are temporarily unavailable. Keep any unsaved changes.') }
function unconfirmed() { return new SettingsApiError(503, 'SETTINGS_UPDATE_UNCONFIRMED', 'The save could not be confirmed. Keep your edits and reload settings before retrying.') }
function conflict() { return new SettingsApiError(409, 'SETTINGS_REVISION_CONFLICT', 'Settings changed since your original snapshot. Keep your edits and reload to review the changes.') }
function rpcError(error) {
  if (['PGRST202', '42883'].includes(error.code)) return new SettingsApiError(503, 'SETTINGS_RELEASE_UNAVAILABLE', 'Settings are read-only until Release 014 is available.')
  if (['40001', '55P03', '40P01'].includes(error.code)) {
    if (error.message === 'RF_SETTINGS_PROJECTION_WRITE_CONFLICT' || error.code !== '40001') return new SettingsApiError(409, 'SETTINGS_LOCK_CONFLICT', 'Another settings operation is active. Keep your edits and reload before retrying.')
    return conflict()
  }
  if (error.code === '42501') return new SettingsApiError(403, 'SETTINGS_WRITE_DENIED', 'You do not have permission to perform this settings operation.')
  if (error.code === '22023') return new SettingsApiError(400, 'INVALID_SETTINGS_REQUEST', 'Check the supported settings fields.')
  if (error.code === '55000') return new SettingsApiError(503, 'SETTINGS_CONFIGURATION_UNAVAILABLE', 'The saved settings configuration needs review before editing.')
  return unconfirmed()
}

function object(value) { return value && typeof value === 'object' && !Array.isArray(value) ? value : {} }
function pick(source, keys) { return Object.fromEntries(keys.filter((key) => Object.hasOwn(source, key)).map((key) => [key, source[key]])) }
function publicPayments(privateRows, publicRows, commerce) {
  const result = ['Cash on Delivery', 'Bank Transfer'].map((name) => {
    const privateValue = Array.isArray(privateRows) ? privateRows.find((row) => row?.name === name) : null
    const publicValue = Array.isArray(publicRows) ? publicRows.find((row) => row?.name === name) : null
    const legacyValue = name === 'Cash on Delivery' ? commerce.codEnabled : commerce.bankTransferEnabled
    const selected = privateValue?.active ?? publicValue?.active ?? legacyValue
    return { name, active: typeof selected === 'boolean' ? selected : true }
  })
  return paymentsPatchSchema.parse(result)
}
function dbError() { return new SettingsApiError(500, 'SETTINGS_ERROR', 'Settings request could not be completed.') }

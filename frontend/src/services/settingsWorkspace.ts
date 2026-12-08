import { applyContentPatch, effectiveHomepage, footerDefault, readonlySettings } from '../../../shared/storeSettings.js'
import type { SettingsContentContext } from '../../../shared/storeSettings.js'
import type { AdminSettingsData } from './adminSettingsApi'

export const settingsTabs = [
  { id: 'general', label: 'General & Branding', fields: [] },
  { id: 'contact', label: 'Contact & Social Media', fields: ['businessAddress', 'whatsappNumber', 'phoneNumber', 'emailAddress', 'googleMapsUrl', 'instagramLink', 'facebookLink', 'tiktokLink', 'youtubeLink'] },
  { id: 'header', label: 'Header & Footer', fields: ['announcementEnabled', 'announcementText', 'announcementCtaLabel', 'announcementCtaUrl', 'footerDescription'] },
  { id: 'homepage', label: 'Homepage Content', fields: ['heroEyebrow', 'heroHeading', 'heroSubtitle', 'heroImageAlt', 'primaryCtaText', 'primaryCtaLink', 'secondaryCtaText', 'secondaryCtaLink'] },
  { id: 'shipping', label: 'Shipping & Delivery', fields: [] },
  { id: 'payments', label: 'Payment Methods', fields: [] },
] as const
export type SettingsTab = typeof settingsTabs[number]['id']
export const tabSection = (tab: SettingsTab) => tab === 'homepage' ? 'homepage' : tab === 'payments' ? 'payments' : 'settings'
export const tabFields = (tab: SettingsTab): readonly string[] => settingsTabs.find(t => t.id === tab)!.fields

/** Display-only fallback resolution. Never populate a patch from these values. */
export function displaySetting(section: 'settings' | 'homepage', key: string, raw: Record<string, unknown>): string {
  if (section === 'homepage') return effectiveHomepage(raw)[key] ?? String(raw[key] ?? '')
  if (key === 'footerDescription') return raw[key] && !String(raw[key]).toLowerCase().includes('prototype') ? String(raw[key]) : footerDefault
  return String(raw[key] ?? '')
}

export function tabContext(data: AdminSettingsData, tab: SettingsTab, patch: Record<string, unknown>): SettingsContentContext {
  return ['contact', 'header', 'homepage'].includes(tab) ? applyContentPatch(data.validationContext, tabSection(tab), patch) : data.validationContext
}

export function fieldSource(data: AdminSettingsData | null, section: 'settings' | 'homepage', key: string, dirty: boolean) {
  if (readonlySettings[key]) return key === 'contactReceiverEmail' ? 'Not connected' : 'Read-only'
  if (dirty) return 'Unsaved'
  return data && Object.hasOwn(data[section], key) && data[section][key] !== '' && displaySetting(section,key,data[section]) === String(data[section][key]) ? 'Saved'
    : section === 'homepage' || key === 'footerDescription' ? 'Bundled default' : 'Not configured'
}

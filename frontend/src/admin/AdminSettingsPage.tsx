import { Building2, Contact, CreditCard, House, PanelTop, RotateCcw, Save, ShieldCheck, Truck } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import logo from '../assets/brand/logo.png'
import { adminSettingsApi, type AdminShippingConfiguration } from '../services/adminSettingsApi'
import { createSettingsEditor } from '../services/settingsEditorState'
import { displaySetting, fieldSource, settingsTabs, tabContext, tabSection, type SettingsTab } from '../services/settingsWorkspace'
import type { GeometryResult } from '../services/settingsPreviewGeometry'
import { fieldRules, readonlySettings, settingProjection, validateEffectiveContent } from '../../../shared/storeSettings.js'
import { useStorefront } from '../storefront/StorefrontProvider'
import { AdminPageHeader } from './AdminUi'
import { AdminSettingsPreview, type PreviewHandle } from './AdminSettingsPreview'
import { useAdminAuth } from './AdminAuthProvider'
import { useSettingsNavigationGuard } from './useSettingsNavigationGuard'
import './AdminSettings.css'

const icons = { general: Building2, contact: Contact, header: PanelTop, homepage: House, shipping: Truck, payments: CreditCard }
const labels: Record<string, string> = {
  businessAddress: 'Business address', whatsappNumber: 'WhatsApp number', phoneNumber: 'Phone number', emailAddress: 'Public email', googleMapsUrl: 'Google Maps URL',
  instagramLink: 'Instagram profile', facebookLink: 'Facebook profile', tiktokLink: 'TikTok profile', youtubeLink: 'YouTube profile', contactReceiverEmail: 'Contact receiver email',
  announcementText: 'Announcement message', announcementCtaLabel: 'CTA label (optional)', announcementCtaUrl: 'CTA destination (optional)', footerDescription: 'Footer description',
  heroEyebrow: 'Hero eyebrow', heroHeading: 'Hero heading', heroSubtitle: 'Hero subtitle', heroImageAlt: 'Image alternative text', primaryCtaText: 'Primary CTA label', primaryCtaLink: 'Primary CTA destination', secondaryCtaText: 'Secondary CTA label', secondaryCtaLink: 'Secondary CTA destination',
}
const help: Record<string, string> = {
  whatsappNumber: 'International format, including country code. Uses the existing WhatsApp link.', phoneNumber: '10–15 digits with supported phone punctuation.',
  emailAddress: 'Shown on customer-facing contact areas. Maximum three rendered lines.', businessAddress: 'Use the approved business address. Maximum six rendered lines.',
  googleMapsUrl: 'HTTPS Google Maps link or maps.app.goo.gl short link.', instagramLink: 'HTTPS instagram.com profile URL.', facebookLink: 'HTTPS facebook.com or fb.com profile URL.',
  tiktokLink: 'HTTPS tiktok.com profile URL.', youtubeLink: 'HTTPS youtube.com or youtu.be URL.',
  announcementText: '36 characters without a CTA; 26 with a CTA. Must fit one line.', announcementCtaLabel: 'Provide both CTA label and destination, or leave both empty.',
  announcementCtaUrl: 'A supported site route or HTTPS destination.', footerDescription: 'Four rendered lines maximum. Clearing uses the bundled default.',
  heroEyebrow: 'One rendered line.', heroHeading: 'Up to two explicit lines; three rendered lines on mobile, two on desktop.', heroSubtitle: 'Three rendered lines on mobile/tablet; two on desktop.',
  heroImageAlt: 'Used by supported existing custom imagery. Bundled artwork is decorative. Does not change or upload media.', primaryCtaText: 'One line. Both CTAs must fit together at tablet widths.', secondaryCtaText: 'One line. Both CTAs must fit together at tablet widths.',
  primaryCtaLink: 'A supported site route or HTTPS link. Empty uses /collections.', secondaryCtaLink: 'A supported site route or HTTPS link. A visible CTA needs a destination.',
}

export function AdminSettingsPage() {
  const { can, identity, refreshSession } = useAdminAuth()
  const { banners } = useStorefront()
  const allowed = can('settings.manage')
  const editor = useMemo(() => createSettingsEditor(() => { void refreshSession().catch(() => {}) }), [identity?.id, allowed, refreshSession])
  const state = useSyncExternalStore(editor.subscribe, editor.getSnapshot, editor.getSnapshot)
  const [tab, setTab] = useState<SettingsTab>('general')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const [shipping, setShipping] = useState<AdminShippingConfiguration | null>(null)
  const [shippingError, setShippingError] = useState('')
  const [qualified, setQualified] = useState<{ key: string; result: GeometryResult | null }>({ key: '', result: null })
  const preview = useRef<PreviewHandle>(null)
  const locked = !editor.canWrite() || state.saving
  const dirty = editor.hasChanges()
  useSettingsNavigationGuard(dirty)
  useEffect(() => {
    if (!allowed) return
    const abort = new AbortController(); editor.setActive(true); setLoading(true)
    adminSettingsApi.get(abort.signal).then(data => { if (!abort.signal.aborted) editor.acceptSnapshot(data) })
      .catch(error => { if (!abort.signal.aborted) editor.loadFailed(error) }).finally(() => { if (!abort.signal.aborted) setLoading(false) })
    adminSettingsApi.shippingConfiguration(abort.signal).then(data => { if (!abort.signal.aborted) { setShipping(data); setShippingError('') } })
      .catch(error => { if (!abort.signal.aborted) {
        setShippingError('Authoritative shipping configuration is unavailable. Load the updated backend and reload settings. Shipping edits remain disabled.')
        if ([401,403].includes(error?.status)) editor.loadFailed(error)
      } })
    return () => { abort.abort(); editor.setActive(false) }
  }, [allowed, editor, reload])
  const patch = editor.tabPatch(tab)
  const context = useMemo(() => state.data ? tabContext(state.data, tab, patch) : null, [state.data, tab, JSON.stringify(patch)])
  const previewKey = JSON.stringify({ tab, patch, context })
  const onPreviewResult = useCallback((result: GeometryResult | null) => setQualified({ key: previewKey, result }), [previewKey])
  const needsPreview = ['contact', 'header', 'homepage'].includes(tab)
  const geometry = qualified.key === previewKey ? qualified.result : null
  const basic = state.data && editor.hasTabChanges(tab) ? validateEffectiveContent(tabSection(tab), tab === 'payments' ? parsePayments(state.paymentsJson) : patch, state.data.validationContext) : { ok: true, errors: {} }
  const errors = { ...basic.errors, ...(geometry?.errors ?? {}) }
  const reloadSettings = () => {
    if (dirty && !window.confirm('Discard all retained tab drafts and reload current settings?')) return
    editor.resetForReload(); setShipping(null); setReload(n => n + 1)
  }
  const save = () => { void editor.save(adminSettingsApi.update, tab, needsPreview ? () => preview.current?.qualify() ?? Promise.resolve({ ok: false, errors: { preview: 'Preview validation is unavailable. Saving is blocked.' } }) : undefined) }
  const field = (key: string, section: 'settings' | 'homepage' = 'settings', readOnly = false) => {
    const changed = Object.hasOwn(state.dirty[section], key)
    const raw = state[section]
    const value = changed ? String(raw[key] ?? '') : displaySetting(section, key, raw)
    const source = fieldSource(state.data, section, key, changed)
    const group = settingProjection[key]?.[0] ?? 'homepage'
    return <label className={`settings-field ${['businessAddress','footerDescription','heroHeading','heroSubtitle'].includes(key) ? 'settings-field-wide' : ''}`} key={key}>
      <span className="settings-field-heading"><span>{labels[key] ?? key}</span><Source value={source} /></span>
      {['businessAddress','footerDescription','heroHeading','heroSubtitle'].includes(key)
        ? <textarea name={key} aria-invalid={!!errors[key]} aria-describedby={`${key}-help`} value={value} readOnly={locked || readOnly} onChange={e => editor.change(section, key, e.target.value)} rows={key === 'businessAddress' ? 3 : 2} />
        : <input name={key} type={key === 'emailAddress' || key === 'contactReceiverEmail' ? 'email' : 'text'} aria-invalid={!!errors[key]} aria-describedby={`${key}-help`} value={value} readOnly={locked || readOnly} onChange={e => editor.change(section, key, e.target.value)} />}
      <span id={`${key}-help`} className="settings-help">{readonlySettings[key] ?? help[key] ?? 'Existing supported destination rules apply.'}</span>
      {fieldRules[key]?.max && <span className="settings-counter">{value.length} / {key === 'announcementText' && (state.settings.announcementCtaLabel || context?.settings.announcementCtaLabel) ? 26 : fieldRules[key].max} characters</span>}
      {state.data?.validationContext.activeProjections[group] === false && <span className="settings-help">The public section is inactive. Saving does not publish it.</span>}
      {!readOnly && !readonlySettings[key] && !changed && state.data && state.data.validationContext.activeProjections[group] !== false && value !== displaySetting(section,key,state.data.validationContext[section]) && <span className="settings-help">The saved value differs from current public content. The preview shows the effective public copy; only explicit edits are submitted.</span>}
      {errors[key] && <span className="settings-field-error">{errors[key]}</span>}
    </label>
  }
  const current = settingsTabs.find(t => t.id === tab)!
  const payments = parsePayments(state.paymentsJson)
  const canSave = !locked && editor.hasTabChanges(tab) && basic.ok && (!needsPreview || geometry?.ok)
  const heroOverride = banners.some(b => b.enabled && b.position === 'Homepage hero')
  if (!allowed) return <p role="alert">You do not have permission to manage settings.</p>
  if (loading && !state.data) return <p role="status">Loading settings…</p>
  return <div className="settings-workspace">
    <AdminPageHeader title="Store Settings" eyebrow="Configuration" description="Manage storefront defaults with protected, revision-aware saves."
      actions={<button type="button" className="admin-button-secondary" disabled={state.saving || loading} onClick={reloadSettings}><RotateCcw size={15} /> Reload settings</button>} />
    <div className="settings-capability"><ShieldCheck size={18} /><span>{editor.canWrite() ? 'Guarded settings adapter ready' : state.requiresReload ? 'Saving paused — retained drafts need review' : 'Read-only — no guarded settings revision available'}</span><span>{dirty ? 'Unsaved drafts retained' : 'No pending changes'}</span></div>
    {state.error && <div role="alert" className="admin-error">{state.error}</div>}
    {state.status && <div role="status" className="settings-success">{state.status}</div>}
    <div className="settings-tabs" role="tablist" aria-label="Store Settings sections">
      {settingsTabs.map((item,index) => { const Icon=icons[item.id];return <button key={item.id} type="button" role="tab" aria-label={item.label} aria-description={editor.hasTabChanges(item.id)?'Unsaved changes retained':undefined} id={`settings-tab-${item.id}`} aria-controls={`settings-panel-${item.id}`} aria-selected={tab===item.id} tabIndex={tab===item.id?0:-1} disabled={state.saving}
        onClick={() => setTab(item.id)} onKeyDown={event => { if(!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?5:(index+(event.key==='ArrowRight'?1:5))%6;setTab(settingsTabs[next].id);document.getElementById(`settings-tab-${settingsTabs[next].id}`)?.focus() }}>
        <Icon size={18} /><span>{item.label}</span>{editor.hasTabChanges(item.id) && <span className="settings-dirty-dot" aria-hidden="true" />}
      </button>})}
    </div>
    {settingsTabs.map(item => <section key={item.id} id={`settings-panel-${item.id}`} role="tabpanel" aria-labelledby={`settings-tab-${item.id}`} hidden={tab!==item.id} tabIndex={0}>
      <div className="settings-tab-heading"><h2>{item.label}</h2><p>{item.id==='general'?'Brand assets and fixed identity are managed with the application.':item.id==='shipping'?'Checkout shipping is authoritative and read-only here.':'Changes stay in this tab until you explicitly save them.'}</p></div>
      {item.id==='general' && <>
        <div className="settings-grid"><ReadOnly label="Brand name" value="Royal Fusion" source="Bundled default" /><ReadOnly label="Currency" value="PKR — Pakistani Rupee" />
          <div className="settings-asset"><img src={logo} alt="Existing Royal Fusion logo" /><div><h3>Brand logo</h3><Source value="Bundled default" /><p>Used by the existing storefront and Admin Panel. Uploads and replacements are unavailable here.</p></div></div>
          <div className="settings-asset"><img src="/favicon.svg" alt="Existing Royal Fusion favicon" /><div><h3>Favicon</h3><Source value="Bundled default" /><p>The existing HTML favicon is preserved.</p></div></div></div>
        <Note>Brand name, logo, favicon and currency controls are read-only. Existing saved branding metadata is retained; this interface does not overwrite it.</Note>
      </>}
      {item.id==='contact' && <><div className="settings-grid">{['businessAddress','whatsappNumber','phoneNumber','emailAddress','googleMapsUrl'].map(key=>field(key))}</div><SectionTitle title="Social profiles" detail="Only supported HTTPS platform URLs are accepted." /><div className="settings-grid">{['instagramLink','facebookLink','tiktokLink','youtubeLink'].map(key=>field(key))}{field('contactReceiverEmail','settings',true)}</div></>}
      {item.id==='header' && <>
        <Toggle label="Settings announcement" detail="Shows the configured message when its public section is active. Campaign announcements can appear alongside it." checked={Boolean(state.settings.announcementEnabled ?? context?.settings.announcementEnabled)} disabled={locked} onChange={value=>editor.change('settings','announcementEnabled',value)} />
        <div className="settings-grid">{['announcementText','announcementCtaLabel','announcementCtaUrl','footerDescription'].map(key=>field(key))}</div>
        <ReadOnly label="Copyright template" value={`© ${new Date().getFullYear()} Royal Fusion. All rights reserved. · Powered by Rapido Solutions Co.`} source="Bundled default" />
        <Note>Settings announcements and active campaign announcements rotate in the existing bar. Campaign content is managed in <Link to="/admin/banners">Banners & Campaigns</Link>; this tab does not alter it.</Note>
      </>}
      {item.id==='homepage' && <>
        <div className="settings-source-line"><Source value={heroOverride?'Campaign override':'Bundled default'} /><span>{heroOverride?'An active hero campaign currently overrides default title, subtitle, primary CTA and photography.':'The existing bundled campaign artwork, responsive poster and background video are preserved.'}</span></div>
        <div className="settings-grid">{['heroEyebrow','heroHeading','heroSubtitle','primaryCtaText','primaryCtaLink','secondaryCtaText','secondaryCtaLink','heroImageAlt'].map(key=>field(key,'homepage'))}</div>
        <Note>Custom hero image changes are unavailable. The preview qualifies default copy even when a campaign currently overrides it.</Note>
        <div className="settings-managed-links"><Link to="/admin/collections">Manage curated collections</Link><Link to="/admin/products">Manage product merchandising</Link><Link to="/admin/banners">Manage promotional campaigns</Link></div>
        <p className="settings-help">Unused collection copy, promotional fields and raw merchandising IDs are retained without exposing ineffective edit controls.</p>
      </>}
      {item.id==='shipping' && <>
        {shippingError && <div role="alert" className="admin-error">{shippingError}</div>}
        {!shipping&&!shippingError&&<p role="status">Loading authoritative shipping configuration…</p>}
        {shipping?.methods.map(method=><div key={method.code} className="settings-shipping-card"><div><h3>{method.name}</h3><Source value="Read-only" /><span className="settings-help">{method.active?'Enabled shipping method':'Inactive shipping method'}</span></div><div className="settings-grid"><ReadOnly label="Standard delivery charge" value={money(method.fee)} /><ReadOnly label="Free-shipping threshold" value={method.freeShippingThreshold===null?'No threshold configured':money(method.freeShippingThreshold)} /></div></div>)}
        {shipping&&<Note>Free shipping applies at the configured merchandise subtotal or more after discounts, excluding delivery charges. {shipping.rateCount?`${shipping.rateCount} destination-specific shipping rate overrides also exist; checkout resolves the applicable rate.`:'No destination-specific shipping rate overrides are configured.'}</Note>}
        <Note>Shipping mutations are not supported by Release 014. The settings snapshot’s display amounts are {money(Number(state.shipping.defaultShippingFee))} and {money(Number(state.shipping.freeShippingAbove))}; these are not a substitute for the authoritative methods above.</Note>
        <Link className="settings-text-link" to="/admin/editable-pages">View Custom Policy Pages</Link><p className="settings-help">Policy editing and CMS delivery remain disabled. Opening the dashboard does not activate them.</p>
      </>}
      {item.id==='payments' && <>
        <Note>These toggles configure which methods may be offered. They do not enable global ordering, approve payments or confirm receipt of funds.</Note>
        {payments.map(payment=><Toggle key={payment.name} label={payment.name==='Cash on Delivery'?'Cash on Delivery (COD)':'Bank Transfer'} detail={payment.name==='Cash on Delivery'?'Existing cash-on-delivery method configuration.':'Existing bank transfer method. Bank-account and payment-instruction fields are not supported here.'} checked={payment.active} disabled={locked} onChange={value=>editor.changePayments(JSON.stringify(payments.map(p=>({name:p.name,active:p.name===payment.name?value:p.active}))))} />)}
        {payments.length!==2&&<div role="alert" className="admin-error">The two supported payment methods could not be loaded. Saving is unavailable.</div>}
        <Source value={state.paymentsDirty?'Unsaved':'Saved'} /><p className="settings-help">Canonical method names, ordering and private payment metadata are preserved by the guarded writer.</p>
      </>}
      {tab===item.id && needsPreview && context && <AdminSettingsPreview ref={preview} tab={tab} context={context} patch={patch} onResult={onPreviewResult} />}
    </section>)}
    {needsPreview && geometry && !geometry.ok && <div className="admin-error" role="alert">{Object.values(geometry.errors).join(' ')}</div>}
    <footer className="settings-actions"><div><strong>{current.label}</strong><p>{editor.hasTabChanges(tab)?'Only this tab’s intentional changes will be saved.':dirty?'Other tabs have retained unsaved changes.':'No changes in this tab.'}</p></div><div>
      <button type="button" className="admin-button-secondary" disabled={state.saving||!editor.hasTabChanges(tab)} onClick={()=>{if(window.confirm(`Discard unsaved changes in ${current.label}? Other tab drafts will be retained.`))editor.discardTab(tab)}}>Discard tab changes</button>
      <button type="button" className="settings-save" disabled={!canSave || payments.length!==2&&tab==='payments'} onClick={save}><Save size={16} />{state.saving?'Saving…':'Save tab changes'}</button>
    </div></footer>
  </div>
}
function Source({value}:{value:string}){return <span className={`settings-source settings-source--${value.toLowerCase().replaceAll(' ','-')}`}>{value}</span>}
function Note({children}:{children:React.ReactNode}){return <div className="settings-note">{children}</div>}
function SectionTitle({title,detail}:{title:string;detail:string}){return <div className="settings-section-title"><h3>{title}</h3><p>{detail}</p></div>}
function ReadOnly({label,value,source='Read-only'}:{label:string;value:string;source?:string}){return <div className="settings-readonly"><span>{label}</span><strong>{value}</strong><Source value={source} /></div>}
function Toggle({label,detail,checked,disabled,onChange}:{label:string;detail:string;checked:boolean;disabled:boolean;onChange:(value:boolean)=>void}){return <div className="settings-toggle"><div><strong>{label}</strong><p>{detail}</p></div><button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={()=>onChange(!checked)}><span /></button></div>}
function parsePayments(value:string){try{return JSON.parse(value) as Array<{name:'Cash on Delivery'|'Bank Transfer';active:boolean}>}catch{return []}}
function money(value:number){return Number.isFinite(value)?`PKR ${value.toLocaleString('en-PK',{maximumFractionDigits:2})}`:'Unavailable'}

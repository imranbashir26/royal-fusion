import { ArrowDown, ArrowUp, Check, Loader2, Plus, Save, Search, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode, RefObject } from 'react'
import type { PackDraft } from '../services/testerPackContract'
import { minimumTesterUnitsError } from '../services/testerPackContract'
import type { TesterOption } from '../services/testerPacksApi'
import { fiveImageCollectionError } from '../services/fiveImageCollection'
import { formatCheckoutCurrency } from '../utils/checkoutMoney'
import { AdminMediaUploader } from './AdminMediaUploader'
import { AdminVideoUploader } from './AdminVideoUploader'
import { AdminStatusBadge } from './AdminUi'
import { SaleScheduleFields } from './SaleScheduleFields'

interface EditorProps {
  draft: PackDraft
  options: TesterOption[]
  manage: boolean
  operation: 'saving' | 'closing' | 'archiving' | null
  mediaBusy: boolean
  videoBusy: boolean
  scheduling: boolean
  error: string
  editorRef: RefObject<HTMLFormElement | null>
  onChange: (patch: Partial<PackDraft>) => void
  onSave: (event: FormEvent) => void
  onCancel: () => void
  onUpload: (file: File, mediaType: 'main' | 'gallery') => Promise<string>
  onRemoveImage: (url: string) => Promise<void>
  onMediaBusyChange: (busy: boolean) => void
  onVideoBusyChange: (busy: boolean) => void
}

function EditorSection({ id, number, title, description, children }: {
  id: string; number: string; title: string; description: string; children: ReactNode
}) {
  return <section className="tester-pack-editor__section" aria-labelledby={id}>
    <div className="tester-pack-editor__section-heading">
      <span className="tester-pack-editor__section-number" aria-hidden="true">{number}</span>
      <div><h3 id={id}>{title}</h3><p>{description}</p></div>
    </div>
    {children}
  </section>
}

function MembershipSwitch({ checked, label, onChange, activeLabel = 'Active', inactiveLabel = 'Inactive' }: {
  checked: boolean; label: string; onChange: (checked: boolean) => void; activeLabel?: string; inactiveLabel?: string
}) {
  return <span className="tester-pack-switch-control">
    <button type="button" role="switch" aria-checked={checked} aria-label={label}
      className="tester-pack-switch" onClick={() => onChange(!checked)}>
      <span className="tester-pack-switch__thumb" aria-hidden="true">
        {checked && <Check size={12} />}
      </span>
    </button>
    <span aria-hidden="true">{checked ? activeLabel : inactiveLabel}</span>
  </span>
}

export function AdminTesterPackEditor({ draft, options, manage, operation, mediaBusy, videoBusy,
  scheduling, error, editorRef, onChange, onSave, onCancel, onUpload, onRemoveImage,
  onMediaBusyChange, onVideoBusyChange }: EditorProps) {
  const [search, setSearch] = useState('')
  const [selectedTester, setSelectedTester] = useState('')
  const busy = operation !== null
  const disabled = !manage || busy
  const fixed = draft.mode === 'fixed'
  const galleryImages = draft.gallery.split('\n').map(value => value.trim()).filter(Boolean)
  const imageError = fiveImageCollectionError(draft.image, galleryImages)
  const minimumError = fixed ? null : minimumTesterUnitsError(draft.minimum ?? '2')
  const activeCount = fixed ? draft.members.length : draft.members.filter(member => member.active !== false).length
  const optionsById = new Map(options.map(option => [option.testerVariantId, option]))
  const candidates = options.filter(option => !draft.members.some(member => member.testerVariantId === option.testerVariantId)
    && `${option.name} ${option.sku}`.toLowerCase().includes(search.trim().toLowerCase()))

  useEffect(() => { setSearch(''); setSelectedTester('') }, [draft.id])

  const addTester = () => {
    if (disabled || draft.members.length >= 100 || !optionsById.has(selectedTester)
      || draft.members.some(member => member.testerVariantId === selectedTester)) return
    onChange({ members: [...draft.members, { testerVariantId: selectedTester, quantityPerPack: 1,
      active: true, displayOrder: Math.max(-1, ...draft.members.map(member => member.displayOrder)) + 1 }] })
    setSelectedTester('')
  }
  const moveTester = (index: number, direction: -1 | 1) => {
    const destination = index + direction
    if (disabled || destination < 0 || destination >= draft.members.length) return
    const members = [...draft.members]
    ;[members[index], members[destination]] = [members[destination], members[index]]
    onChange({ members: members.map((member, displayOrder) => ({ ...member, displayOrder })) })
  }

  return <form ref={editorRef} tabIndex={-1} aria-label="Tester pack editor" onSubmit={onSave}
    className="admin-panel tester-pack-editor" aria-busy={busy}>
    <header className="tester-pack-editor__header">
      <div><p className="tester-pack-editor__eyebrow">{draft.id ? 'Edit discovery pack' : 'New discovery pack'}</p>
        <h2 className="font-serif">{draft.name || 'Create tester pack'}</h2>
        <p>Manage pack details, photography and canonical 5 ml tester memberships.</p>
      </div>
      <AdminStatusBadge value={draft.status} />
    </header>

    <div className="tester-pack-editor__sections">
      <EditorSection id="pack-basic-information" number="01" title="Basic Product Information"
        description="The product identity and descriptions customers see.">
        <fieldset disabled={disabled} className="tester-pack-fields">
          <legend className="sr-only">Basic product fields</legend>
          <label className="admin-field">Product name<input required value={draft.name} onChange={event => onChange({ name: event.target.value })} /></label>
          <label className="admin-field">SKU<input required value={draft.sku} onChange={event => onChange({ sku: event.target.value })} /></label>
          <label className="admin-field">URL slug<input required value={draft.slug} onChange={event => onChange({ slug: event.target.value })} /></label>
          <label className="admin-field">Scent family<input required value={draft.scentFamily} onChange={event => onChange({ scentFamily: event.target.value })} /></label>
          <label className="admin-field tester-pack-field-wide">Short description<textarea rows={2} value={draft.shortDescription} onChange={event => onChange({ shortDescription: event.target.value })} /></label>
          <label className="admin-field tester-pack-field-wide">Full description<textarea rows={5} value={draft.description} onChange={event => onChange({ description: event.target.value })} /></label>
        </fieldset>
      </EditorSection>

      <EditorSection id="pack-configuration" number="02" title="Pack Configuration"
        description="Choose the pack format and selection requirements.">
        <fieldset disabled={disabled} className="tester-pack-fields">
          <legend className="sr-only">Pack configuration fields</legend>
          <label className="admin-field">Pack mode
            <select disabled={Boolean(draft.id)} value={draft.mode} onChange={event => { setSelectedTester(''); onChange({ mode: event.target.value as PackDraft['mode'], members: [] }) }}>
              <option value="fixed">Fixed / Curated</option><option value="configurable">Configurable / Build your own</option>
            </select>
            <span className="tester-pack-help">{draft.id ? 'The pack mode is fixed after creation.' : 'Changing the mode clears the current membership selection.'}</span>
          </label>
          <label className="admin-field"><span>Category UUID <span className="tester-pack-help">(optional)</span></span>
            <input value={draft.categoryId} onChange={event => onChange({ categoryId: event.target.value })} />
          </label>
          {!fixed && <>
            <label className="admin-field" htmlFor="pack-minimum-units">Minimum tester units
              <input id="pack-minimum-units" type="number" min="2" max="2147483647" step="1" required
                value={draft.minimum ?? '2'} onChange={event => onChange({ minimum: event.target.value })}
                aria-invalid={Boolean(minimumError)} aria-describedby="pack-minimum-help" />
              <span id="pack-minimum-help" className={minimumError ? 'tester-pack-help tester-pack-help--error' : 'tester-pack-help'}>{minimumError ?? 'At least two tester units are required. Repeated fragrances are allowed.'}</span>
            </label>
            <label className="admin-field">Maximum tester units
              <input type="number" min="2" step="1" value={draft.maximum} onChange={event => onChange({ maximum: event.target.value })} />
              <span className="tester-pack-help">Leave blank to use existing stock and system limits.</span>
            </label>
          </>}
          <p className="tester-pack-note tester-pack-field-wide">{fixed
            ? 'Set each required component quantity in Tester Memberships. Pack inventory is derived from the component testers.'
            : 'Customers choose tester quantities from the active memberships. Inventory belongs to individual testers; this pack has no independent physical inventory.'}</p>
        </fieldset>
      </EditorSection>

      <EditorSection id="pack-pricing" number="03" title="Pricing and Availability"
        description="Manage the pack price and manual availability without changing ordering restrictions.">
        <fieldset disabled={disabled} className="tester-pack-fields">
          <legend className="sr-only">Pricing and availability fields</legend>
          {fixed ? <>
            <label className="admin-field">Regular pack price (PKR)<input type="number" step="0.01" min="0.01" required value={draft.regular} onChange={event => onChange({ regular: event.target.value })} /></label>
            <label className="admin-field"><span>Sale price (PKR) <span className="tester-pack-help">(optional)</span></span><input type="number" step="0.01" min="0.01" value={draft.sale} onChange={event => onChange({ sale: event.target.value })} /></label>
          </> : <p className="tester-pack-note tester-pack-field-wide"><strong>Dynamic tester pricing</strong><br />The pack price is the sum of the selected testers’ authoritative prices. No independent regular price, sale price or pack discount applies.</p>}
          <div className="tester-pack-availability tester-pack-field-wide">
            <div><p className="tester-pack-field-title">Manual purchasing availability</p><p className="tester-pack-help">Ordering restrictions and component availability still apply.</p></div>
            <MembershipSwitch checked={draft.manualAvailable} label="Manual purchasing availability" activeLabel="Enabled" inactiveLabel="Disabled" onChange={manualAvailable => onChange({ manualAvailable })} />
          </div>
        </fieldset>
        {fixed && <div className="tester-pack-sale-schedule"><SaleScheduleFields sale={draft.pricing ?? { regularPrice: Number(draft.regular) }} label="Fixed pack"
          enabled={scheduling && !busy && manage} edited={draft.scheduleEdits} onChange={patch => onChange({ scheduleEdits: { ...draft.scheduleEdits, ...patch } })} /></div>}
      </EditorSection>

      <EditorSection id="pack-media" number="04" title="Product Media"
        description="Manage the main product photo and additional gallery images.">
        <p className="tester-pack-help tester-pack-media-count" aria-live="polite">{(draft.image ? 1 : 0) + galleryImages.length} of 5 pack images selected</p>
        {imageError && draft.image && <p role="alert" className="admin-error">{imageError} Existing images remain visible; correct the collection before saving image changes.</p>}
        <div className="tester-pack-media-grid">
          <section className="tester-pack-media-panel" aria-labelledby="pack-main-image"><h4 id="pack-main-image">Main image <span>Required</span></h4>
            <AdminMediaUploader value={draft.image ? [draft.image] : []} onChange={images => onChange({ image: images[0] ?? '' })}
              onUpload={file => onUpload(file, 'main')} onDelete={onRemoveImage} onUploadingChange={onMediaBusyChange}
              showUrlInput={false} disabled={disabled || videoBusy} multiple={false} />
          </section>
          <section className="tester-pack-media-panel" aria-labelledby="pack-gallery-images"><h4 id="pack-gallery-images">Gallery images <span>Optional · up to 4</span></h4>
            <AdminMediaUploader value={galleryImages} onChange={images => onChange({ gallery: images.join('\n') })}
              onUpload={file => onUpload(file, 'gallery')} onDelete={onRemoveImage} onUploadingChange={onMediaBusyChange}
              showUrlInput={false} disabled={disabled || mediaBusy || videoBusy} maxItems={4} />
          </section>
          <div className="tester-pack-field-wide"><AdminVideoUploader productId={draft.id ?? undefined} kind="tester_pack" disabled={disabled || mediaBusy}
            onRevisionChange={catalogRevision => onChange({ catalogRevision })} onBusyChange={onVideoBusyChange} /></div>
        </div>
      </EditorSection>

      <EditorSection id="pack-memberships" number="05" title="Tester Memberships"
        description={fixed ? 'Arrange required testers and the quantity included in every pack.' : 'Choose eligible testers, adjust their display order and manage active memberships.'}>
        <div className="tester-pack-membership-summary" aria-live="polite"><span><strong>{draft.members.length}</strong> assigned testers</span><span><strong>{activeCount}</strong> {fixed ? 'required / active' : 'active'} testers</span><span>100 membership limit</span></div>
        <fieldset disabled={disabled} className="tester-pack-member-picker">
          <legend className="sr-only">Add canonical 5 ml tester</legend>
          <label className="admin-field" htmlFor="pack-tester-search">Search testers
            <span className="tester-pack-search"><Search size={17} aria-hidden="true" /><input id="pack-tester-search" type="search" placeholder="Search by tester name or SKU" value={search} onChange={event => { setSearch(event.target.value); setSelectedTester('') }} /></span>
          </label>
          <label className="admin-field">Select a tester
            <select value={selectedTester} disabled={draft.members.length >= 100} onChange={event => setSelectedTester(event.target.value)} aria-describedby="pack-tester-search-help">
              <option value="">{draft.members.length >= 100 ? 'Membership limit reached' : 'Choose an unassigned 5 ml tester…'}</option>
              {candidates.map(option => <option key={option.testerVariantId} value={option.testerVariantId}>{option.name} — {option.sku} — {formatCheckoutCurrency(option.effectivePrice ?? option.price)} — stock {option.stockQuantity}{option.publicEligible ? '' : ' — unavailable'}</option>)}
            </select>
          </label>
          <button type="button" className="admin-button-primary tester-pack-button" disabled={!selectedTester || draft.members.length >= 100} onClick={addTester}><Plus size={16} aria-hidden="true" />Add Tester</button>
          <p id="pack-tester-search-help" className="tester-pack-help tester-pack-field-wide" role="status">{candidates.length} matching unassigned testers. Assigned testers are excluded to prevent duplicate memberships.</p>
        </fieldset>

        <fieldset disabled={disabled} className="tester-pack-membership-fieldset">
          <legend className="sr-only">Assigned canonical 5 ml testers</legend>
          {draft.members.length ? <div className="tester-pack-table-scroll" role="region" aria-label="Assigned tester memberships; scroll to view all columns and rows" tabIndex={0}>
            <table className={`tester-pack-membership-table${fixed ? ' tester-pack-membership-table--fixed' : ''}`}>
              <caption className="sr-only">Ordered canonical tester memberships and reference prices</caption>
              <thead><tr><th scope="col">Display order</th><th scope="col">Tester / bottle size</th>{fixed && <th scope="col">Units per pack</th>}<th scope="col" className="tester-pack-price">Reference unit price</th><th scope="col">Active membership</th><th scope="col" className="tester-pack-actions-heading">Actions</th></tr></thead>
              <tbody>{draft.members.map((member, index) => {
                const option = optionsById.get(member.testerVariantId)
                const name = option?.name ?? member.name ?? member.testerVariantId
                const price = option?.effectivePrice ?? option?.price
                return <tr key={member.testerVariantId}>
                  <td><span className="tester-pack-order">{String(index + 1).padStart(2, '0')}</span></td>
                  <th scope="row" className="tester-pack-tester-name"><span>{name}</span><small>5 ml{option?.sku ? ` · ${option.sku}` : ''}</small></th>
                  {fixed && <td><input className="tester-pack-quantity" type="number" min="1" step="1" value={member.quantityPerPack ?? 1} aria-label={`Units per pack for ${name}`}
                    onChange={event => onChange({ members: draft.members.map((value, position) => position === index ? { ...value, quantityPerPack: Number(event.target.value) } : value) })} /></td>}
                  <td className="tester-pack-price">{price == null ? <span className="tester-pack-help">Unavailable</span> : formatCheckoutCurrency(price)}</td>
                  <td>{fixed ? <span className="tester-pack-required"><Check size={14} aria-hidden="true" />Required</span>
                    : <MembershipSwitch checked={member.active ?? true} label={`Active membership for ${name}`} onChange={active => onChange({ members: draft.members.map((value, position) => position === index ? { ...value, active } : value) })} />}</td>
                  <td><div className="tester-pack-row-actions">
                    <button type="button" className="admin-button-secondary tester-pack-icon-button" aria-label={`Move ${name} up`} title={`Move ${name} up`} disabled={index === 0} onClick={() => moveTester(index, -1)}><ArrowUp size={16} aria-hidden="true" /></button>
                    <button type="button" className="admin-button-secondary tester-pack-icon-button" aria-label={`Move ${name} down`} title={`Move ${name} down`} disabled={index === draft.members.length - 1} onClick={() => moveTester(index, 1)}><ArrowDown size={16} aria-hidden="true" /></button>
                    <button type="button" className="tester-pack-button-danger tester-pack-icon-button" aria-label={`Remove ${name} from pack`} title={`Remove ${name} from pack`} onClick={() => onChange({ members: draft.members.filter((_, position) => position !== index) })}><Trash2 size={16} aria-hidden="true" /></button>
                  </div></td>
                </tr>
              })}</tbody>
            </table>
          </div> : <div className="admin-state"><p className="font-semibold text-burgundy">No testers assigned</p><p className="mt-1">Search and select a canonical 5 ml tester, then choose Add Tester.</p></div>}
        </fieldset>
        <p className="tester-pack-help tester-pack-membership-note">Reference prices come from the database. {fixed ? 'Fixed packs use their independent pack price; all listed components are required.' : 'Configurable pack pricing depends on selected tester quantities at checkout.'}</p>
      </EditorSection>

      <EditorSection id="pack-publication" number="06" title="Publication Settings"
        description="Control catalogue visibility separately from purchasing availability.">
        <fieldset disabled={disabled} className="tester-pack-fields">
          <legend className="sr-only">Publication fields</legend>
          <label className="admin-field">Publication status<select value={draft.status} onChange={event => onChange({ status: event.target.value })}>{['Draft', 'Published', 'Unpublished', 'Archived'].map(status => <option key={status}>{status}</option>)}</select></label>
          <p className="tester-pack-note">Publishing a pack does not enable ordering or override manual availability and component stock restrictions.</p>
        </fieldset>
      </EditorSection>
    </div>

    <footer className="tester-pack-editor__footer">
      {error && <p role="alert" className="admin-error tester-pack-field-wide">{error}</p>}
      <div className="tester-pack-editor__footer-info">
        <p>{draft.members.length} assigned · {activeCount} active · {fixed ? 'Fixed pack' : 'Configurable pack'}</p>
        {draft.id && <small>Catalog revision {draft.catalogRevision} · Definition revision {draft.definitionRevision}. Stale edits require reopening.</small>}
        {(busy || mediaBusy || videoBusy) && <p role="status">{operation === 'saving' ? 'Saving pack and attaching media…' : operation === 'closing' ? 'Closing editor…' : mediaBusy ? 'Uploading images…' : videoBusy ? 'Updating product video…' : 'Updating pack…'}</p>}
      </div>
      <div className="tester-pack-editor__footer-actions">
        <button disabled={busy || mediaBusy || videoBusy} type="button" onClick={onCancel} className="admin-button-secondary tester-pack-button"><X size={16} aria-hidden="true" />Cancel</button>
        {manage && <button disabled={busy || mediaBusy || videoBusy} className="admin-button-primary tester-pack-button" type="submit">{operation === 'saving' ? <Loader2 className="animate-spin" size={16} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}{operation === 'saving' ? 'Saving…' : draft.id ? 'Save Changes' : 'Create Pack'}</button>}
      </div>
    </footer>
  </form>
}

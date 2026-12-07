import { useEffect, useId, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { Button } from '../components/common/Button'
import { adminProductsApi, productErrorMessage } from '../services/adminProductsApi'
import type { AdminProduct } from '../services/adminProductsApi'
import { applyFragranceCopy, eligibleFragrance, fragranceCopyFields, fragranceSourceLabel, planFragranceCopy } from '../services/fragranceCopyContract'

export function AdminFragranceCopy({ form, setForm }: {
  form: Record<string, unknown>
  setForm: Dispatch<SetStateAction<Record<string, unknown> & { id?: string }>>
}) {
  const id = useId()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [results, setResults] = useState<AdminProduct[]>([])
  const [pages, setPages] = useState(0)
  const [source, setSource] = useState<AdminProduct | null>(null)
  const [selected, setSelected] = useState<string[]>(fragranceCopyFields.filter(field => field.defaultSelected).map(field => field.path))
  const [linkTester, setLinkTester] = useState(false)
  const [loading, setLoading] = useState(true)
  const [copying, setCopying] = useState(false)
  const [error, setError] = useState('')
  const [listError, setListError] = useState('')
  const [message, setMessage] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const [retry, setRetry] = useState(0)
  const currentForm = useRef(form)
  currentForm.current = form
  const copyRequest = useRef<AbortController | null>(null)
  useEffect(() => () => copyRequest.current?.abort(), [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setListError('')
    const timer = window.setTimeout(() => {
      adminProductsApi.list({ page, pageSize: 25, search, status: 'All' }, { signal: controller.signal })
        .then(result => {
          if (controller.signal.aborted) return
          setResults(result.items.filter(eligibleFragrance))
          setPages(result.totalPages)
        })
        .catch(err => { if (!controller.signal.aborted) { setResults([]); setListError(productErrorMessage(err)) } })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 300)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [search, page, retry])

  const copy = async () => {
    if (!source || copying) return
    setCopying(true)
    setError('')
    setMessage('')
    setWarnings([])
    const controller = new AbortController()
    copyRequest.current = controller
    try {
      const detail = await adminProductsApi.get(source.id, { signal: controller.signal })
      if (controller.signal.aborted) return
      if (detail.id !== source.id) throw new Error('The source response did not match the selected fragrance. Select it again.')
      const plan = planFragranceCopy(detail, currentForm.current, selected, linkTester)
      setWarnings(plan.warnings)
      if (plan.overwrites.length && !window.confirm(`Replace existing values in: ${plan.overwrites.join(', ')}?\n\nOnly the selected, compatible fields will be copied. Cancel keeps all form values unchanged.`)) return
      if (!plan.values.length && !plan.sourceProductId) { setMessage('No changes: selected source fields are empty, unchanged or incompatible.'); return }
      setForm(current => applyFragranceCopy(current, plan))
      setMessage('Selected fragrance details copied. Review and edit before saving.')
    } catch (err) {
      if (!controller.signal.aborted) setError(productErrorMessage(err))
    } finally {
      if (!controller.signal.aborted) setCopying(false)
    }
  }

  const options = source && !results.some(item => item.id === source.id) ? [source, ...results] : results
  const control = 'h-11 w-full min-w-0 rounded-lg border border-champagne/35 bg-marble px-3 text-sm outline-none focus:border-burgundy focus-visible:ring-2 focus-visible:ring-burgundy/35'
  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border border-champagne/35 bg-ivory p-4 shadow-sm" disabled={copying}>
      <legend className="px-2 font-serif text-lg font-bold text-burgundy">Copy Fragrance Details</legend>
      <p className="text-sm text-brownroyal/75">Copy once from an existing fragrance, then review and edit. Later source changes will not update this product.</p>
      <div className="grid min-w-0 gap-3 md:grid-cols-2">
        <label className="min-w-0" htmlFor={`${id}-search`}>
          <span className="mb-1 block text-sm font-bold text-brownroyal">Search fragrances by name or SKU</span>
          <input className={control} id={`${id}-search`} maxLength={120} type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }} />
        </label>
        <label className="min-w-0" htmlFor={`${id}-source`}>
          <span className="mb-1 block text-sm font-bold text-brownroyal">Source fragrance</span>
          <select className={control} id={`${id}-source`} value={source?.id ?? ''} disabled={loading || Boolean(listError)} onChange={event => {
            setSource(options.find(item => item.id === event.target.value) ?? null)
            setLinkTester(false); setMessage(''); setError(''); setWarnings([])
          }}>
            <option value="">Select a fragrance</option>
            {options.map(item => <option key={item.id} value={item.id}>{fragranceSourceLabel(item)}</option>)}
          </select>
        </label>
      </div>
      <div aria-live="polite" className="text-xs text-brownroyal/75">
        {loading ? <p>Loading fragrances…</p> : listError ? <p role="alert">{listError} <button className="font-bold underline" type="button" onClick={() => setRetry(value => value + 1)}>Retry search</button></p> : !results.length ? <p>No matching fragrances on this page.</p> : null}
        {!loading && pages > 1 && <div className="flex flex-wrap items-center gap-3">
          <button className="min-h-11 font-semibold underline disabled:opacity-40" type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous fragrances</button>
          <span>Page {page} of {pages}</span>
          <button className="min-h-11 font-semibold underline disabled:opacity-40" type="button" disabled={page >= pages} onClick={() => setPage(value => value + 1)}>Next fragrances</button>
        </div>}
      </div>
      {source && <p className="break-words text-xs text-brownroyal/75">Selected: {fragranceSourceLabel(source)}</p>}
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-bold text-brownroyal">Copy selected fields</legend>
        <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {fragranceCopyFields.map(field => <label className="flex min-h-9 min-w-0 items-center gap-2 text-sm text-brownroyal" key={field.path}>
            <input type="checkbox" checked={selected.includes(field.path)} onChange={event => setSelected(current => event.target.checked ? [...current, field.path] : current.filter(path => path !== field.path))} />
            <span>{field.label}{!field.defaultSelected && <span className="text-xs text-brownroyal/65"> (review required)</span>}</span>
          </label>)}
        </div>
      </fieldset>
      <p className="text-xs text-brownroyal/75">Descriptions, longevity and concentration can differ by format or formulation, especially for Attar. Select these only after review. Empty or incompatible source fields will be skipped.</p>
      {form.commerceKind === 'tester' && <div className="space-y-2 text-sm text-brownroyal">
        {form.sourceProductId ? <div className="space-y-1">
          <p className="break-all">Existing tester source: {String(form.sourceProductId)}. Copying preserves this relationship.</p>
          <button className="min-h-9 font-semibold underline" type="button" onClick={() => { setForm(current => ({ ...current, sourceProductId: null })); setLinkTester(false); setMessage('') }}>Clear tester source link</button>
        </div> : source?.commerceKind === 'standard' ? <label className="flex items-start gap-2">
          <input type="checkbox" checked={linkTester} onChange={event => setLinkTester(event.target.checked)} />
          <span>Link this tester to the selected original fragrance (same formulation confirmed).</span>
        </label> : <p>A tester can link only to an original perfume or Attar. Copying from a tester will not create a link.</p>}
      </div>}
      <Button className="w-full sm:w-auto" disabled={!source || !selected.length || copying} onClick={() => void copy()}>{copying ? 'Copying…' : 'Copy Selected Details'}</Button>
      {error && <p className="text-sm font-semibold text-burgundy" role="alert">{error}</p>}
      {warnings.length > 0 && <ul className="list-inside list-disc space-y-1 text-sm text-burgundy" role="status">{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      {message && <p className="text-sm font-semibold text-burgundy" role="status">{message}</p>}
    </fieldset>
  )
}

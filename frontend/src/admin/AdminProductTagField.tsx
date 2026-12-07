import { useId, useState } from 'react'

const MAX_ITEM_LENGTH = 30
const MAX_ITEMS = 30 // Existing product API limit.

export function AdminProductTagField({ label, value, presets, onChange }: {
  label: string
  value: unknown
  presets: string[]
  onChange: (next: string[]) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const selected = Array.isArray(value) ? value.map(String) : []
  const length = Array.from(draft.trim()).length
  const legacyLong = selected.some(item => Array.from(item).length > MAX_ITEM_LENGTH)

  const add = (raw: string, custom = false) => {
    const item = raw.trim()
    let problem = ''
    if (!item) problem = `Enter one ${label.toLowerCase()} value before adding it.`
    else if (item.includes(',')) problem = 'Add one value at a time without commas.'
    else if (Array.from(item).length > MAX_ITEM_LENGTH) problem = `Each ${label.toLowerCase()} value must be 30 characters or fewer.`
    else if (selected.some(existing => existing.trim().toLowerCase() === item.toLowerCase())) problem = `${item} is already selected.`
    else if (selected.length >= MAX_ITEMS) problem = `A maximum of ${MAX_ITEMS} values is supported.`
    if (problem) { setError(problem); return }
    onChange([...selected, item])
    if (custom) setDraft('')
    setError('')
  }

  const remove = (index: number) => {
    onChange(selected.filter((_, current) => current !== index))
    setError('')
  }

  return (
    <div aria-labelledby={`${id}-label`} className="min-w-0 space-y-2" role="group">
      <span className="block text-sm font-bold text-brownroyal" id={`${id}-label`}>{label}</span>
      {selected.length > 0 && (
        <div aria-label={`Selected ${label.toLowerCase()} values`} className="flex min-w-0 flex-wrap gap-2" role="list">
          {selected.map((item, index) => (
            <span className="flex max-w-full min-w-0 items-start gap-1 rounded-lg border border-champagne/40 bg-marble px-2.5 py-1 text-sm text-brownroyal" key={`${item}-${index}`} role="listitem">
              <span className="min-w-0 [overflow-wrap:anywhere]">{item}</span>
              <button aria-label={`Remove ${item} from ${label}`} className="shrink-0 rounded px-1 text-burgundy hover:bg-champagne/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy" onClick={() => remove(index)} type="button">×</button>
            </span>
          ))}
        </div>
      )}
      {legacyLong && <p className="text-xs text-burgundy" role="status">A saved value exceeds 30 characters. It will be preserved unchanged; remove it if you want to replace it.</p>}
      <div className="flex min-w-0 flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-44" htmlFor={`${id}-custom`}>
          <span className="mb-1 block text-xs font-semibold text-brownroyal">Custom {label.toLowerCase()}</span>
          <input aria-describedby={`${id}-counter${error ? ` ${id}-error` : ''}`} className="h-11 w-full min-w-0 rounded-lg border border-champagne/35 bg-marble px-3 outline-none focus:border-burgundy focus-visible:ring-2 focus-visible:ring-burgundy/35" id={`${id}-custom`} onChange={event => { setDraft(event.target.value); setError('') }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(draft, true) } }} placeholder="Enter one value" value={draft} />
        </label>
        <button className="h-11 shrink-0 rounded-lg border border-champagne/40 bg-ivory px-3 text-sm font-semibold text-burgundy transition hover:bg-champagne/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy" onClick={() => add(draft, true)} type="button">Add Custom</button>
      </div>
      <p className="text-xs text-brownroyal/65" id={`${id}-counter`}>{length}/{MAX_ITEM_LENGTH} characters{length === MAX_ITEM_LENGTH ? ' — limit reached' : length > MAX_ITEM_LENGTH ? ' — over limit; shorten before adding' : ''}</p>
      {error && <p className="text-xs font-semibold text-burgundy" id={`${id}-error`} role="alert">{error}</p>}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 pt-1">
        <span className="text-[11px] font-bold text-brownroyal/60">{label.toLowerCase().includes('note')?'Quick Add Note:':'Quick Add:'}</span>
        {presets.map(item => {
          const active = selected.some(existing => existing.trim().toLowerCase() === item.toLowerCase())
          return <button aria-pressed={active} className={`rounded-full px-2.5 py-1 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy ${active ? 'bg-burgundy text-ivory' : 'bg-champagne/20 text-brownroyal hover:bg-champagne/40'}`} key={item} onClick={() => active ? remove(selected.findIndex(existing => existing.trim().toLowerCase() === item.toLowerCase())) : add(item)} type="button">{active ? `✓ ${item}` : `+ ${item}`}</button>
        })}
      </div>
    </div>
  )
}

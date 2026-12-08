import type { ReactNode } from 'react'

export function AdminPageHeader({ title, description, eyebrow, actions }: { title: string; description?: string; eyebrow?: string; actions?: ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-4">
    <div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9d7937]">{eyebrow ?? 'Administration'}</p>
      <h1 className="mt-1 font-serif text-4xl font-semibold leading-tight text-[#751631]">{title}</h1>
      {description && <p className="mt-1 text-sm text-[#6d625a]">{description}</p>}</div>{actions}
  </div>
}

export function AdminStatusBadge({ value }: { value: string }) {
  const normalized = value.toLowerCase()
  const tone = ['paid', 'published', 'approved', 'active', 'delivered', 'available', 'read'].includes(normalized) ? 'positive'
    : ['pending', 'processing', 'confirmed', 'unpaid', 'draft', 'low stock'].includes(normalized) ? 'warning'
      : ['failed', 'cancelled', 'refunded', 'returned', 'rejected', 'archived', 'unavailable', 'out of stock'].includes(normalized) ? 'negative' : 'neutral'
  return <span className={`admin-badge admin-badge--${tone}`}>{value}</span>
}

export function AdminEmptyState({ title, detail }: { title: string; detail?: string }) {
  return <div className="admin-state"><p className="font-serif text-2xl font-semibold text-[#751631]">{title}</p>{detail && <p className="mt-1">{detail}</p>}</div>
}

export function AdminErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="admin-error flex flex-wrap items-center justify-between gap-3" role="alert"><span>{message}</span>{retry && <button className="admin-button-secondary" onClick={retry} type="button">Retry</button>}</div>
}

export function AdminPagination({ page, pages, total, noun, previous, next, disabled = false }: { page: number; pages: number; total?: number; noun?: string; previous: () => void; next: () => void; disabled?: boolean }) {
  return <div className="admin-pager"><span>{total === undefined ? '' : `${total} ${noun ?? 'records'} · `}Page {page} of {Math.max(1, pages)}</span><div className="flex gap-2"><button disabled={disabled || page <= 1} onClick={previous} type="button">Previous</button><button disabled={disabled || page >= pages} onClick={next} type="button">Next</button></div></div>
}

import { ExternalLink, Eye, FileText, Plus, RefreshCw, RotateCcw, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminBlogsApi, type BlogFilters, type EditorialPage, type EditorialStatus } from '../services/adminBlogsApi'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import './AdminBlogs.css'

const defaults: BlogFilters = { page: 1, pageSize: 20, search: '', status: 'all', author: '', category: '', sort: 'updated_desc' }
const statusText: Record<EditorialStatus, string> = { published: 'Published', draft: 'Draft only', changes: 'Unpublished changes' }
const date = (value: string | null) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Not published'

export function AdminBlogsPage() {
  const { can, identity, refreshSession } = useAdminAuth(), allowed = can('blogs:manage')
  const [filters, setFilters] = useState<BlogFilters>(defaults), [search, setSearch] = useState('')
  const [data, setData] = useState<EditorialPage | null>(null), [error, setError] = useState(''), [denied, setDenied] = useState(false)
  const [loading, setLoading] = useState(true), [revision, setRevision] = useState(0)
  const request = useRef<AbortController | null>(null), sequence = useRef(0), lastRefresh = useRef(-Infinity)
  const filterKey = JSON.stringify(filters)
  useEffect(() => { setData(null); setError(''); setDenied(false) }, [identity?.id])
  useEffect(() => {
    if (!allowed || denied) return
    const controller = new AbortController(), currentSequence = ++sequence.current
    request.current = controller; lastRefresh.current = performance.now(); setLoading(true)
    const current = () => !controller.signal.aborted && currentSequence === sequence.current
    void adminBlogsApi.list(JSON.parse(filterKey) as BlogFilters, controller.signal).then(result => {
      if (!current()) return
      const lastPage = Math.max(1, result.pagination.totalPages)
      if (result.pagination.page > lastPage) setFilters(previous => ({ ...previous, page: lastPage }))
      else { setData(result); setError('') }
    }).catch(cause => {
      if (!current()) return
      if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) {
        setData(null); setDenied(true); void refreshSession().catch(() => {})
        setError(cause.status === 401 ? 'Your session expired. Please sign in again.' : 'You do not have permission to read editorial content.')
      } else setError(cause instanceof Error ? cause.message : 'Sanity editorial reads are temporarily unavailable.')
    }).finally(() => { if (current()) { request.current = null; setLoading(false) } })
    return () => { controller.abort(); if (request.current === controller) request.current = null }
  }, [allowed, denied, identity?.id, filterKey, revision, refreshSession])
  const refresh = useCallback(() => {
    if (document.visibilityState !== 'visible' || request.current || performance.now() - lastRefresh.current < 15000) return
    lastRefresh.current = performance.now(); setRevision(value => value + 1)
  }, [])
  useEffect(() => {
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh])
  const filter = (patch: Partial<BlogFilters>) => setFilters(previous => ({ ...previous, ...patch, page: 1 }))
  if (!allowed || denied) return <p role="alert">{error || 'You do not have permission to read editorial content.'}</p>
  return <section className="blogs-module space-y-5">
    <AdminPageHeader eyebrow="Sanity editorial CMS" title="Blogs & Scent Journal" description="Manage article visibility in Sanity Studio. Editorial content and publishing remain in the existing CMS." actions={<div className="blogs-actions">
      {data && <><a href={data.studio.baseUrl} target="_blank" rel="noopener noreferrer" className="admin-button-secondary"><ExternalLink size={15} aria-hidden="true"/>Open Sanity Studio</a><a href={data.studio.createUrl} target="_blank" rel="noopener noreferrer" className="admin-button-primary"><Plus size={15} aria-hidden="true"/>Create Blog</a></>}
    </div>}/>
    <div className="blogs-summary" aria-label="All article statistics">{([
      ['Total Articles', data?.summary.total, 'Unique articles · all filters'],
      ['Published Articles', data?.summary.published, 'Includes articles with unpublished changes'],
      ['Drafts', data?.summary.drafts, 'Draft-only articles · not publicly visible'],
      ['Unpublished Changes', data?.summary.unpublishedChanges, 'Published articles with a newer draft'],
    ] as const).map(([title, value, help]) => <div className="admin-panel" key={title}><p>{title}</p><strong>{value ?? '—'}</strong><small>{help}</small></div>)}</div>
    <div className="admin-panel blogs-connection" role="status"><span className={`blogs-connection-dot ${error ? 'is-error' : data ? 'is-connected' : ''}`} aria-hidden="true"/><div><strong>{error ? 'Sanity connection could not be confirmed' : data ? 'Sanity connected · authenticated read' : 'Checking Sanity connection…'}</strong>{data && <small>{data.connection.projectId} / {data.connection.dataset} · Last successful check {date(data.connection.checkedAt)} · Asia/Karachi{error ? ' · Showing previously loaded records' : ''}</small>}</div><button className="admin-button-secondary" disabled={loading} onClick={() => setRevision(value => value + 1)} type="button"><RefreshCw size={15} aria-hidden="true"/>Refresh</button></div>
    <form className="admin-panel blogs-filters" onSubmit={event => { event.preventDefault(); filter({ search: search.trim() }) }}>
      <div className="blogs-search"><label className="admin-field">Search article title<span className="admin-search"><Search size={16} aria-hidden="true"/><input type="search" value={search} maxLength={120} placeholder="Article title" onChange={event => setSearch(event.target.value)}/></span></label><button type="submit" className="admin-button-secondary">Search</button></div>
      <label className="admin-field">Publication status<select value={filters.status} onChange={event => filter({ status: event.target.value as BlogFilters['status'] })}><option value="all">All publication states</option><option value="published">Published only</option><option value="draft">Draft only</option><option value="changes">Unpublished changes</option></select></label>
      <label className="admin-field">Author<select value={filters.author} onChange={event => filter({ author: event.target.value })}><option value="">All authors</option>{data?.facets.authors.map(author => <option key={author.id} value={author.id}>{author.name}</option>)}</select></label>
      <label className="admin-field">Category<select value={filters.category} onChange={event => filter({ category: event.target.value })}><option value="">All categories</option>{data?.facets.categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label className="admin-field">Sort articles<select value={filters.sort} onChange={event => filter({ sort: event.target.value as BlogFilters['sort'] })}><option value="updated_desc">Recently updated</option><option value="updated_asc">Oldest update first</option><option value="published_desc">Recently published</option><option value="title_asc">Title A–Z</option><option value="title_desc">Title Z–A</option></select></label>
      <label className="admin-field">Articles per page<select value={filters.pageSize} onChange={event => filter({ pageSize: Number(event.target.value) })}>{[10, 20, 50].map(size => <option key={size}>{size}</option>)}</select></label>
      <button type="button" className="admin-button-secondary" onClick={() => { setSearch(''); setFilters({ ...defaults }) }}><RotateCcw size={15} aria-hidden="true"/>Reset Filters</button>
    </form>
    {error && <AdminErrorState message={error} retry={() => setRevision(value => value + 1)}/>}
    <p className="blogs-refresh" role="status">{loading && data ? 'Updating articles in the background…' : '\u00a0'}</p>
    <div className="admin-panel blogs-list" aria-busy={loading}>{loading && !data ? <p className="admin-state" role="status">Loading articles…</p> : data?.items.length ? <table className="blogs-table"><thead><tr><th scope="col">Article</th><th scope="col">Author & category</th><th scope="col">Publication</th><th scope="col">Published · Karachi</th><th scope="col">Updated · Karachi</th><th scope="col">Actions</th></tr></thead><tbody>{data.items.map(article => <tr key={article.id}>
      <td data-label="Article"><div className="blogs-article"><div className="blogs-thumbnail">{article.imageUrl ? <img src={article.imageUrl} alt={article.imageAlt} loading="lazy"/> : <FileText size={22} aria-label="No article image"/>}</div><div><strong>{article.title}</strong><small>{article.slug ? `/${article.slug}` : 'Slug not yet set'}</small></div></div></td>
      <td data-label="Author & category"><strong>{article.author || 'Author not assigned'}</strong><small>{article.category || 'Category not assigned'}</small></td>
      <td data-label="Publication"><AdminStatusBadge value={statusText[article.status]}/>{article.status === 'changes' && <small>Published version remains public</small>}</td>
      <td data-label="Published"><time dateTime={article.publishedAt || undefined}>{date(article.publishedAt)}</time></td><td data-label="Updated"><time dateTime={article.updatedAt || undefined}>{article.updatedAt ? date(article.updatedAt) : 'Not available'}</time></td>
      <td data-label="Actions"><div className="blogs-actions">{article.viewPath ? <a href={article.viewPath} target="_blank" rel="noopener noreferrer" className="admin-button-secondary"><Eye size={14} aria-hidden="true"/>View Article</a> : <span className="blogs-note">Publish in Studio to view publicly</span>}<a href={article.editUrl} target="_blank" rel="noopener noreferrer" className="admin-button-secondary"><ExternalLink size={14} aria-hidden="true"/>Edit in Sanity</a></div></td>
    </tr>)}</tbody></table> : !error && <AdminEmptyState title={data?.summary.total === 0 ? 'No articles in Sanity yet' : 'No articles match these filters'} detail={data?.summary.total === 0 ? 'Create editorial content in the existing Sanity Studio.' : 'Adjust your filters or choose Reset Filters.'}/>}</div>
    <AdminPagination page={filters.page} pages={data?.pagination.totalPages ?? 0} total={data?.pagination.total} noun={data?.pagination.total === 1 ? 'article' : 'articles'} disabled={!data || loading} previous={() => setFilters(previous => ({ ...previous, page: previous.page - 1 }))} next={() => setFilters(previous => ({ ...previous, page: previous.page + 1 }))}/>
    <p className="blogs-note">Native Sanity publication is authoritative. Draft content is visible only to authorized administrators here; public pages always use the published version. Studio requires its own Sanity sign-in and editorial permissions.</p>
  </section>
}

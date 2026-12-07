import { ArrowDownToLine, ArrowLeft, ArrowRight, RefreshCw, RotateCcw, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminReportsApi, type AdminReport, type InventoryFilters, type InventoryPage, type ReportPeriod } from '../services/adminReportsApi'
import { downloadReportCsv, inventoryCsv, reportCsv, type ReportExport } from '../services/adminReportCsv'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminDashboardTrend } from './AdminDashboardTrend'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import './AdminCollections.css'
import './AdminDashboardPage.css'
import './AdminReports.css'

const tabs = [['overview','Overview'],['orders','Orders & Sales'],['products','Products & Inventory'],['customers','Customers & Coupons']] as const
const money = (value: number) => new Intl.NumberFormat('en-PK',{style:'currency',currency:'PKR',maximumFractionDigits:2}).format(value)
const date = (value: string) => new Date(value).toLocaleString('en-PK',{timeZone:'Asia/Karachi',dateStyle:'medium',timeStyle:'short'})
const unavailable = (code?: string | null) => code === 'REPORT_LIMIT_EXCEEDED' ? 'This section exceeds the 10,000-record safety limit. No partial totals are shown.' : 'This section is unavailable. Retry to load a complete snapshot.'
const financialBasis = 'Eligible = excludes Cancelled, Returned and Refunded orders and payment-status Refunded orders. Pending/unpaid orders remain eligible. Paid value uses payment status, not reconciled cash receipts.'
function failure(cause: unknown) {
  if(cause instanceof AdminAuthError && cause.status === 401)return 'Your session expired. Please sign in again.'
  if(cause instanceof AdminAuthError && cause.status === 403)return 'You do not have permission to read this reporting data.'
  return cause instanceof Error ? cause.message : 'Reporting data is unavailable. Please retry.'
}
export function AdminReportsWorkspace() {
  const {can,identity,refreshSession}=useAdminAuth(),allowed=can('orders.read'),inventoryAllowed=can('products.read')
  const [tab,setTab]=useState<ReportExport>('overview'),[period,setPeriod]=useState<ReportPeriod>('monthly'),[offset,setOffset]=useState(0)
  const [draftFrom,setDraftFrom]=useState(''),[draftTo,setDraftTo]=useState(''),[custom,setCustom]=useState<{from:string;to:string}|null>(null)
  const [report,setReport]=useState<AdminReport|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[denied,setDenied]=useState(false),[revision,setRevision]=useState(0),[loadedAt,setLoadedAt]=useState('')
  const request=useRef<AbortController|null>(null),sequence=useRef(0),lastRefresh=useRef(-Infinity)
  const fail=useCallback((cause:unknown)=>{
    if(cause instanceof AdminAuthError && [401,403].includes(cause.status)){
      request.current?.abort();setDenied(true);setReport(null);void refreshSession().catch(()=>{})
    }
    if(cause instanceof AdminAuthError && cause.code==='REPORT_DATA_INVALID'){setReport(null);setDenied(true)}
    setError(failure(cause))
  },[refreshSession])
  useEffect(()=>{setReport(null);setDenied(false);setError('');setLoadedAt('')},[identity?.id])
  const inputKey=JSON.stringify({period,offset,...(period==='custom'?custom??{}:{})})
  useEffect(()=>{
    if(!allowed||denied||(period==='custom'&&!custom))return
    const controller=new AbortController(),currentSequence=++sequence.current
    request.current=controller;lastRefresh.current=performance.now();setLoading(true);setError('')
    const current=()=>!controller.signal.aborted&&currentSequence===sequence.current
    void adminReportsApi.get(JSON.parse(inputKey),controller.signal).then(value=>{if(current()){setReport(value);setLoadedAt(new Date().toISOString())}})
      .catch(cause=>{if(current())fail(cause)}).finally(()=>{if(current()){request.current=null;setLoading(false)}})
    return()=>{controller.abort();if(request.current===controller)request.current=null}
  },[allowed,denied,identity?.id,inputKey,period,custom,revision,fail])
  const refresh=useCallback(()=>{
    if(document.visibilityState!=='visible'||request.current||performance.now()-lastRefresh.current<1000)return
    lastRefresh.current=performance.now();setRevision(value=>value+1)
  },[])
  useEffect(()=>{
    const timer=window.setInterval(refresh,30000)
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh)
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[refresh])
  const matches=Boolean(report&&report.period.kind===period&&report.period.offset===offset&&(period!=='custom'||custom&&report.period.from===custom.from&&report.period.to===custom.to))
  const exportCurrent=()=>{
    if(!report||!matches||loading)return
    try{downloadReportCsv(reportCsv(report,tab),`royal-fusion-${tab}-${report.period.from}-${report.period.to}.csv`)}catch(cause){setError(failure(cause))}
  }
  if(!allowed||denied)return <AdminErrorState message={error||'Operational reporting requires permission to read orders.'}/>
  const s=report?.selected
  return <section className="reports-workspace space-y-5">
    <AdminPageHeader title="Reports & Analytics" eyebrow="Business reporting" description="Recorded orders, historical purchased lines and live physical inventory." actions={<button className="admin-button-secondary collection-button" type="button" disabled={loading} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={15} aria-hidden="true"/>Refresh</button>}/>
    <section className="admin-panel reports-period" aria-label="Reporting period">
      <div className="reports-period-buttons" role="group" aria-label="Period">{(['weekly','monthly','yearly','custom'] as const).map(kind=><button type="button" aria-pressed={period===kind} key={kind} onClick={()=>{if(kind!==period){setPeriod(kind);setOffset(0)}}}>{kind}</button>)}</div>
      {period!=='custom'?<div className="reports-navigation"><button type="button" className="admin-button-secondary collection-icon-button" aria-label="Previous period" disabled={offset<=-120} onClick={()=>setOffset(v=>Math.max(-120,v-1))}><ArrowLeft size={16}/></button><span>{offset===0?'Current calendar period':`${Math.abs(offset)} period${offset===-1?'':'s'} ago`}</span><button type="button" className="admin-button-secondary collection-icon-button" aria-label="Next period" disabled={offset===0} onClick={()=>setOffset(v=>Math.min(0,v+1))}><ArrowRight size={16}/></button></div>:<form className="reports-range" onSubmit={event=>{event.preventDefault();const values=new FormData(event.currentTarget),from=String(values.get('from')??''),to=String(values.get('to')??'');if(from&&to&&from<=to){setDraftFrom(from);setDraftTo(to);setCustom({from,to})}}}><label className="admin-field">From<input type="date" name="from" required value={draftFrom} max={draftTo||undefined} onInput={e=>setDraftFrom(e.currentTarget.value)} onChange={e=>setDraftFrom(e.target.value)}/></label><label className="admin-field">To<input type="date" name="to" required value={draftTo} min={draftFrom||undefined} onInput={e=>setDraftTo(e.currentTarget.value)} onChange={e=>setDraftTo(e.target.value)}/></label><button type="submit" className="admin-button-primary collection-button">Apply range</button></form>}
      <p className="collection-help">Asia/Karachi calendar dates · Monday–Sunday weeks · custom ranges up to 366 days.</p>
    </section>
    <div className="reports-tabs" role="tablist" aria-label="Report sections">{tabs.map(([key,label],index)=><button key={key} type="button" role="tab" id={`reports-tab-${key}`} aria-controls={`reports-panel-${key}`} aria-selected={tab===key} tabIndex={tab===key?0:-1} onClick={()=>setTab(key)} onKeyDown={event=>{let next=index;if(event.key==='ArrowRight')next=(index+1)%tabs.length;else if(event.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;event.preventDefault();setTab(tabs[next][0]);document.getElementById(`reports-tab-${tabs[next][0]}`)?.focus()}}>{label}</button>)}</div>
    <div className="reports-scope"><div><strong>{report?`${report.period.from} – ${report.period.to} · selected-period snapshot`:'Select a reporting period'}</strong><p className="collection-help">{report?`Last loaded ${date(loadedAt)}${!matches?' · previous result retained while a different period is requested':''}`:'No figures are shown until a complete authorized report loads.'}</p></div><button className="admin-button-secondary collection-button" type="button" disabled={!report||!matches||loading||tab==='products'&&Boolean(report.topProductsError)} onClick={exportCurrent}><ArrowDownToLine size={15} aria-hidden="true"/>Export {tab==='products'?'Top 10 Products':tabs.find(([key])=>key===tab)?.[1]} CSV</button></div>
    <p className="reports-refresh collection-help" role="status">{loading&&report?'Refreshing report in the background…':'\u00a0'}</p>
    {error&&<AdminErrorState message={error} retry={()=>setRevision(v=>v+1)}/>}
    {loading&&!report&&<p className="admin-state" role="status">Loading authorized reporting data…</p>}
    {period==='custom'&&!custom&&<AdminEmptyState title="Choose a custom date range" detail="Apply both dates to load the selected-period report."/>}
    {report&&s&&<>
      <Panel id="overview" active={tab==='overview'}><div className="reports-metrics"><Metric title="Recorded orders" value={s.orders} help={`${s.activeOrders} eligible orders · selected period`}/><Metric title="Eligible order value" value={money(s.orderValue)} help="Includes eligible shipping; deducts recorded discounts"/><Metric title="Paid order value" value={money(s.paidOrderValue)} help="Eligible orders marked Paid · not cash receipts"/><Metric title="Average Order Value" value={s.averageOrderValue===null?'N/A':money(s.averageOrderValue)} help="Eligible final value ÷ eligible order count"/></div>
        <Card title="Current calendar order value" help="Current week/month/year; independent of the selected period"><div className="reports-calendar">{(['weekly','monthly','yearly'] as const).map(kind=>{const value=report.summaries[kind];return <div key={kind}><h3>{kind} Order Value</h3>{value?<><strong>{money(value.orderValue)}</strong><p>{value.orders} recorded {value.orders===1?'order':'orders'} · {money(value.paidOrderValue)} eligible paid value</p></>:<p role="status">{unavailable(report.summaryErrors[kind])}</p>}</div>})}</div></Card>
        <div className="reports-metrics"><Metric title="All recorded orders" value={report.totals.totalOrders} help="All time · not selected-period only"/><Metric title="Pending backlog" value={report.totals.pendingOrders} help="Current status · all-time orders"/><Metric title="Positive low stock" value={report.inventory?.lowStock??'—'} help="Live active physical variants at 1–5 units"/><Metric title="Out of stock" value={report.inventory?.outOfStock??'—'} help={report.inventoryError?unavailable(report.inventoryError):inventoryAllowed?'Live active physical variants at zero units':'Product-read permission required'}/></div>
        <Card title="Eligible order-value trend" help="Selected period · order creation date · PKR"><div className="admin-dashboard"><AdminDashboardTrend rows={s.trend}/></div></Card>
        <Card title="Recent recorded orders" help="Latest six from the selected period; includes excluded statuses">{report.recentOrders.length?<table className="reports-table"><thead><tr><th>Order</th><th>Created · Karachi</th><th>Status</th><th className="reports-numeric">Saved total</th></tr></thead><tbody>{report.recentOrders.map(row=><tr key={row.id}><td data-label="Order"><Link to={`/admin/orders/${row.id}`}>{row.orderNumber}</Link></td><td data-label="Created">{date(row.createdAt)}</td><td data-label="Status"><AdminStatusBadge value={row.status}/><small>{row.paymentStatus}</small></td><td data-label="Saved total" className="reports-numeric">{money(row.total)}</td></tr>)}</tbody></table>:<AdminEmptyState title="No recorded orders in this period"/>}</Card>
      </Panel>
      <Panel id="orders" active={tab==='orders'}><Card title="Historical order amounts" help="Amounts from saved eligible orders; no live repricing"><div className="reports-financial"><Metric title="All recorded final order value" value={money(s.recordedOrderValue)} help="Includes excluded orders; shown for context"/><Metric title="Eligible merchandise subtotal" value={money(s.merchandiseSubtotal)}/><Metric title="Eligible recorded discounts" value={money(s.discounts)}/><Metric title="Eligible shipping" value={money(s.shipping)}/><Metric title="Eligible final order value" value={money(s.orderValue)} help="Subtotal − discount + shipping"/><Metric title="Eligible paid order value" value={money(s.paidOrderValue)} help="Attributed to order creation, not payment date"/></div><p className="collection-help">{financialBasis}</p></Card>
        <Card title="Payment methods" help="Counts cover all recorded orders; monetary totals cover eligible orders only">{s.paymentMethods.length?<table className="reports-table"><thead><tr><th>Method</th><th className="reports-numeric">Recorded orders</th><th className="reports-numeric">Eligible orders</th><th className="reports-numeric">Eligible value</th><th className="reports-numeric">Eligible paid orders</th><th className="reports-numeric">Eligible paid value</th></tr></thead><tbody>{s.paymentMethods.map(row=><tr key={row.method}><td data-label="Method">{row.method}</td><td data-label="Recorded orders" className="reports-numeric">{row.orders}</td><td data-label="Eligible orders" className="reports-numeric">{row.eligibleOrders}</td><td data-label="Eligible value" className="reports-numeric">{money(row.orderValue)}</td><td data-label="Eligible paid orders" className="reports-numeric">{row.paidOrders}</td><td data-label="Eligible paid value" className="reports-numeric">{money(row.paidOrderValue)}</td></tr>)}</tbody></table>:<AdminEmptyState title="No payment-method activity in this period"/>}</Card>
        <Card title="Recorded order statuses" help="Mutually exclusive order statuses; all recorded orders in the selected period"><div className="reports-statuses">{s.statusBreakdown.map(row=><div key={row.status}><AdminStatusBadge value={row.status}/><strong>{row.orders}</strong></div>)}</div></Card>
      </Panel>
      <Panel id="products" active={tab==='products'}><Card title="Top 10 products & packs" help="Units ordered · eligible frozen purchased-line snapshots">{report.topProductsError?<AdminErrorState message={unavailable(report.topProductsError)}/>:report.topProducts.length?<table className="reports-table"><thead><tr><th>Historical product or pack</th><th>Type</th><th className="reports-numeric">Units Ordered</th><th className="reports-numeric">Recorded line value</th></tr></thead><tbody>{report.topProducts.map(row=><tr key={row.key}><td data-label="Historical product or pack">{row.name}</td><td data-label="Type">{row.kind.replaceAll('_',' ')}</td><td data-label="Units Ordered" className="reports-numeric">{row.units}</td><td data-label="Recorded line value" className="reports-numeric">{money(row.orderValue)}</td></tr>)}</tbody></table>:<AdminEmptyState title="No eligible product lines in this period"/>}<p className="collection-help">Top ten only, not a complete product report. Values exclude shipping and precede order-level discount allocation. No discount allocation is invented. Tester-pack parent lines count once; component monetary values are excluded.</p></Card>
        <InventoryAlerts active={tab==='products'} allowed={inventoryAllowed} identityId={identity?.id} onAuthorizationFailure={fail}/>
      </Panel>
      <Panel id="customers" active={tab==='customers'}><div className="reports-metrics reports-metrics-two"><Metric title="Unique Registered Customers Ordering" value={s.registeredCustomers} help="Distinct linked customer IDs across all recorded orders in the selected period; not all registered accounts"/><Metric title="Guest orders" value={s.guestOrders} help="Order count · not unique guest customers"/></div><Card title="Recorded coupon-associated order discounts" help="Eligible selected-period orders only; not redemption-ledger activity or marketing attribution">{s.coupons.length?<table className="reports-table"><thead><tr><th>Saved coupon code</th><th className="reports-numeric">Eligible orders</th><th className="reports-numeric">Recorded discount</th></tr></thead><tbody>{s.coupons.map(row=><tr key={row.code}><td data-label="Code">{row.code}</td><td data-label="Eligible orders" className="reports-numeric">{row.orders}</td><td data-label="Recorded discount" className="reports-numeric">{money(row.discount)}</td></tr>)}</tbody></table>:<AdminEmptyState title="No eligible coupon-associated orders in this period"/>}<p className="collection-help">Uses saved order coupon codes and discount amounts. Free-shipping benefits and price reductions already reflected in line prices are not reconstructed as extra discounts.</p></Card></Panel>
      <p className="collection-help">{financialBasis} Paid value is attributed to order creation date, not payment date. Live inventory and backlog are separate from period totals. No comparison or growth percentages are available.</p>
    </>}
  </section>
}
function Panel({id,active,children}:{id:ReportExport;active:boolean;children:ReactNode}){return <div className="reports-panel" role="tabpanel" id={`reports-panel-${id}`} aria-labelledby={`reports-tab-${id}`} hidden={!active} tabIndex={0}>{children}</div>}
function Card({title,help,children}:{title:string;help?:string;children:ReactNode}){return <section className="admin-panel reports-card"><header><h2>{title}</h2>{help&&<p className="collection-help">{help}</p>}</header>{children}</section>}
function Metric({title,value,help}:{title:string;value:string|number;help?:string}){return <div className="admin-panel reports-metric"><h3>{title}</h3><strong>{value}</strong>{help&&<p>{help}</p>}</div>}
function InventoryAlerts({active,allowed,identityId,onAuthorizationFailure}:{active:boolean;allowed:boolean;identityId?:string;onAuthorizationFailure:(cause:unknown)=>void}){
  const [filters,setFilters]=useState<InventoryFilters>({page:1,pageSize:20,stock:'all',type:'all'}),[search,setSearch]=useState(''),[data,setData]=useState<InventoryPage|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0),[exporting,setExporting]=useState(false)
  const request=useRef<AbortController|null>(null),sequence=useRef(0),lastRefresh=useRef(-Infinity),mounted=useRef(true),exportRequest=useRef<AbortController|null>(null)
  useEffect(()=>{setData(null);setError('');exportRequest.current?.abort();setExporting(false)},[identityId,allowed])
  const filterKey=JSON.stringify(filters)
  useEffect(()=>{
    if(!allowed||!active)return
    const controller=new AbortController(),currentSequence=++sequence.current;request.current=controller;lastRefresh.current=performance.now();setLoading(true);setError('')
    const current=()=>!controller.signal.aborted&&currentSequence===sequence.current
    void adminReportsApi.inventory(JSON.parse(filterKey),controller.signal).then(value=>{if(current()){const pages=Math.max(1,Math.ceil(value.total/value.pageSize));if(value.page>pages)setFilters(f=>({...f,page:pages}));else setData(value)}}).catch(cause=>{if(current()){setError(failure(cause));if(cause instanceof AdminAuthError&&[401,403].includes(cause.status)){setData(null);onAuthorizationFailure(cause)}}}).finally(()=>{if(current()){setLoading(false);request.current=null}})
    return()=>{controller.abort();if(request.current===controller)request.current=null}
  },[allowed,active,identityId,filterKey,revision,onAuthorizationFailure])
  useEffect(()=>{
    mounted.current=true
    const refresh=()=>{if(active&&allowed&&document.visibilityState==='visible'&&!request.current&&performance.now()-lastRefresh.current>1000){lastRefresh.current=performance.now();setRevision(v=>v+1)}}
    const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh)
    return()=>{mounted.current=false;window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[active,allowed])
  useEffect(()=>()=>exportRequest.current?.abort(),[])
  const patch=(value:Partial<InventoryFilters>)=>setFilters(f=>({...f,...value,page:1}))
  const exportAlerts=async()=>{
    if(exportRequest.current||loading)return
    const controller=new AbortController();exportRequest.current=controller;setExporting(true);setError('')
    try{const complete=await adminReportsApi.inventory(filters,controller.signal,true);if(!controller.signal.aborted&&mounted.current)downloadReportCsv(inventoryCsv(complete,filters),`royal-fusion-inventory-alerts-${complete.asOf.slice(0,10)}.csv`)}
    catch(cause){if(!controller.signal.aborted&&mounted.current){setError(failure(cause));if(cause instanceof AdminAuthError&&[401,403].includes(cause.status))onAuthorizationFailure(cause)}}
    finally{if(exportRequest.current===controller){exportRequest.current=null;if(mounted.current)setExporting(false)}}
  }
  if(!allowed)return <Card title="Live inventory alerts"><p>Product-read permission is required.</p></Card>
  return <Card title="Live physical inventory alerts" help="Active canonical physical variants only, regardless of parent publication/activity. Tester-pack parents excluded; threshold five units.">
    {data&&<p className="collection-help">{data.lowStock} positive low-stock variants · {data.outOfStock} out-of-stock variants · snapshot {date(data.asOf)}. Inventory is independent of the selected reporting period.</p>}
    <form className="reports-inventory-filters" onSubmit={event=>{event.preventDefault();patch({search:search.trim()})}}><label className="admin-field">Search inventory<span className="collection-search admin-search"><Search size={16}/><input type="search" maxLength={120} value={search} placeholder="Product, SKU or size" onChange={e=>setSearch(e.target.value)}/></span></label><label className="admin-field">Stock alert<select value={filters.stock} onChange={e=>patch({stock:e.target.value as InventoryFilters['stock']})}><option value="all">All alerts · 0–5</option><option value="low">Low stock · 1–5</option><option value="out">Out of stock · 0</option></select></label><label className="admin-field">Product type<select value={filters.type} onChange={e=>patch({type:e.target.value as InventoryFilters['type']})}>{['all','Perfume','Attar','Tester'].map(type=><option key={type} value={type}>{type==='all'?'All physical types':type}</option>)}</select></label><label className="admin-field">Rows per page<select value={filters.pageSize} onChange={e=>patch({pageSize:Number(e.target.value)})}>{[20,50,100].map(n=><option key={n}>{n}</option>)}</select></label><div className="reports-filter-actions"><button className="admin-button-primary collection-button" type="submit">Search</button><button type="button" className="admin-button-secondary collection-button" onClick={()=>{setSearch('');setFilters({page:1,pageSize:20,stock:'all',type:'all'})}}><RotateCcw size={14}/>Reset Filters</button></div></form>
    {error&&<AdminErrorState message={error} retry={()=>setRevision(v=>v+1)}/>}
    <p className="reports-refresh collection-help" role="status">{loading?(data?'Refreshing live inventory…':'Loading inventory alerts…'):'\u00a0'}</p>
    {data?.items.length?<table className="reports-table reports-inventory-table"><thead><tr><th>Product & SKU</th><th>Type / Size</th><th>Product visibility</th><th className="reports-numeric">Stock</th></tr></thead><tbody>{data.items.map(row=><tr key={row.id}><td data-label="Product & SKU"><strong>{row.product}</strong><small>{row.sku}</small></td><td data-label="Type / Size">{row.type}<small>{row.variant}</small></td><td data-label="Product visibility"><AdminStatusBadge value={row.productStatus}/><small>Product {row.productActive?'active':'inactive'} · variant active</small></td><td data-label="Stock" className="reports-numeric">{row.stock===0?<strong className="reports-zero">Out of stock · 0</strong>:`${row.stock} units`}</td></tr>)}</tbody></table>:data&&!error&&<AdminEmptyState title={data.count===0?'No active physical inventory alerts':'No inventory alerts match these filters'}/>}
    <AdminPagination page={filters.page} pages={Math.ceil((data?.total??0)/filters.pageSize)} total={data?.total} noun={data?.total===1?'variant':'variants'} disabled={loading||!data} previous={()=>setFilters(f=>({...f,page:f.page-1}))} next={()=>setFilters(f=>({...f,page:f.page+1}))}/>
    <div className="reports-scope"><p className="collection-help">Export includes every row matching the applied search/type/stock filters, across all pages. A fresh bounded snapshot is read; its timestamp and exact count are included. No partial export is allowed.</p><button type="button" className="admin-button-secondary collection-button" disabled={!data||loading||exporting} onClick={()=>void exportAlerts()}><ArrowDownToLine size={15}/>{exporting?'Preparing complete export…':`Export All ${data?.total??0} Matching Alerts`}</button></div>
  </Card>
}

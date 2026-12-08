import {FileSearch,ImageOff,LayoutDashboard,RotateCcw,Save,Share2,ShieldCheck} from 'lucide-react'
import {useEffect,useMemo,useState,useSyncExternalStore} from 'react'
import {useAdminAuth} from './AdminAuthProvider'
import {useSettingsNavigationGuard} from './useSettingsNavigationGuard'
import {AdminPageHeader} from './AdminUi'
import {adminSeoApi,seoPages} from '../services/adminSeoApi'
import {createSeoEditor} from '../services/seoEditorState'
import {fieldLabels,metadataStatus,pageNames,seoFieldErrors,seoOverview,seoPreview,seoTabs,tabFields,technicalReadiness} from '../services/seoWorkspace'
import type {SeoTab} from '../services/seoWorkspace'
import {seoFields} from '../../../shared/seoSettings.js'
import type {SeoDashboard,SeoField,SeoKey,SeoPage,SeoPatch} from '../../../shared/seoSettings.js'
import {useStorefront} from '../storefront/StorefrontProvider'
import {resolveStorefrontSeo} from '../services/storefrontSeo'
import './AdminSettings.css'
import './AdminSeoSettings.css'

const icons={overview:LayoutDashboard,page:FileSearch,social:Share2,technical:ShieldCheck}
export function AdminSeoSettingsPage(){
  const {can,refreshSession,identity}=useAdminAuth(),allowed=can('seo.manage')
  const editor=useMemo(()=>createSeoEditor(()=>{void refreshSession().catch(()=>{})}),[refreshSession,identity?.id,allowed])
  const state=useSyncExternalStore(editor.subscribe,editor.getSnapshot,editor.getSnapshot)
  const [key,setKey]=useState<SeoKey>('home'),[tab,setTab]=useState<SeoTab>('overview'),[device,setDevice]=useState<'desktop'|'mobile'>('desktop')
  const storefront=useStorefront(),current=state.data?.pages.find(p=>p.pageKey===key)
  const changed=editor.hasChanges(),saving=state.saving!==null
  useSettingsNavigationGuard(changed,'You have unsaved SEO changes. Leave this page and discard them?')
  useEffect(()=>{
    editor.setActive(allowed)
    if(!allowed)return
    let last=performance.now()
    void editor.load(adminSeoApi.list)
    const refresh=()=>{if(document.visibilityState!=='visible'||performance.now()-last<15000)return;last=performance.now();void editor.load(adminSeoApi.list)}
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh)
    return()=>{editor.setActive(false);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[allowed,editor])
  if(!allowed)return <div role="alert">You do not have permission to access this module.</div>
  const reload=()=>{if(changed&&!window.confirm('Discard pending SEO edits and reload saved metadata?'))return;void editor.load(adminSeoApi.list,changed)}
  const editTab=tab==='page'||tab==='social'?tab:null,fields=editTab?tabFields[editTab]:[]
  const writable=state.data?.writeAccess.enabled&&!state.blocked&&!state.reconcile[key]
  const locked=saving||!state.data?.writeAccess.enabled||state.blocked
  const fallback=resolveStorefrontSeo(seoPages[key],'',{...storefront,seo:storefront.seo.filter(p=>p.slug!==seoPages[key])},undefined,
    {catalogState:storefront.catalogError?'unavailable':storefront.isLoading?'loading':'ready'})
  const preview=current&&state.data?seoPreview(current,state.dirty[key]??{},fallback,state.data.canonicalOrigin):null
  const errors=preview?seoFieldErrors(key,preview.values,fields):{}
  const tabDirty=editor.hasPageChanges(key,fields)
  const field=(name:SeoField)=>{
    const value=preview!.values[name],id=`seo-${name}`,source=Object.hasOwn(state.dirty[key]??{},name)?'Pending edit':value?'Saved value':'Not set'
    const props={id,'aria-label':fieldLabels[name],'aria-invalid':!!errors[name],'aria-describedby':`${id}-help ${id}-count${errors[name]?` ${id}-error`:''}`,readOnly:locked,maxLength:seoFields[name],value}
    return <div className={`settings-field ${name==='canonicalUrl'?'settings-field-wide':''}`} key={name}>
      <label className="settings-field-heading" htmlFor={id}><span>{fieldLabels[name]}</span><span className={`settings-source ${source==='Pending edit'?'settings-source--unsaved':''}`}>{source}</span></label>
      {name==='description'||name==='ogDescription'?<textarea {...props} rows={3} onChange={e=>editor.change(key,name,e.target.value)}/>:<input {...props} onChange={e=>editor.change(key,name,e.target.value)}/>}
      <span className="settings-counter" id={`${id}-count`}>{value.length} / {seoFields[name]} characters</span>
      <span className="settings-help" id={`${id}-help`}>{name==='canonicalUrl'?`Optional. Leave blank for fallback. Allowed URL: ${preview!.intendedUrl}`:'Plain text. Clearing this field keeps the saved value blank; fallback copy is not submitted.'}</span>
      {errors[name]&&<span className="settings-field-error" id={`${id}-error`}>{errors[name]}</span>}
    </div>
  }
  const openEditor=(page:SeoKey,next:SeoTab)=>{setKey(page);setTab(next);requestAnimationFrame(()=>document.getElementById(`seo-panel-${next}`)?.focus({preventScroll:true}))}
  return <div className="settings-workspace seo-workspace">
    <AdminPageHeader title="SEO Settings" eyebrow="Search & social presence" description="Prepare clear page metadata, review sharing content and understand technical readiness."
      actions={<button type="button" className="admin-button-secondary" disabled={saving||state.loading} onClick={reload}><RotateCcw size={15}/> {state.loading&&state.data?'Refreshing…':'Reload SEO Settings'}</button>}/>
    <div className="settings-capability"><ShieldCheck size={18}/><span>{!state.data?'SEO connection not yet verified':!state.data.writeAccess.enabled?'Read-only — Release 015 unavailable':state.blocked||state.reconcile[key]?'Saving paused — review retained edits':'Guarded SEO adapter ready'}</span><span>{changed?'Unsaved drafts retained':'No pending changes'}</span></div>
    {state.error&&<div role="alert" className="admin-error">{state.error}</div>}{state.status&&<div role="status" className="settings-success">{state.status}</div>}
    <div className="settings-tabs seo-tabs" role="tablist" aria-label="SEO Settings sections">
      {seoTabs.map((item,index)=>{const Icon=icons[item.id],pending=item.id==='page'||item.id==='social'?Object.keys(seoPages).some(k=>editor.hasPageChanges(k as SeoKey,tabFields[item.id as 'page'|'social'])):false
        return <button type="button" key={item.id} id={`seo-tab-${item.id}`} role="tab" aria-selected={tab===item.id} aria-controls={`seo-panel-${item.id}`} aria-label={item.label} aria-description={pending?'Unsaved changes retained':undefined} tabIndex={tab===item.id?0:-1} disabled={saving}
          onClick={()=>setTab(item.id)} onKeyDown={event=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?3:(index+(event.key==='ArrowRight'?1:3))%4;setTab(seoTabs[next].id);document.getElementById(`seo-tab-${seoTabs[next].id}`)?.focus()}}>
          <Icon size={18} aria-hidden="true"/><span>{item.label}</span>{pending&&<span className="settings-dirty-dot" aria-hidden="true"/>}</button>})}
    </div>
    <section id={`seo-panel-${tab}`} role="tabpanel" aria-labelledby={`seo-tab-${tab}`} tabIndex={0}>
      {!state.data||!current||!preview?<div className="admin-state" role="status">{state.loading?'Loading SEO settings…':'SEO settings are unavailable. Reload to view saved metadata.'}</div>:<>
        <div className="settings-tab-heading"><h2>{seoTabs.find(t=>t.id===tab)!.label}</h2><p>{tab==='overview'?'Saved coverage from the loaded snapshot across six static pages. Pending edits are shown separately.':tab==='technical'?'Read-only readiness information. Assessment findings are not live crawler or indexing results.':'Changes stay with this page across tabs. Only fields in this tab are saved or discarded.'}</p></div>
        {tab==='overview'&&<Overview data={state.data} dirty={state.dirty} open={openEditor}/>}
        {editTab&&<>
          <div className="seo-page-context"><label className="admin-field"><span>Storefront page</span><select aria-label="Storefront page" value={key} disabled={saving} onChange={e=>setKey(e.target.value as SeoKey)}>{Object.entries(seoPages).map(([name,path])=><option value={name} key={name}>{pageNames[name as SeoKey]} · {path}{editor.hasPageChanges(name as SeoKey)?' — pending edits':''}</option>)}</select></label><div><strong className="seo-page-name">{pageNames[key]}</strong><code>{current.routePath}</code><span className="settings-source">{metadataStatus(current)}</span></div></div>
          {state.reconcile[key]&&<div className="settings-note">Saving for this page is paused. Retained edits need an explicit reload and review before another save.</div>}
          <form aria-label={`${editTab==='page'?'Page SEO':'Social Sharing'} editor`} noValidate onSubmit={event=>{event.preventDefault();if(!Object.keys(errors).length)void editor.save(adminSeoApi.save,key,fields)}}>
            <div className="seo-editor-layout"><div className="seo-editor-fields"><div className="settings-grid">{fields.map(field)}</div><SavedComparison current={current} fields={fields} dirty={state.dirty[key]??{}}/>
              {editTab==='social'&&<div className="seo-media-details"><h3>Existing image reference</h3><p className="settings-help">Read-only. Image uploads, selection and replacement are not available here.</p><label className="settings-field">Existing Open Graph image (read-only)<input aria-label="Existing Open Graph image (read-only)" readOnly value={current.readOnly.ogImage??''}/></label><label className="settings-field">Cloudinary public ID (read-only)<input aria-label="Cloudinary public ID (read-only)" readOnly value={current.readOnly.ogImagePublicId??''}/></label></div>}
            </div><aside className="seo-preview-area" aria-label={editTab==='page'?'Search result illustration':'Social sharing illustration'}>
              <div className="seo-preview-heading"><h3>{editTab==='page'?'Search result illustration':'Social card illustration'}</h3>{editTab==='page'&&<div className="seo-device-options" role="group" aria-label="Search preview size">{(['desktop','mobile'] as const).map(size=><button key={size} type="button" aria-pressed={device===size} onClick={()=>setDevice(size)}>{size==='desktop'?'Desktop':'Mobile'}</button>)}</div>}</div>
              {editTab==='page'?<div className={`seo-search-preview seo-search-preview--${device}`}><p className="seo-search-site">Royal Fusion</p><p className="seo-preview-url">{preview.intendedUrl}</p><h4>{preview.title}</h4><p>{preview.description||'No description is available from saved metadata or the current fallback.'}</p></div>
                :<div className="seo-social-card">{preview.image?<SharingImage key={preview.image} url={preview.image} source={preview.imageSource}/>:<div className="seo-empty-image"><ImageOff size={28} aria-hidden="true"/><strong>No sharing image available</strong><span>No image has been saved or supplied by the current fallback.</span></div>}<div className="seo-social-copy"><p className="seo-preview-url">{preview.intendedUrl}</p><h4>{preview.ogTitle}</h4><p>{preview.ogDescription||'No social description is available.'}</p></div></div>}
              <p className="settings-help">Intended production illustration, using pending edits where present, then saved values and available fallback copy. It does not publish metadata or guarantee a search engine or social platform appearance.</p>
              <dl className="seo-source-list"><dt>{editTab==='page'?'Title':'OG title'} source</dt><dd>{preview.source(editTab==='page'?'title':'ogTitle')}</dd><dt>{editTab==='page'?'Description':'OG description'} source</dt><dd>{preview.source(editTab==='page'?'description':'ogDescription')}</dd><dt>Intended production URL</dt><dd>{preview.intendedUrl}</dd></dl>
              <details className="seo-fallback"><summary>Current storefront fallback (read-only)</summary><p>Preview host: {window.location.origin}. Public canonicals use the trusted production origin, including on localhost.</p><dl><dt>Metadata state</dt><dd>{fallback.state}</dd><dt>Fallback title</dt><dd>{fallback.title}</dd><dt>Fallback description</dt><dd>{fallback.description||'Not available'}</dd><dt>Current fallback canonical</dt><dd>{fallback.canonical||'Withheld until this route is available'}</dd></dl><p>Fallback excludes this page's saved override. Each supported page has its own bundled defaults; blank saved fields stay blank.</p></details>
            </aside></div>
            <div className="settings-note">Metadata publication and robots are read-only. New records remain inactive; inactive metadata uses storefront fallbacks and does not unpublish the page.</div>
            <div className="settings-actions seo-actions"><div><strong>{pageNames[key]} · {editTab==='page'?'Page SEO':'Social Sharing'}</strong><p>{tabDirty?'Pending changes in this tab':'No changes in this tab'}{editor.hasPageChanges(key,tabFields[editTab==='page'?'social':'page'])?' · Other tab edits are retained':''}</p></div><div><button type="button" className="admin-button-secondary" disabled={saving||!tabDirty} onClick={()=>editor.discard(key,fields)}>Discard {editTab==='page'?'Page SEO':'Social Sharing'}</button><button type="submit" className="settings-save" disabled={!writable||saving||!tabDirty||!!Object.keys(errors).length}><Save size={15}/>{saving?'Saving…':`Save ${editTab==='page'?'Page SEO':'Social Sharing'}`}</button></div></div>
          </form>
        </>}
        {tab==='technical'&&<Technical data={state.data}/>}
      </>}
    </section>
    {seoTabs.filter(item=>item.id!==tab).map(item=><section key={item.id} id={`seo-panel-${item.id}`} role="tabpanel" aria-labelledby={`seo-tab-${item.id}`} hidden tabIndex={0}/>)}
  </div>
}
function SharingImage({url,source}:{url:string;source:string}){
  const [failed,setFailed]=useState(false)
  return failed?<div className="seo-empty-image"><ImageOff size={28} aria-hidden="true"/><strong>Image preview unavailable</strong><span>The existing image reference is retained.</span></div>:<div className="seo-social-image"><img src={url} alt="Existing sharing image preview" onError={()=>setFailed(true)}/><span>{source}</span></div>
}
function Overview({data,dirty,open}:{data:SeoDashboard;dirty:Partial<Record<SeoKey,SeoPatch>>;open:(key:SeoKey,tab:SeoTab)=>void}){
  const metrics=seoOverview(data,dirty)
  return <>
    <div className="seo-summary-grid">{[['Supported pages',metrics.total,'Fixed static routes'],['Saved metadata',metrics.saved,'Includes active and inactive records'],['Active metadata',metrics.active,'Saved overrides available to public reads'],['Unsaved pages',metrics.unsaved,'No saved record; storefront fallbacks apply']].map(([label,value,detail])=><div className="seo-stat" key={label}><span>{label}</span><strong>{value}</strong><p>{detail}</p></div>)}</div>
    <div className="seo-completeness" aria-label="Saved metadata completeness">{[['Titles',metrics.titles],['Descriptions',metrics.descriptions],['Social title & description',metrics.social]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value} / {metrics.total}</strong><p>Saved values only</p></div>)}</div>
    <p className="settings-help">{metrics.pending} {metrics.pending===1?'page has':'pages have'} pending edits. Counts exclude draft fields and bundled defaults. These are coverage indicators, not SEO scores.</p>
    {metrics.saved===0&&<div className="settings-note">No static-page metadata has been saved. Choose a page below to prepare its title, description and sharing copy. Existing storefront fallbacks continue to apply.</div>}
    <div className="seo-table-wrap"><table className="seo-status-table"><caption>Static page metadata coverage</caption><thead><tr><th>Page</th><th>Saved status</th><th>Missing saved metadata</th><th className="seo-number">Pending fields</th><th>Actions</th></tr></thead><tbody>{metrics.rows.map(({page,missing,pending})=><tr key={page.pageKey}><td><strong>{pageNames[page.pageKey]}</strong><code>{page.routePath}</code></td><td><span className="settings-source">{metadataStatus(page)}</span></td><td>{missing.length?<ul className="seo-missing-list">{missing.map(name=><li key={name}>{fieldLabels[name]}</li>)}</ul>:<span className="seo-complete">Title, description and social copy complete</span>}</td><td className="seo-number">{pending}</td><td><div className="seo-row-actions"><button type="button" className="admin-button-secondary" aria-label={`Edit Page SEO for ${pageNames[page.pageKey]}`} onClick={()=>open(page.pageKey,'page')}>Page SEO</button><button type="button" className="admin-button-secondary" aria-label={`Edit Social Sharing for ${pageNames[page.pageKey]}`} onClick={()=>open(page.pageKey,'social')}>Social</button></div></td></tr>)}</tbody></table></div>
  </>
}
function SavedComparison({current,fields,dirty}:{current:SeoPage;fields:readonly SeoField[];dirty:SeoPatch}){
  return <details className="seo-saved-comparison"><summary>Saved metadata & pending edits</summary><dl>{fields.map(name=><div key={name}><dt>{fieldLabels[name]}</dt><dd><span>Saved</span>{current.metadata[name]||'Not set'}</dd><dd><span>Pending</span>{Object.hasOwn(dirty,name)?dirty[name]||'Clear this value':'No edit'}</dd></div>)}</dl></details>
}
function Technical({data}:{data:SeoDashboard}){
  return <>
    <div className="seo-technical-intro"><ShieldCheck size={22}/><div><h3>Guarded metadata configuration</h3><p>{data.writeAccess.enabled?'Verified by the validated current Admin response: Release 015 revision-aware access is available.':'Read-only: Release 015 write availability has not been confirmed.'}</p><dl><dt>Trusted canonical origin</dt><dd>{data.canonicalOrigin}</dd><dt>Metadata ownership</dt><dd>Six static pages in SEO Settings; products, categories and collections in their catalogue modules; published articles in Sanity. Policies remain in their separate controlled release.</dd></dl></div></div>
    <div className="seo-readiness-grid">{technicalReadiness.map(item=><article key={item.title}><div><h3>{item.title}</h3><span className="settings-source">{item.status}</span></div><p>{item.detail}</p></article>)}</div>
    <h3 className="seo-section-title">Saved robots & publication</h3><p className="settings-help">Read-only values from the current snapshot. No saved record means no page-level override; it does not mean noindex. Actual indexing is unverified.</p>
    <div className="seo-publication-list">{data.pages.map(page=><article key={page.pageKey}><strong>{pageNames[page.pageKey]}</strong><code>{page.routePath}</code><span>{metadataStatus(page)}</span><span>Robots: {page.readOnly.robots??'No saved override'}</span></article>)}</div>
    <div className="settings-note">Technical status distinguishes local implementation from deployed verification. Discovery publication remains disabled; SSR is deferred. These are not live crawl, Search Console or hosting checks. This workspace cannot change robots, publish metadata, submit URLs, edit sitemaps or enable rendering.</div>
  </>
}

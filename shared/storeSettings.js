// Browser/server validation foundation. Plain data only; no credentials, I/O or writes.
export const projectionKeys = Object.freeze(['settings','branding','contact','commerce','shipping','payments','homepage'])
export const settingProjection = Object.freeze({
  brandName:['branding','brandName'],logo:['branding','logoUrl'],favicon:['branding','faviconUrl'],currency:['branding','currency'],
  whatsappNumber:['contact','whatsapp'],phoneNumber:['contact','phone'],emailAddress:['contact','email'],businessAddress:['contact','businessAddress'],
  googleMapsUrl:['settings','googleMapsUrl'],instagramLink:['contact','instagram'],facebookLink:['contact','facebook'],
  tiktokLink:['contact','tiktok'],youtubeLink:['contact','youtube'],footerDescription:['settings','footerDescription'],copyrightText:['settings','copyrightText'],
  announcementEnabled:['commerce','announcementEnabled'],announcementText:['commerce','announcementText'],
  announcementCtaLabel:['commerce','announcementCtaLabel'],announcementCtaUrl:['commerce','announcementCtaUrl'],
})
export const homepageDefaults = Object.freeze({
  heroEyebrow:'THE ROYAL COLLECTION',heroHeading:'Leave a Lasting\nImpression.',
  heroSubtitle:'Distinctive fragrances crafted for confidence, character, and moments worth remembering.',
  heroImage:'',heroImageAlt:'Royal Fusion luxury perfume bottle campaign presentation',
  primaryCtaText:'Shop Collection',primaryCtaLink:'/collections',secondaryCtaText:'Explore Best Sellers',secondaryCtaLink:'/shop?best=true',
})
export const footerDefault = 'Royal Fusion brings expressive fragrances and refined presentation together, creating scents for the moments that matter.'
export const readonlySettings = Object.freeze({
  brandName:'Main branding is bundled; this value currently affects only the mobile drawer.',
  logo:'Brand logos use bundled assets.',favicon:'The favicon uses the existing HTML asset.',currency:'Commerce supports PKR only.',
  copyrightText:'The Footer uses its existing copyright template.',contactReceiverEmail:'No contact-email delivery consumer is connected.',
  heroImage:'Image changes require an authorized media workflow and responsive crop review.',
  collectionTitle:'This section uses its existing editorial content.',collectionText:'This section uses its existing editorial content.',
  promotionalBannerText:'Manage promotional content in Banners & Campaigns.',
  featuredProductIds:'Manage product merchandising in Products.',bestSellerProductIds:'Manage Best Seller flags in Products.',
  featuredCategoryIds:'The homepage category cards use their existing configuration.',
})
// Derived from 320/640/768/1024/1280/1440px measurements, not database storage maxima.
export const fieldRules = Object.freeze({
  whatsappNumber:{section:'settings',max:40,kind:'phone'},phoneNumber:{section:'settings',max:40,kind:'phone'},
  emailAddress:{section:'settings',max:254,kind:'email'},businessAddress:{section:'settings',max:250,kind:'address',lines:1},
  googleMapsUrl:{section:'settings',max:2048,kind:'maps'},
  instagramLink:{section:'settings',max:2048,kind:'instagram'},facebookLink:{section:'settings',max:2048,kind:'facebook'},
  tiktokLink:{section:'settings',max:2048,kind:'tiktok'},youtubeLink:{section:'settings',max:2048,kind:'youtube'},
  footerDescription:{section:'settings',max:160,kind:'text',lines:1},
  announcementEnabled:{section:'settings',kind:'boolean'},announcementText:{section:'settings',max:36,kind:'text',lines:1},
  announcementCtaLabel:{section:'settings',max:16,kind:'text',lines:1},announcementCtaUrl:{section:'settings',max:2048,kind:'link'},
  heroEyebrow:{section:'homepage',max:24,kind:'text',lines:1},heroHeading:{section:'homepage',max:40,kind:'text',lines:2},
  heroSubtitle:{section:'homepage',max:100,kind:'text',lines:1},heroImageAlt:{section:'homepage',max:160,kind:'text',lines:1},
  primaryCtaText:{section:'homepage',max:20,kind:'text',lines:1},secondaryCtaText:{section:'homepage',max:20,kind:'text',lines:1},
  primaryCtaLink:{section:'homepage',max:2048,kind:'link'},secondaryCtaLink:{section:'homepage',max:2048,kind:'link'},
})
export const isRecord = v => !!v && typeof v==='object' && !Array.isArray(v)
export function isSettingsRevision(v) {
  return isRecord(v) && Object.keys(v).length===2 && typeof v.site==='string' && /^[a-f0-9]{64}$/.test(v.site)
    && isRecord(v.public) && Object.keys(v.public).length===projectionKeys.length
    && projectionKeys.every(k=>Object.hasOwn(v.public,k) && (v.public[k]===null || typeof v.public[k]==='string' && /^[a-f0-9]{64}$/.test(v.public[k])))
}
export const sameRevision = (a,b) => isSettingsRevision(a) && isSettingsRevision(b) && a.site===b.site && projectionKeys.every(k=>a.public[k]===b.public[k])
export function acknowledgesOnlyPatch(section,patch,before,after) {
  if(!isSettingsRevision(before)||!isSettingsRevision(after))return false
  const touched=section==='payments'?['payments']:section==='homepage'?['homepage']:
    Object.keys(patch).map(k=>settingProjection[k]?.[0]).filter(Boolean)
  return projectionKeys.every(k=>touched.includes(k)||before.public[k]===after.public[k])
}
export function safeSettingsUrl(value,kind='link') {
  if(typeof value!=='string' || value.length>2048 || /[\s\x00-\x1f\\]/.test(value) || /replace-cloud-name|%0a|%0d|%5c/i.test(value))return false
  if(!value)return true
  if(kind==='link' && /^\/(?:$|[^/])/.test(value) && !/^\/%2f/i.test(value))return true
  try{
    const u=new URL(value)
    // Same conservative HTTPS subset as Release 014; no credentials or non-443 ports.
    if(!/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::443)?(?:[/?#]|$)/i.test(value) || u.protocol!=='https:' || u.username || u.password)return false
    const host=u.hostname.toLowerCase().replace(/^www\./,'')
    const hosts={instagram:['instagram.com'],facebook:['facebook.com','fb.com'],tiktok:['tiktok.com'],youtube:['youtube.com','youtu.be']}
    if(hosts[kind])return hosts[kind].some(h=>host===h||host.endsWith('.'+h)) && u.pathname.length>1
    if(kind==='maps')return host==='maps.app.goo.gl' || host==='maps.google.com' || host==='google.com' && /^\/maps(?:\/|$)/.test(u.pathname)
    return true
  }catch{return false}
}
export function validateSettingsPatch(section,patch) {
  const errors={}
  if(section==='shipping')return {ok:false,errors:{shipping:'Shipping configuration is read-only.'}}
  if(section==='payments'){
    if(!Array.isArray(patch)||patch.length!==2||new Set(patch.map(x=>x?.name)).size!==2
      ||patch.some(x=>!isRecord(x)||Object.keys(x).length!==2||!Object.hasOwn(x,'active')||typeof x.active!=='boolean'
        ||!['Cash on Delivery','Bank Transfer'].includes(x.name)))errors.payments='Include only COD and Bank Transfer names and boolean activation states.'
    return {ok:!Object.keys(errors).length,errors}
  }
  if(!['settings','homepage'].includes(section)||!isRecord(patch)||!Object.keys(patch).length)return {ok:false,errors:{patch:'Provide a non-empty supported settings patch.'}}
  if(new TextEncoder().encode(JSON.stringify(patch)).byteLength>32768)return {ok:false,errors:{patch:'The settings patch is too large.'}}
  for(const [key,value] of Object.entries(patch)){
    const rule=fieldRules[key]
    if(!rule||rule.section!==section){errors[key]='This setting is read-only or is managed elsewhere.';continue}
    if(rule.kind==='boolean'){if(typeof value!=='boolean')errors[key]='Use a boolean value.';continue}
    if(typeof value!=='string'){errors[key]='Use a text value.';continue}
    const legacyMarkers={footerDescription:/prototype/i,heroEyebrow:/royal heritage collection/i,heroHeading:/crafted for kings/i,
      heroSubtitle:/experience premium fragrance impressions/i,primaryCtaText:/discover collection/i,secondaryCtaText:/shop best sellers/i}
    if(legacyMarkers[key]?.test(value)){errors[key]='This legacy phrase is replaced by the existing storefront fallback. Use current content.';continue}
    if(value!==value.trim()||value.length>rule.max||/[\x00-\x08\x0b-\x1f\x7f]/.test(value))errors[key]=`Use trimmed text of at most ${rule.max} characters.`
    else if(rule.lines && value.split('\n').length>rule.lines)errors[key]=`Use at most ${rule.lines} explicit lines.`
    else if(rule.kind==='phone'&&value&&(!/^[+0-9(). -]+$/.test(value)||value.replace(/\D/g,'').length<10||value.replace(/\D/g,'').length>15||/(\d)\1{6,}$/.test(value.replace(/\D/g,''))))errors[key]='Enter a valid phone number.'
    else if(rule.kind==='email'&&value&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)||value.toLowerCase().endsWith('.invalid')||value.toLowerCase()==='hello@royalfusion.pk'))errors[key]='Enter a valid contact email.'
    else if(rule.kind==='address'&&value&&(value.toLowerCase()==='karachi, pakistan'||/^fictional address/i.test(value)))errors[key]='Use a real business address.'
    else if(['link','maps','instagram','facebook','tiktok','youtube'].includes(rule.kind)&&!safeSettingsUrl(value,rule.kind))errors[key]='Use a supported safe destination.'
    // Also bound intentionally edited private/inactive copy: publication state
    // must not become a way to stage newly oversized text for a later activation.
    if(!errors[key]){
      if(key==='heroHeading'&&(lines(value||homepageDefaults.heroHeading,196,44,true)>3||lines(value||homepageDefaults.heroHeading,620,76,true)>2))errors[key]='The heading exceeds its line budget.'
      if(key==='heroSubtitle'&&(lines(value||homepageDefaults.heroSubtitle,280,16)>3||lines(value||homepageDefaults.heroSubtitle,576,17)>2))errors[key]='The subtitle exceeds its line budget.'
      if(key==='heroEyebrow'&&advance(value||homepageDefaults.heroEyebrow,13,false,3.12)>280)errors[key]='The eyebrow must fit on one mobile line.'
      if(key==='footerDescription'&&lines(value||footerDefault,265,14)>4)errors[key]='The footer copy exceeds its four-line budget.'
      if(key==='businessAddress'&&lines(value,200,14)>6)errors[key]='The address exceeds its six-line budget.'
      if(key==='emailAddress'&&advance(value,14)>600)errors[key]='The email exceeds its three-line contact budget.'
      if(key==='primaryCtaText'&&advance(value||homepageDefaults.primaryCtaText,14,false,.28)+82>280)errors[key]='The primary CTA exceeds its mobile width budget.'
      if(key==='secondaryCtaText'&&advance(value||homepageDefaults.secondaryCtaText,14,false,.28)+48>280)errors[key]='The secondary CTA exceeds its mobile width budget.'
    }
  }
  return {ok:!Object.keys(errors).length,errors}
}
export function contentContext(rows=[]) {
  const raw=Object.fromEntries(rows.filter(r=>r&&r.active===true&&isRecord(r.value)).map(r=>[r.key,r.value]))
  const settings={}
  for(const [key,[group,field]] of Object.entries(settingProjection)){
    const value=raw[group]?.[field] ?? raw.settings?.[key]
    if(key==='announcementEnabled'?typeof value==='boolean':typeof value==='string'){
      const urlField=/Link$|Url$/.test(key)||['logo','favicon'].includes(key)
      settings[key]=urlField&&!safeSettingsUrl(value,key==='googleMapsUrl'?'https':'link')?'':value
    }
  }
  const homepage={}
  for(const key of Object.keys(homepageDefaults))if(typeof raw.homepage?.[key]==='string'){
    const value=raw.homepage[key]
    homepage[key]=(/Link$/.test(key)||key==='heroImage')&&!safeSettingsUrl(value)?'':value
  }
  return {settings,homepage,activeProjections:Object.fromEntries(projectionKeys.map(k=>{
    const value=rows.find(r=>r?.key===k)?.active
    return [k,typeof value==='boolean'?value:null]
  }))}
}
export function isContentContext(value) {
  return isRecord(value)&&isRecord(value.settings)&&isRecord(value.homepage)&&isRecord(value.activeProjections)
    &&Object.entries(value.settings).every(([k,v])=>Object.hasOwn(settingProjection,k)&&(k==='announcementEnabled'?typeof v==='boolean':typeof v==='string'))
    &&Object.entries(value.homepage).every(([k,v])=>Object.hasOwn(homepageDefaults,k)&&typeof v==='string')
    &&Object.keys(value.activeProjections).length===projectionKeys.length
    &&projectionKeys.every(k=>Object.hasOwn(value.activeProjections,k)&&(value.activeProjections[k]===null||typeof value.activeProjections[k]==='boolean'))
}
export function applyContentPatch(context,section,patch) {
  const next={settings:{...context.settings},homepage:{...context.homepage},activeProjections:{...context.activeProjections}}
  if(section==='settings')for(const [key,value] of Object.entries(patch)){
    const group=settingProjection[key]?.[0]
    if(group&&next.activeProjections[group]!==false){next.settings[key]=value;next.activeProjections[group]=true}
  }
  if(section==='homepage'&&next.activeProjections.homepage!==false){Object.assign(next.homepage,patch);next.activeProjections.homepage=true}
  return next
}
// Conservative, shared wrapping budget. It is NOT a font renderer or a substitute
// for later real-font desktop/mobile previews; no content is truncated or shrunk.
function advance(text,size,serif=false,tracking=0) {
  return Array.from(text).reduce((n,c)=>n+size*(/\s/.test(c)?.28:/[ilI.,'!|]/.test(c)?(serif?.22:.24):/[MW@%&#]/.test(c)?.95:/[mw]/.test(c)?(serif?.7:.8):/[A-Z]/.test(c)?.66:c.charCodeAt(0)>255?1:serif?.42:.52)+tracking,0)
}
function lines(text,width,size,serif=false) {
  let count=0
  for(const line of text.split('\n')){
    let used=0;count++
    for(const word of line.split(/\s+/).filter(Boolean)){
      const w=advance(word,size,serif)
      if(w>width)return Infinity
      const gap=used?size*.28:0
      if(used+gap+w>width){count++;used=w}else used+=gap+w
    }
  }
  return count
}
export function effectiveHomepage(raw={}) {
  const home={...homepageDefaults,...raw}
  for(const key of ['heroEyebrow','heroHeading','heroSubtitle','primaryCtaText','secondaryCtaText','heroImageAlt'])if(!home[key])home[key]=homepageDefaults[key]
  if(/royal heritage collection/i.test(home.heroEyebrow))home.heroEyebrow=homepageDefaults.heroEyebrow
  if(/crafted for kings/i.test(home.heroHeading))home.heroHeading=homepageDefaults.heroHeading
  if(/experience premium fragrance impressions/i.test(home.heroSubtitle))home.heroSubtitle=homepageDefaults.heroSubtitle
  if(/discover collection/i.test(home.primaryCtaText))home.primaryCtaText=homepageDefaults.primaryCtaText
  if(/shop best sellers/i.test(home.secondaryCtaText))home.secondaryCtaText=homepageDefaults.secondaryCtaText
  if(!home.primaryCtaLink)home.primaryCtaLink=homepageDefaults.primaryCtaLink // Hero uses || for primary, ?? for secondary.
  return home
}
export function validateEffectiveContent(section,patch,context) {
  const basic=validateSettingsPatch(section,patch)
  if(!basic.ok||section==='payments')return basic
  const next=applyContentPatch(context,section,patch),errors={}
  if(section==='settings'){
    const s=next.settings
    if(Object.keys(patch).some(k=>k.startsWith('announcement'))){
      const text=s.announcementText||'',label=s.announcementCtaLabel||'',url=s.announcementCtaUrl||''
      if(s.announcementEnabled===true||Object.keys(patch).some(k=>k!=='announcementEnabled'&&k.startsWith('announcement'))){
        if(Boolean(label)!==Boolean(url))errors.announcementCtaLabel='Provide both CTA text and destination, or clear both.'
        if(s.announcementEnabled===true&&!text)errors.announcementText='An enabled announcement needs a message.'
        if(text.length>(label?26:36))errors.announcementText=`Use at most ${label?26:36} characters for this announcement/CTA combination.`
        if(label.length>16||!safeSettingsUrl(url)||advance(text,12,false,.3)+(label?advance(label,12,false,.3)+30:0)>288)errors.announcementText='The announcement and CTA exceed the mobile one-line budget.'
      }
    }
    if(Object.hasOwn(patch,'footerDescription')){
      const value=s.footerDescription&&!s.footerDescription.toLowerCase().includes('prototype')?s.footerDescription:footerDefault
      if(lines(value,265,14)>4)errors.footerDescription='The footer description exceeds its four-line layout budget.'
    }
    if(Object.hasOwn(patch,'businessAddress')&&lines(s.businessAddress||'',200,14)>6)errors.businessAddress='The address exceeds its six-line contact budget.'
  }else{
    const h=effectiveHomepage(next.homepage)
    if(lines(h.heroHeading,196,44,true)>3||lines(h.heroHeading,547,61.44,true)>2||lines(h.heroHeading,620,76,true)>2)errors.heroHeading='The heading exceeds its mobile/desktop line budget.'
    if(advance(h.heroEyebrow,13,false,3.12)>280)errors.heroEyebrow='The eyebrow must fit on one mobile line.'
    if(lines(h.heroSubtitle,280,16)>3||lines(h.heroSubtitle,576,17)>2)errors.heroSubtitle='The subtitle exceeds its mobile/desktop line budget.'
    for(const prefix of ['primary','secondary']){
      if(!h[prefix+'CtaText']||!h[prefix+'CtaLink']||!safeSettingsUrl(h[prefix+'CtaLink']))errors[prefix+'CtaLink']='A visible CTA needs a safe destination.'
    }
    if(advance(h.primaryCtaText,14,false,.28)+advance(h.secondaryCtaText,14,false,.28)+106>372)errors.primaryCtaText='The CTA pair exceeds its tablet width budget.'
  }
  return {ok:!Object.keys(errors).length,errors}
}

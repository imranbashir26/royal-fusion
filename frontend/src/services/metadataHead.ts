import type {RouteMetadata} from '../../../shared/metadataPolicy.js'

/** DOM adapter only. Future renderers can serialize the same policy DTO safely. */
export function applyRouteMetadata(doc:Document,metadata:RouteMetadata){
  const set=(name:string,content:string,attribute:'name'|'property'='name')=>{
    const all=Array.from(doc.head.querySelectorAll<HTMLMetaElement>(`meta[${attribute}="${name}"]`))
    if(!content){all.forEach(item=>item.remove());return}
    const element=all.shift()??doc.createElement('meta');all.forEach(item=>item.remove())
    element.setAttribute(attribute,name);element.content=content;if(!element.isConnected)doc.head.appendChild(element)
  }
  doc.title=metadata.title
  set('description',metadata.description);set('robots',metadata.robots)
  set('og:title',metadata.ogTitle,'property');set('og:description',metadata.ogDescription,'property')
  set('og:image',metadata.ogImage,'property');set('og:url',metadata.canonical,'property');set('og:type',metadata.ogType,'property')
  // These are not supplied by the client policy. Do not retain a previous article's data.
  for(const name of ['og:image:alt','og:image:width','og:image:height','og:image:secure_url','article:published_time','article:modified_time'])set(name,'','property')
  const links=Array.from(doc.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'))
  if(metadata.canonical){const link=links.shift()??doc.createElement('link');links.forEach(item=>item.remove());link.rel='canonical';link.href=metadata.canonical;if(!link.isConnected)doc.head.appendChild(link)}else links.forEach(item=>item.remove())
  doc.head.dataset.seoState=metadata.state;doc.head.dataset.seoEligible=String(metadata.eligible);doc.head.dataset.seoSource=metadata.source
}

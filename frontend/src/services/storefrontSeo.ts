import type { StorefrontData } from '../types/admin'
import type { BlogRouteState } from '../blog/PublicBlogProvider'
import { blogImageUrl } from './blogImages'
import { isPublicBlogSlug, publicBlogSearchInput, validatePublicBlogConfiguration, type PublicBlogConfiguration } from './publicBlogsApi'
import {metadataCanonical,metadataImage,policyMetadata,staticMetadata,resolveRouteMetadata} from '../../../shared/metadataPolicy.js'
import type {MetadataInput,MetadataState} from '../../../shared/metadataPolicy.js'
export {metadataCanonicalOrigin,resolveRouteMetadata} from '../../../shared/metadataPolicy.js'

export const staticSeoPaths=[...Object.keys(staticMetadata),...Object.keys(policyMetadata)]
function savedCanonical(value:unknown,path:string){
  try{if(typeof value!=='string'||/[<>\s\\]/.test(value))return '';const url=new URL(value);return url.href===metadataCanonical(path)?url.href:''}catch{return ''}
}
export function mapPublicSeoRows(rows:Array<Record<string,unknown>>){
  return rows.filter(row=>row.active===true&&staticSeoPaths.includes(String(row.route_path))).map(row=>({
    active:true,slug:String(row.route_path),seoTitle:String(row.title??''),metaDescription:String(row.description??''),
    canonicalUrl:savedCanonical(row.canonical_url,String(row.route_path)),robots:String(row.robots||'index,follow'),
    ogTitle:String(row.og_title??''),ogDescription:String(row.og_description??''),ogImage:metadataImage(row.og_image_secure_url),
  }))
}
/** Compatibility argument is ignored; production canonicals never trust a caller/browser origin. */
export function resolveStorefrontSeo(path:string,search:string,data:Pick<StorefrontData,'seo'|'products'|'blogs'|'categories'|'collections'>,
  _legacyOrigin?:string,context:Pick<MetadataInput,'catalogState'|'pack'|'editorial'>={}){
  return resolveRouteMetadata({path,search,seo:data.seo,products:data.products,categories:data.categories,collections:data.collections,...context})
}
/** Sanity stays the editorial authority; the shared policy verifies route/canonical eligibility. */
export function resolveSanityRouteMetadata(path:string,state:BlogRouteState,configuration:PublicBlogConfiguration,search=''){
  try{
    const metadata=resolvePublicBlogSeo(path,state,configuration,search)
    const status:MetadataState=['idle','loading'].includes(state.status)?'loading':['invalid','not-found'].includes(state.status)?'missing':['unavailable','rate-limited'].includes(state.status)?'unavailable':'ready'
    return resolveRouteMetadata({path,search,editorial:{state:status,metadata}})
  }catch{return resolveRouteMetadata({path,search})}
}

/** Fixture-enabled editorial metadata uses only the explicitly approved origin. */
export function resolvePublicBlogSeo(path: string, state: BlogRouteState, configuration: PublicBlogConfiguration, search = '') {
  const approved = validatePublicBlogConfiguration(configuration)
  const listing = /^\/blogs\/?$/.test(path)
  let slug = ''
  try { const match = /^\/blogs\/([^/]+)\/?$/.exec(path); if (match) slug = decodeURIComponent(match[1]) } catch { /* Invalid article path. */ }
  const candidate = state.status === 'ready' && state.data?.slug === slug ? state.data : undefined
  const url = new URL(listing ? '/blogs' : isPublicBlogSlug(slug) ? `/blogs/${slug}` : '/blogs', approved.canonicalOrigin)
  let valid = listing || isPublicBlogSlug(slug)
  try {
    if (listing) {
      const input = publicBlogSearchInput(new URLSearchParams(search))
      if (input.page > 1) url.searchParams.set('page', String(input.page))
      if (input.pageSize !== 20) url.searchParams.set('pageSize', String(input.pageSize))
    } else if (search) valid = false
  } catch { valid = false }
  const failed = ['invalid', 'not-found', 'unavailable', 'rate-limited'].includes(state.status)
  const beyondEnd = listing && state.status === 'empty' && url.searchParams.has('page')
  const canonical = valid && !failed && !beyondEnd ? url.href : ''
  const article = valid && !failed ? candidate : undefined
  if (article && article.seo.canonicalUrl !== canonical) throw new TypeError('Article metadata is invalid.')
  const title = article ? article.seo.title || article.title : listing ? `Royal Fusion Journal${url.searchParams.has('page') ? ` | Page ${url.searchParams.get('page')}` : ''}` : 'Royal Fusion Journal | Article'
  const description = article ? article.seo.description || article.excerpt : listing && valid && !failed ? 'Stories, education and fragrance insights from Royal Fusion.' : ''
  const image = article?.seo.ogImage ?? article?.featuredImage
  return { title, description, canonical, robots: article ? article.seo.noIndex ? 'noindex,follow' : 'index,follow'
    : listing && valid && state.status === 'ready' ? 'index,follow' : 'noindex,follow',
    ogTitle: title, ogDescription: description, ogImage: image ? blogImageUrl(image, approved, 1200, 630) : '' }
}

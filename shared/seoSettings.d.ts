export const seoPages:Readonly<{home:'/';shop:'/shop';collections:'/collections';attars:'/attars';about:'/about';contact:'/contact'}>
export type SeoKey=keyof typeof seoPages
export const seoFields:Readonly<{title:70;description:160;canonicalUrl:2048;ogTitle:70;ogDescription:160}>
export type SeoField=keyof typeof seoFields
export type SeoMetadata=Record<SeoField,string>
export type SeoPatch=Partial<SeoMetadata>
export interface SeoRevision {contractVersion:15;pageKey:SeoKey;routePath:string;state:'absent'|'present';token:string|null}
export interface SeoPage {pageKey:SeoKey;routePath:string;metadata:SeoMetadata;readOnly:{active:boolean|null;robots:string|null;ogImage:string|null;ogImagePublicId:string|null};updatedAt:string|null;revision:SeoRevision|null}
export interface SeoSnapshot {contractVersion:15;canonicalOrigin:string;pages:SeoPage[]}
export interface SeoDashboard extends SeoSnapshot {writeAccess:{enabled:boolean;code:'RELEASE_015_READY'|'SEO_RELEASE_UNAVAILABLE'}}
export interface SeoMutation {contractVersion:15;pageKey:SeoKey;changed:boolean;page:SeoPage;revision:SeoRevision;auditId:string|null;requestId:string}
export const seoCanonicalOrigin:'https://royalfusion.vercel.app'
export function emptySeoMetadata():SeoMetadata
export function isSeoKey(v:unknown):v is SeoKey
export function isSeoRevision(v:unknown,key?:unknown):v is SeoRevision
export function isSeoPage(v:unknown,origin?:string,allowMissingRevision?:boolean):v is SeoPage
export function isSeoSnapshot(v:unknown):v is SeoSnapshot
export function isSeoDashboard(v:unknown):v is SeoDashboard
export function validateSeoPatch(key:unknown,patch:unknown,origin?:string):SeoPatch|null
export function acknowledgesSeoPatch(before:SeoPage,patch:unknown,result:unknown,requestId?:string):result is SeoMutation

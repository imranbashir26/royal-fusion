export type MetadataState='loading'|'ready'|'missing'|'unavailable'
export interface RouteMetadata {title:string;description:string;canonical:string;robots:string;ogTitle:string;ogDescription:string;ogImage:string;ogType:string;state:MetadataState;source:string;eligible:boolean}
export interface MetadataEntity {id?:string;slug:string;name:string;status?:string;active?:boolean;commerceKind?:string;seoTitle?:string;seoDescription?:string;description?:string;shortDescription?:string;image?:string;cardImage?:string;gallery?:string[]}
export interface PackMetadataState {state:MetadataState;data?:MetadataEntity}
export interface EditorialMetadataState {state:MetadataState;metadata:Pick<RouteMetadata,'title'|'description'|'canonical'|'robots'|'ogTitle'|'ogDescription'|'ogImage'>}
export interface MetadataInput {path:string;search?:string;seo?:Array<Record<string,unknown>>;products?:MetadataEntity[];categories?:Array<{slug:string;name:string;active?:boolean;status?:string;seoTitle?:string;seoDescription?:string;icon?:string}>;collections?:Array<{slug:string;active?:boolean;seoTitle?:string;seoDescription?:string;bannerImage?:string}>;catalogState?:MetadataState;pack?:PackMetadataState;editorial?:EditorialMetadataState}
export const metadataCanonicalOrigin:string
export const staticMetadata:Readonly<Record<string,{title:string;description:string}>>
export const policyMetadata:Readonly<Record<string,{title:string;description:string}>>
export function metadataText(value:unknown,max?:number):string
export function metadataImage(value:unknown):string
export function metadataCanonical(path:unknown):string
export function validMetadataSlug(value:unknown):value is string
export function resolveRouteMetadata(input:MetadataInput):RouteMetadata

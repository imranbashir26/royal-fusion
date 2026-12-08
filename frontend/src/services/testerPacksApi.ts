import { adminAuthClient, AdminAuthError } from './adminAuthClient'
import type {AdminSaleSnapshot} from './saleSchedule'
import {bulkSaleRequestOptions} from './bulkSaleContract.ts'
import type {FixedPackId, FixedPackSalePayload} from './bulkSaleContract'
export interface TesterOption extends AdminSaleSnapshot { testerVariantId: string; productId: string; name: string; sku: string; price: number; stockQuantity: number; publicEligible: boolean; sourceProductId?: string | null }
export interface PackMember { testerVariantId: string; quantityPerPack?: number; active?: boolean; displayOrder: number; name?: string; stockQuantity?: number }
export interface TesterPack extends AdminSaleSnapshot {
  id: string; name: string; slug: string; sku: string; image: string; gallery: string[]; description: string; shortDescription: string; scentFamily: string;
  categoryId: string | null; status: string; active: boolean; mode: 'fixed' | 'configurable';
  catalogRevision: string; definitionRevision: string; minimumUnits: number | null; maximumUnits: number | null;
  fixedRegularPrice: number | null; fixedSalePrice: number | null; manualAvailable: boolean; available: boolean; availablePackCount: number | null;
  fixedSaleStartsAt?: string | null; fixedSaleEndsAt?: string | null; configuredSalePrice?: number | null
  components: PackMember[]; allowedVariants: PackMember[]; diagnostics: { structurallyComplete: boolean; hiddenOrInactiveCount: number }
}
export interface PackSave { product: Record<string, unknown>; definition: Record<string, unknown>; expectedRevision?: string; expectedDefinitionRevision?: string }
const base='/v2/admin/tester-packs'
export function testerPackLoadError(error:unknown):string {
 if(error instanceof AdminAuthError) {
  if(error.status===401) return 'Your session has expired. Sign in again to edit tester packs.'
  if(error.status===403) return 'You do not have permission to view this tester pack.'
  if(error.status===404) return 'This tester pack no longer exists. Refresh the list.'
  return `Unable to load tester pack details: ${error.message}`
 }
 return `Unable to load tester pack details: ${error instanceof Error?error.message:'Please retry.'}`
}
export const testerPacksApi={
 list(page=1) { return adminAuthClient.protectedRequest<{items:TesterPack[];totalPages:number}>(`${base}?page=${page}&pageSize=25`) },
 async get(id:string,options?:{signal?:AbortSignal}) {
  const controller=new AbortController()
  let timedOut=false
  const abort=()=>controller.abort()
  if(options?.signal?.aborted) abort()
  options?.signal?.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(()=>{timedOut=true;controller.abort()},20_000)
  try {
   const pack=await adminAuthClient.protectedRequest<TesterPack>(`${base}/${encodeURIComponent(id)}`,{signal:controller.signal})
   if(!pack || pack.id!==id || !['fixed','configurable'].includes(pack.mode) || !Array.isArray(pack.gallery) || !Array.isArray(pack.components) || !Array.isArray(pack.allowedVariants) || !pack.catalogRevision || !pack.definitionRevision) {
    throw new Error('The server returned incomplete or mismatched pack details. Please retry.')
   }
   return pack
  } catch(error) {
   if(timedOut) throw new AdminAuthError('The request timed out. Please retry.','TESTER_PACK_LOAD_TIMEOUT')
   throw error
  } finally {
   clearTimeout(timer)
   options?.signal?.removeEventListener('abort',abort)
  }
 },
 testers() { return adminAuthClient.protectedRequest<TesterOption[]>(`${base}/tester-options`) },
 save(id:string|null,body:PackSave) { return adminAuthClient.protectedRequest<TesterPack>(id?`${base}/${encodeURIComponent(id)}`:base,{method:id?'PATCH':'POST',body:JSON.stringify(body)}) },
 updateSalePricing(id:FixedPackId,body:FixedPackSalePayload,options?:{requestId?:string;signal?:AbortSignal}) {
  const d=body.definition
  return adminAuthClient.protectedRequest<TesterPack>(`${base}/${encodeURIComponent(id)}`,{...bulkSaleRequestOptions(options),method:'PATCH',body:JSON.stringify({
   product:{},definition:{fixedSalePrice:d.fixedSalePrice,...(Object.hasOwn(d,'fixedSaleStartsAt')?{fixedSaleStartsAt:d.fixedSaleStartsAt}:{}),...(Object.hasOwn(d,'fixedSaleEndsAt')?{fixedSaleEndsAt:d.fixedSaleEndsAt}:{})},
   expectedRevision:body.expectedRevision,expectedDefinitionRevision:body.expectedDefinitionRevision,
  })})
 },
  archive(pack:TesterPack) { return adminAuthClient.protectedRequest<TesterPack>(`${base}/${encodeURIComponent(pack.id)}/archive`,{method:'POST',body:JSON.stringify({expectedRevision:pack.catalogRevision,expectedDefinitionRevision:pack.definitionRevision})}) },
}

const publicBase = `${import.meta.env?.VITE_API_URL || '/api'}/v2/public/tester-packs`

export interface PublicTesterOption {
  testerVariantId: string
  productId: string
  name: string
  sku: string
  image?: string
  volumeMl: number
  regularPrice: number
  salePrice: number | null
  effectivePrice?: number
  saleActive?: boolean
  stockQuantity: number
  quantityPerPack?: number
  active?: boolean
  displayOrder: number
}

export interface PublicTesterPack {
  id: string
  packId: string
  commerceKind: 'tester_pack'
  name: string
  slug: string
  sku: string
  image: string
  gallery: string[]
  description: string
  shortDescription: string
  scentFamily: string
  categoryId: string | null
  status: 'Published'
  active: boolean
  catalogRevision: string
  definitionRevision: string
  mode: 'fixed' | 'configurable'
  minimumUnits: number | null
  maximumUnits: number | null
  fixedRegularPrice: number | null
  fixedSalePrice: number | null
  regularPrice: number | null
  salePrice?: number | null
  effectivePrice?: number
  saleActive?: boolean
  manualAvailable: boolean
  available: boolean
  availablePackCount: number | null
  stockAvailable?: boolean | null
  orderingEnabled?: boolean
  purchasable?: boolean
  components: PublicTesterOption[]
  allowedVariants: PublicTesterOption[]
}

export const publicTesterPacksApi = {
  async list(page = 1, pageSize = 25): Promise<{ items: PublicTesterPack[]; total: number; totalPages: number }> {
    const res = await fetch(`${publicBase}?page=${page}&pageSize=${pageSize}`)
    if (!res.ok) throw new Error('Failed to load tester packs')
    const json = await res.json()
    return json.data
  },
  async get(id: string): Promise<PublicTesterPack> {
    const res = await fetch(`${publicBase}/${encodeURIComponent(id)}`)
    if (!res.ok) throw new Error('Failed to load tester pack')
    const json = await res.json()
    return json.data
  },
  async getBySlugOrId(slugOrId: string): Promise<PublicTesterPack | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId)
    if (isUuid) {
      try {
        return await publicTesterPacksApi.get(slugOrId)
      } catch {
        return null
      }
    }
    try {
      const list = await publicTesterPacksApi.list(1, 100)
      const found = list.items.find((p) => p.slug === slugOrId || p.id === slugOrId)
      return found ?? null
    } catch {
      return null
    }
  },
}

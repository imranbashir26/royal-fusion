import type { PackMember, PackSave } from './testerPacksApi'
import type {AdminSaleSnapshot} from './saleSchedule'
import {validatedSalePatch} from './saleSchedule.ts'
import {fiveImageCollectionError} from './fiveImageCollection.ts'
export interface PackDraft {
  id: string | null; name: string; slug: string; sku: string; image: string; gallery: string;
  description: string; shortDescription: string; scentFamily: string; categoryId: string; status: string;
  mode: 'fixed' | 'configurable'; regular: string; sale: string; minimum?: string; maximum: string; manualAvailable: boolean;
  members: PackMember[]; catalogRevision?: string; definitionRevision?: string
  pricing?: AdminSaleSnapshot
  scheduleEdits?: AdminSaleSnapshot
  originalImage?: string
  originalGallery?: string[]
}
export function minimumTesterUnitsError(value:string):string|null {
  const text=value.trim(),units=Number(text)
  return /^\d+$/.test(text)&&Number.isSafeInteger(units)&&units>=2&&units<=2147483647
    ? null : 'Minimum tester units required must be a whole number of 2 or more.'
}
export function toPackPayload(draft: PackDraft): PackSave {
  const gallery=draft.gallery.split('\n').map(v=>v.trim()).filter(Boolean)
  const imageError=fiveImageCollectionError(draft.image,gallery)
  const imageChanged=!draft.id || draft.image!==draft.originalImage || JSON.stringify(gallery)!==JSON.stringify(draft.originalGallery)
  if(imageChanged && imageError) throw new Error(imageError)
  if(draft.members.length>100) throw new Error('A pack definition supports at most 100 tester memberships.')
  const definition:Record<string,unknown>={mode:draft.mode,manualAvailable:draft.manualAvailable}
  if(draft.mode==='fixed') {
    definition.fixedRegularPrice=Number(draft.regular);definition.fixedSalePrice=draft.sale?Number(draft.sale):null
    if (draft.scheduleEdits) {
      const patch=validatedSalePatch({...draft.pricing,regularPrice:Number(draft.regular),salePrice:draft.sale?Number(draft.sale):null},draft.scheduleEdits)
      definition.fixedSalePrice=patch.salePrice
      if(Object.hasOwn(patch,'saleStartsAt')) definition.fixedSaleStartsAt=patch.saleStartsAt
      if(Object.hasOwn(patch,'saleEndsAt')) definition.fixedSaleEndsAt=patch.saleEndsAt
    }
    definition.components=draft.members.map(m=>({testerVariantId:m.testerVariantId,quantityPerPack:m.quantityPerPack??1,displayOrder:m.displayOrder}))
  } else {
    const minimumText=(draft.minimum ?? '2').trim()
    const minimum=Number(minimumText)
    const minimumError=minimumTesterUnitsError(minimumText)
    if(minimumError) throw new Error(minimumError)
    if(draft.maximum && Number(draft.maximum)<minimum) throw new Error('Maximum tester units must be at least the configured minimum.')
    definition.minimumUnits=minimum;definition.maximumUnits=draft.maximum?Number(draft.maximum):null
    definition.allowedVariants=draft.members.map(m=>({testerVariantId:m.testerVariantId,active:m.active??true,displayOrder:m.displayOrder}))
  }
  const payload:PackSave={product:{name:draft.name,slug:draft.slug,sku:draft.sku,image:draft.image,gallery,description:draft.description,shortDescription:draft.shortDescription,scentFamily:draft.scentFamily,categoryId:draft.categoryId||null,status:draft.status},definition,...(draft.id?{expectedRevision:draft.catalogRevision,expectedDefinitionRevision:draft.definitionRevision}:{})}
  if(new TextEncoder().encode(JSON.stringify(payload)).length>32768) throw new Error('Catalog request exceeds 32 KiB.')
  return payload
}

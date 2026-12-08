import {AdminBulkSales} from './AdminBulkSales'
import { Edit, Plus, Search, Trash2 } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminProductsApi, productErrorMessage } from '../services/adminProductsApi'
import { adminCategoriesApi, categoryErrorMessage } from '../services/adminCategoriesApi'
import { selectableCategories } from '../services/adminCategoryContract'
import { adminCollectionsApi, collectionErrorMessage } from '../services/adminCollectionsApi'
import { adminMediaApi, mediaErrorMessage, secureMediaUrl } from '../services/adminMediaApi'
import { cn } from '../utils/cn'
import { AdminEmptyState, AdminStatusBadge } from './AdminUi'
import { AdminMediaUploader } from './AdminMediaUploader'
import { AdminVideoUploader } from './AdminVideoUploader'
import { useAdminAuth } from './AdminAuthProvider'
import type { AdminField, AdminResourceConfig } from './adminConfig'
import { resourceConfigs } from './adminConfig'
import {SaleScheduleFields} from './SaleScheduleFields'
import type {AdminSaleSnapshot} from '../services/saleSchedule'
import {useSaleSchedulingCapability} from '../services/saleSchedulingCapability'
import {fiveImageCollectionError} from '../services/fiveImageCollection'
import { distinctProductImageCount, productMediaLimits } from '../services/productMediaLimits'
import { AdminProductTagField } from './AdminProductTagField'
import { AdminFragranceCopy } from './AdminFragranceCopy'
import { AdminProductFilters, AdminProductSummary, AdminProductTable, defaultProductFilters } from './AdminProductListing'
import type { ProductListingFilters } from './AdminProductListing'
import type { AdminProductPage, ProductListOptions } from '../services/adminProductsApi'
import { AdminSourceFragranceSelector } from './AdminSourceFragranceSelector'
import { AdminCategoryFormSections, AdminCategorySummary, AdminCategoryTable } from './AdminCategoryManagement'
import type { AdminCategoryListResponse } from '../services/adminCategoriesApi'
import './AdminProducts.css'

type AdminRecord = Record<string, unknown> & { id?: string }

const NOTE_PRESETS: Record<string, string[]> = {
  'notes.top': ['Bergamot', 'Lemon', 'Saffron', 'Cardamom', 'Apple', 'Lavender', 'Pink Pepper', 'Grapefruit', 'Mint'],
  'notes.middle': ['Rose', 'Jasmine', 'Oud', 'Nutmeg', 'Cinnamon', 'Cedarwood', 'Amberwood', 'Iris', 'Geranium'],
  'notes.base': ['Amber', 'Musk', 'Sandalwood', 'Vanilla', 'Leather', 'Patchouli', 'Vetiver', 'Tonka Bean', 'Oakmoss'],
  'tags': ['Best Seller', 'Signature Perfume', 'Long Lasting', 'Gift Set', 'Unisex', 'Attar Oil', 'Woody Notes', 'Fresh Scent'],
  'occasion': ['Evening / Formal', 'Daily / Office', 'Date Night', 'Special Events', 'All Season', 'Summer Fresh', 'Winter Warmth'],
}

const PRODUCT_EDITOR_SECTIONS = [
  {id:'basic',title:'Basic Information',fields:['commerceKind','name','slug','sku','categoryId','bottleSize','sourceProductId','shortDescription','description']},
  {id:'pricing',title:'Pricing & Inventory',fields:['price','salePrice','oldPrice','stockQuantity','testerAvailable']},
  {id:'fragrance',title:'Fragrance Profile',fields:['scentFamily','gender','concentration','longevity','occasion','inspiredBy','notes.top','notes.middle','notes.base']},
  {id:'media',title:'Media & Gallery',fields:['image','gallery','imageAlt']},
  {id:'appearance',title:'Card Appearance',fields:['cardImage','cardHoverImage','cardBackgroundColor']},
  {id:'merchandising',title:'Merchandising & Variations',fields:['tags','badge','variations','isFeatured','isBestSeller','isNewArrival','isPremium','isAttar']},
  {id:'publishing',title:'SEO & Publishing',fields:['seoTitle','seoDescription','status']},
]
const PRODUCT_FLAG_HELP:Record<string,string>={isFeatured:'Highlights this product in featured placements.',isBestSeller:'Marks this product as a configured best seller.',isNewArrival:'Includes this product in new-arrival placements.',isPremium:'Marks the product as part of the luxury / premium range.',isAttar:'Preserves the product’s Attar classification independently of its category.',testerAvailable:'Manual tester purchasing availability. Stock and ordering restrictions still apply.'}

export function AdminResourcePage() {
  const { resource = 'products' } = useParams()
  return <AdminResourceManager resource={resource} />
}

export function AdminResourceManager({ resource }: { resource: string }) {
  const config = resourceConfigs[resource]

  if (!config) {
    return (
      <AdminShellTitle title="Admin Resource" eyebrow="Missing">
        <p className="rounded-lg border border-champagne/25 bg-ivory p-5 text-burgundy">
          This admin resource is not configured.
        </p>
      </AdminShellTitle>
    )
  }

  if (!['products', 'categories', 'collections'].includes(config.endpoint)) {
    return (
      <section className="space-y-5">
        <AdminShellTitle title={config.label} eyebrow="Integration pending" />
        <div className="admin-state" role="status">
          <p className="font-serif text-2xl font-semibold text-burgundy">{config.label} is unavailable</p>
          <p className="mt-2">Production integration for {config.label.toLowerCase()} is pending. This module is currently unavailable.</p>
        </div>
      </section>
    )
  }

  return <ConfiguredResourcePage key={config.endpoint} config={config} />
}

function ConfiguredResourcePage({ config }: { config: AdminResourceConfig }) {
  const isProduct = config.endpoint === 'products'
  const isCategory = config.endpoint === 'categories'
  const isCollection = config.endpoint === 'collections'
  const isDedicated = isProduct || isCategory || isCollection
  const [searchParams]=useSearchParams()
  const categoryFromUrl=isProduct?searchParams.get('categoryId')??'':''
  const validCategoryFromUrl=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(categoryFromUrl)?categoryFromUrl:''
  const { can, refreshSession } = useAdminAuth()
  const canEdit = isProduct
    ? can('products:manage')
    : isCategory
      ? can('categories:manage')
      : isCollection
        ? can('collections:manage')
        : true
  const [items, setItems] = useState<AdminRecord[]>([])
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [productFilters,setProductFilters]=useState<ProductListingFilters>(()=>({...defaultProductFilters,categoryId:validCategoryFromUrl}))
  const [categorySummary,setCategorySummary]=useState<AdminCategoryListResponse['summary']>()
  useEffect(()=>{if(isProduct){setProductFilters(current=>current.categoryId===validCategoryFromUrl?current:{...current,categoryId:validCategoryFromUrl});setPage(1)}},[isProduct,validCategoryFromUrl])
  const [productSummary,setProductSummary]=useState<AdminProductPage['summary']>()
  const [productCategories,setProductCategories]=useState<{id:string;name:string}[]>([])
  const [productCategoryError,setProductCategoryError]=useState('')
  useEffect(()=>{
    if(!isProduct)return
    let active=true
    adminCategoriesApi.list({status:'All'}).then(rows=>{if(active)setProductCategories(rows.map(({id,name})=>({id,name})))}).catch(cause=>{if(active)setProductCategoryError(categoryErrorMessage(cause))})
    return()=>{active=false}
  },[isProduct])
  const loadSequence = useRef(0)
  const [editingItem, setEditingItem] = useState<AdminRecord | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const searchQuery = isDedicated ? debouncedQuery : query

  useEffect(() => {
    if (!isDedicated) return
    const timeout = window.setTimeout(() => setDebouncedQuery(query), 300)
    return () => window.clearTimeout(timeout)
  }, [isDedicated, query])

  const load = useCallback(async () => {
    const sequence = ++loadSequence.current
    setIsLoading(true)
    setError('')
    try {
      if (isProduct) {
        const [sortBy,sortDirection]=productFilters.sort.split(':') as [ProductListOptions['sortBy'],ProductListOptions['sortDirection']]
        const result = await adminProductsApi.list({ page, pageSize: productFilters.pageSize, search: searchQuery, status: statusFilter,
          categoryId:productFilters.categoryId||undefined,productType:productFilters.productType||undefined,stock:productFilters.stock||undefined,sortBy,sortDirection,includeSummary:true })
        if (sequence !== loadSequence.current) return
        if (page > 1 && result.totalPages < page) {
          setPage(Math.max(1, result.totalPages))
          return
        }
        setItems(result.items)
        setTotal(result.total)
        setTotalPages(result.totalPages)
        setProductSummary(result.summary)
      } else if (isCategory) {
        const result = await adminCategoriesApi.listWithSummary({ search: searchQuery, status: statusFilter })
        if (sequence !== loadSequence.current) return
        setItems(result.items)
        setTotal(result.total)
        setCategorySummary(result.summary)
      } else if (isCollection) {
        const result = await adminCollectionsApi.list({ search: searchQuery, status: statusFilter })
        if (sequence !== loadSequence.current) return
        setItems(result)
        setTotal(result.length)
      }
    } catch (err) {
      if (err instanceof AdminAuthError && err.status === 401) void refreshSession().catch(() => {})
      if (sequence === loadSequence.current) {
        setError(
          isProduct
            ? productErrorMessage(err)
            : isCategory
              ? categoryErrorMessage(err)
              : isCollection
                ? collectionErrorMessage(err)
                : err instanceof Error
                  ? err.message
                  : 'Unable to load admin data.'
        )
      }
    } finally {
      if (sequence === loadSequence.current) setIsLoading(false)
    }
  }, [isCategory, isCollection, isProduct, page, refreshSession, searchQuery, statusFilter, productFilters])

  useEffect(() => {
    void load()
  }, [load])

  const filteredItems = useMemo(() => {
    if (isDedicated) return items
    return items.filter((item) => {
      const matchesStatus =
        statusFilter === 'All' || String(item.status ?? item.enabled ?? '') === statusFilter
      const matchesQuery =
        !query || JSON.stringify(item).toLowerCase().includes(query.toLowerCase())
      return matchesStatus && matchesQuery
    })
  }, [isDedicated, items, query, statusFilter])

  const openAdd = () => {
    setEditingItem(null)
    setIsFormOpen(true)
  }

  const openEdit = async (item: AdminRecord) => {
    if (!item.id) {
      setEditingItem(item)
      setIsFormOpen(true)
      return
    }
    if (isProduct) {
      try {
        setEditingItem(await adminProductsApi.get(item.id))
        setIsFormOpen(true)
      } catch (err) {
        if (err instanceof AdminAuthError && err.status === 401) void refreshSession().catch(() => {})
        setError(productErrorMessage(err))
      }
    } else if (isCategory) {
      try {
        setEditingItem(await adminCategoriesApi.get(item.id))
        setIsFormOpen(true)
      } catch (err) {
        if (err instanceof AdminAuthError && err.status === 401) void refreshSession().catch(() => {})
        setError(categoryErrorMessage(err))
      }
    } else if (isCollection) {
      try {
        setEditingItem(await adminCollectionsApi.get(item.id))
        setIsFormOpen(true)
      } catch (err) {
        if (err instanceof AdminAuthError && err.status === 401) void refreshSession().catch(() => {})
        setError(collectionErrorMessage(err))
      }
    } else {
      setEditingItem(item)
      setIsFormOpen(true)
    }
  }

  const remove = async (item: AdminRecord) => {
    if(isCategory&&item.canDelete!==true){setError('Category deletion is unavailable to protect existing product, coupon and other category dependencies.');return}
    const title = String(item.name ?? item.title ?? item.code ?? item.email ?? config.singular)
    const confirmed = window.confirm(
      isProduct
        ? `Archive "${title}"? It will be removed from the public storefront.`
        : `Delete "${title}"? This cannot be undone.`
    )
    if (!confirmed) return
    if (!item.id) return
    try {
      if (isProduct) {
        await adminProductsApi.archive(item.id)
        setSuccess('Product archived.')
      } else if (isCategory) {
        const res = await adminCategoriesApi.delete(item.id)
        if (res.archived) {
          setSuccess(`"${title}" is referenced by existing products and has been archived instead of deleted.`)
        } else {
          setSuccess(`Category "${title}" deleted.`)
        }
      } else if (isCollection) {
        const res = await adminCollectionsApi.delete(item.id)
        if (res.archived) {
          setSuccess(`"${title}" is referenced by existing products and has been archived instead of deleted.`)
        } else {
          setSuccess(`Collection "${title}" deleted.`)
        }
      }
      await load()
    } catch (err) {
      if (err instanceof AdminAuthError && err.status === 401) void refreshSession().catch(() => {})
      setError(
        isProduct
          ? productErrorMessage(err)
          : isCategory
            ? categoryErrorMessage(err)
            : isCollection
              ? collectionErrorMessage(err)
              : err instanceof Error
                ? err.message
                : 'Unable to delete record.'
      )
    }
  }

  return (
    <div className={cn('space-y-5',isProduct&&'admin-products-module')}>
      <AdminShellTitle title={config.label} eyebrow="Admin Management">
        {!config.readOnly && canEdit && (
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" />
            Add {config.singular}
          </Button>
        )}
      </AdminShellTitle>

      {isProduct&&<AdminProductSummary summary={productSummary}/>}
      {isCategory&&<AdminCategorySummary summary={categorySummary}/>}
      {isProduct?<><AdminProductFilters search={query} status={statusFilter} filters={productFilters} categories={productCategories}
        onSearch={value=>{setQuery(value);setPage(1)}} onStatus={value=>{setStatusFilter(value);setPage(1)}}
        onChange={patch=>{setProductFilters(current=>({...current,...patch}));setPage(1)}}
        onReset={()=>{setQuery('');setDebouncedQuery('');setStatusFilter('All');setProductFilters(defaultProductFilters);setPage(1)}}/>
        {productCategoryError&&<p role="alert" className="admin-error">Category filters could not be loaded: {productCategoryError}</p>}
      </>:<div className="admin-panel p-4">
        <div className={cn('grid gap-3', isCategory ? 'lg:grid-cols-[minmax(0,1fr)_180px_auto]' : isDedicated ? 'lg:grid-cols-[1fr_180px]' : 'lg:grid-cols-[1fr_180px_auto]')}>
          <label className="admin-search flex h-11 items-center gap-3 rounded-lg border border-champagne/35 bg-white px-4">
            <Search className="h-4 w-4 text-oldgold" />
            <input
              aria-label={`Search ${config.label.toLowerCase()}`}
              maxLength={isCategory?100:undefined}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              onChange={(event) => { setQuery(event.target.value); if (isDedicated) setPage(1) }}
              placeholder={`Search ${config.label.toLowerCase()}...`}
              value={query}
            />
          </label>
          <select
            aria-label={`Filter ${config.label.toLowerCase()} by status`}
            className="h-11 rounded-lg border border-champagne/35 bg-white px-4 text-sm font-bold outline-none"
            onChange={(event) => { setStatusFilter(event.target.value); if (isDedicated) setPage(1) }}
            value={statusFilter}
          >
            <option>All</option>
            <option>Published</option>
            <option>Draft</option>
            {isDedicated && <option>Unpublished</option>}
            {isDedicated && <option>Archived</option>}
            {!isDedicated && <option>Active</option>}
            {!isDedicated && <>
            <option>Inactive</option>
            <option>Approved</option>
            <option>Pending</option>
            <option>Rejected</option>
            <option>Unread</option>
            <option>Read</option>
            <option>true</option>
            <option>false</option>
            </>}
          </select>
          {isCategory&&<button type="button" className="admin-button-secondary" onClick={()=>{setQuery('');setDebouncedQuery('');setStatusFilter('All');setPage(1)}}>Reset Filters</button>}
        </div>
      </div>}

      {isProduct && canEdit && <AdminBulkSales scope="products" items={filteredItems.map(item => ({id:item.id, name:String(item.name ?? item.id)}))} />}

      {error && <Alert tone="error">{error}</Alert>}
      {success && <Alert tone="success">{success}</Alert>}

      <div className={cn('admin-panel',isProduct?'admin-product-table-panel':'overflow-hidden')}>
        {isLoading ? (
          <div className="admin-state" role="status">Loading {config.label.toLowerCase()}...</div>
        ) : !error && filteredItems.length === 0 ? (
          <AdminEmptyState title={config.endpoint === 'collections' ? 'No collections found' : 'No records found'} detail="Use search or status filters to narrow your results." />
        ) : isProduct ? <AdminProductTable items={filteredItems} canEdit={canEdit} onEdit={item=>void openEdit(item)} onArchive={item=>void remove(item)}/> : isCategory ? <AdminCategoryTable items={filteredItems} canEdit={canEdit} canBrowseProducts={can('products:read')} onEdit={item=>void openEdit(item)} onDelete={item=>void remove(item)}/> : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-marble text-xs uppercase tracking-[0.16em] text-oldgold">
                <tr>
                  {config.columns.map((column) => (
                    <th className="px-4 py-3" key={column}>{toLabel(column)}</th>
                  ))}
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne/20">
                {filteredItems.map((item) => (
                  <tr className="hover:bg-marble/55" key={item.id}>
                    {config.columns.map((column) => (
                      <td className="max-w-[260px] px-4 py-4 align-top" key={column}>
                        <CellValue column={column} value={getPath(item, column)} />
                      </td>
                    ))}
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-2">
                        {!config.readOnly && canEdit && (
                          <Button size="sm" variant="outline" onClick={() => void openEdit(item)}>
                            <Edit className="h-4 w-4" />
                            Edit
                          </Button>
                        )}
                        {!config.readOnly && canEdit && ((!isDedicated) || item.status !== 'Archived') && (
                          <Button size="sm" variant="ghost" onClick={() => void remove(item)}>
                            <Trash2 className="h-4 w-4" />
                            {isProduct ? 'Archive Product' : 'Delete'}
                          </Button>
                        )}
                        {config.endpoint === 'contact-messages' && (
                          <a className="text-sm font-bold text-burgundy" href={`mailto:${item.email}`}>
                            Reply
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isProduct && !isLoading && total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-brownroyal">
          <span>{total} products · Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button disabled={page <= 1} onClick={() => setPage((current) => current - 1)} size="sm" variant="outline">Previous</Button>
            <Button disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)} size="sm" variant="outline">Next</Button>
          </div>
        </div>
      )}

      {isFormOpen && (
        <AdminRecordForm
          config={config}
          initialValue={editingItem}
          onClose={() => setIsFormOpen(false)}
          onSaved={(message) => {
            setSuccess(message)
            setIsFormOpen(false)
            void load()
          }}
        />
      )}
    </div>
  )
}

function AdminRecordForm({
  config,
  initialValue,
  onClose,
  onSaved,
}: {
  config: AdminResourceConfig
  initialValue: AdminRecord | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const { refreshSession } = useAdminAuth()
  const [form, setForm] = useState<AdminRecord>(() => ({
    ...(initialValue ?? createDefaultRecord(config.fields)),
    ...(!initialValue && config.endpoint === 'products' ? {status:'Draft'} : {}),
    ...(initialValue && config.endpoint === 'products' ? {variantEditBaseline:structuredClone(Object.fromEntries(['price','salePrice','stockQuantity','sku','bottleSize','variations'].map(key=>[key,initialValue[key]])))} : {}),
    ...(!initialValue && config.endpoint === 'categories' ? { active: true, status:'Draft' } : {}),
  } as AdminRecord))
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingMedia, setIsUploadingMedia] = useState(false)
  const [isUploadingVideo, setIsUploadingVideo] = useState(false)
  const [mediaClaimPending, setMediaClaimPending] = useState(false)
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([])
  const [categoryError, setCategoryError] = useState('')
  const [categoryLoading, setCategoryLoading] = useState(config.endpoint === 'products')
  const [activeSection,setActiveSection]=useState('basic')
  const [invalidSections,setInvalidSections]=useState<string[]>([])
  const initialForm=useRef(JSON.stringify(form))
  const dialog=useRef<HTMLDivElement>(null)
  const closeAction=useRef<()=>void>(()=>{})
  const productEditor=config.endpoint==='products'
  const categoryEditor=config.endpoint==='categories'
  const containedEditor=productEditor||categoryEditor
  useEffect(()=>{
    if(!containedEditor)return
    const beforeUnload=(event:BeforeUnloadEvent)=>{if(JSON.stringify(form)!==initialForm.current){event.preventDefault();event.returnValue=''}}
    window.addEventListener('beforeunload',beforeUnload)
    return()=>window.removeEventListener('beforeunload',beforeUnload)
  },[form,containedEditor])
  useEffect(()=>{
    if(!containedEditor)return
    const previousFocus=document.activeElement as HTMLElement|null
    const previousOverflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    dialog.current?.focus()
    const keydown=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();closeAction.current();return}
      if(event.key!=='Tab')return
      const focusable=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')??[]).filter(element=>element.getClientRects().length>0)
      const first=focusable[0],last=focusable[focusable.length-1]
      if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){event.preventDefault();last?.focus()}
      else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===dialog.current)){event.preventDefault();first?.focus()}
    }
    document.addEventListener('keydown',keydown)
    return()=>{document.body.style.overflow=previousOverflow;document.removeEventListener('keydown',keydown);previousFocus?.focus()}
  },[containedEditor])

  useEffect(() => {
    if (config.endpoint !== 'products') return
    let active = true
    adminCategoriesApi.list({ active: 'true', status: 'Published' })
      .then((result) => {
        if (!active) return
        setCategories(selectableCategories(result).map(({ id, name }) => ({ id, name })))
      })
      .catch((err) => {
        if (active) setCategoryError(categoryErrorMessage(err))
      })
      .finally(() => { if (active) setCategoryLoading(false) })
    return () => { active = false }
  }, [config.endpoint])

  const setValue = (field: AdminField, value: unknown) => {
    if (field.name === 'commerceKind' && (initialValue?.id || form.id)) return
    setForm((current) => {
      const next = setPath(current, field.name, value)
      return field.name === 'commerceKind' && value === 'tester' ? {...next,bottleSize:'5 ml',variations:[],testerAvailable:true} : next
    })
  }

  const stagedMediaRef = useRef(new Map<string, string>())
  const activeUploadsRef = useRef(0)
  const isTester = config.endpoint === 'products' && form.commerceKind === 'tester'

  const onUploadMedia = async (fieldName: string, file: File, replaceUrl?: string): Promise<string> => {
    const mediaType =
      fieldName === 'image'
        ? 'main'
        : fieldName === 'cardImage'
          ? 'card'
          : fieldName === 'cardHoverImage'
            ? 'cardHover'
            : 'gallery'

    const productId = isTester ? undefined : initialValue?.id ? String(initialValue.id) : (form.id ? String(form.id) : undefined)
    activeUploadsRef.current += 1
    setIsUploadingMedia(true)
    try {
      const res = await adminMediaApi.upload(file, {
        productId,
        mediaType,
        altText: `${String(getPath(form, 'name') || 'Product')} ${fieldName}`,
        expectedRevision: productId ? String(form.catalogRevision ?? initialValue?.catalogRevision ?? '') || undefined : undefined,
        replaceUrl: replaceUrl || (productId && mediaType !== 'gallery' ? String(getPath(form, fieldName) || '') : undefined),
      })
      if (res.catalogRevision) setForm((current) => ({ ...current, catalogRevision: res.catalogRevision }))
      const uploadedUrl = secureMediaUrl(res)
      if (!productId && !res.uploadToken) throw new Error('Upload could not be attached to a new product.')
      if (fieldName !== 'gallery') {
        const previousUrl = String(getPath(form, fieldName) || '')
        const previousToken = stagedMediaRef.current.get(previousUrl)
        if (previousToken && previousUrl !== uploadedUrl && !isTester) {
          await adminMediaApi.deleteStaged(previousToken)
          stagedMediaRef.current.delete(previousUrl)
        }
      }
      if (res.uploadToken) stagedMediaRef.current.set(res.secureUrl, res.uploadToken)
      if (fieldName === 'image') {
        if (!isTester) setForm((current) => ({
          ...current,
          gallery: [...new Set([
            ...(Array.isArray(current.gallery) ? current.gallery.filter((url) => url !== current.image) : []),
            uploadedUrl,
          ])],
        }))
      } else if (fieldName === 'gallery') {
        if (!isTester) setForm((current) => current.image ? current : { ...current, image: uploadedUrl })
      }
      const previousMediaUrl = replaceUrl || (mediaType !== 'gallery' ? String(getPath(form, fieldName) || '') : '')
      if (productId && previousMediaUrl && previousMediaUrl !== uploadedUrl) {
        setForm((current) => ({
          ...current,
          image: current.image === previousMediaUrl ? uploadedUrl : current.image,
          cardImage: current.cardImage === previousMediaUrl ? uploadedUrl : current.cardImage,
          cardHoverImage: current.cardHoverImage === previousMediaUrl ? uploadedUrl : current.cardHoverImage,
          gallery: Array.isArray(current.gallery)
            ? current.gallery.map((url) => url === previousMediaUrl ? uploadedUrl : url)
            : current.gallery,
        }))
      }
      return uploadedUrl
    } catch (err) {
      throw new Error(mediaErrorMessage(err))
    } finally {
      activeUploadsRef.current -= 1
      setIsUploadingMedia(activeUploadsRef.current > 0)
    }
  }

  const onDeleteMedia = async (_fieldName: string, imageUrl: string): Promise<void> => {
    const stagedToken = stagedMediaRef.current.get(imageUrl)
    if (stagedToken) {
      await adminMediaApi.deleteStaged(stagedToken)
      stagedMediaRef.current.delete(imageUrl)
    } else {
      const productId = initialValue?.id ? String(initialValue.id) : (form.id ? String(form.id) : undefined)
      if (!isTester && productId && (imageUrl.startsWith('https://res.cloudinary.com') || imageUrl.includes('royal-fusion'))) {
        const result = await adminMediaApi.delete({ productId, secureUrl: imageUrl })
        if (result.catalogRevision) setForm((current) => ({ ...current, catalogRevision: result.catalogRevision }))
      }
    }
    setForm((current) => {
      const gallery = Array.isArray(current.gallery) ? current.gallery.filter((url) => url !== imageUrl) : []
      return {
        ...current,
        gallery,
        ...(current.image === imageUrl ? { image: isTester ? '' : gallery[0] || '' } : {}),
        ...(current.cardImage === imageUrl ? { cardImage: '' } : {}),
        ...(current.cardHoverImage === imageUrl ? { cardHoverImage: '' } : {}),
      }
    })
  }

  const handleClose = () => {
    if (isSaving || activeUploadsRef.current > 0 || isUploadingVideo) return
    if (mediaClaimPending) { setError('Finish media attachment by saving again before closing.'); return }
    if(containedEditor&&JSON.stringify(form)!==initialForm.current&&!window.confirm(`Discard unsaved ${config.singular.toLowerCase()} changes?${productEditor?' Uploaded or removed media already processed by the existing media service will not be undone.':''}`))return
    if ((!form.id || isTester) && stagedMediaRef.current.size) {
      const tokens = [...stagedMediaRef.current.values()]
      stagedMediaRef.current.clear()
      void Promise.allSettled(tokens.map((token) => adminMediaApi.deleteStaged(token)))
    }
    onClose()
  }
  closeAction.current=handleClose

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setInvalidSections([])
    if (activeUploadsRef.current > 0 || isUploadingVideo) {
      setError('Wait for media uploads to finish before saving.')
      return
    }
    try {
      if(productEditor){
        const invalid=Array.from(event.currentTarget.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea')).filter(control=>!control.validity.valid)
        if(invalid.length){
          const sections=[...new Set(invalid.map(control=>control.closest<HTMLElement>('[data-product-section]')?.dataset.productSection).filter((value):value is string=>Boolean(value)))]
          setInvalidSections(sections);if(sections[0])setActiveSection(sections[0]);setError('Complete the highlighted sections before saving.')
          requestAnimationFrame(()=>invalid[0]?.focus());return
        }
      }
      const payload = normalizePayload(config.fields, form)
      const validationErrors = validateAdminRecord(config, payload)
      if (isTester) {
        const gallery = Array.isArray(payload.gallery) ? payload.gallery.map(String) : []
        const changed = !initialValue || payload.image !== initialValue.image ||
          JSON.stringify(gallery) !== JSON.stringify(initialValue.gallery ?? []) ||
          payload.cardImage !== initialValue.cardImage || payload.cardHoverImage !== initialValue.cardHoverImage
        if (changed) {
          const imageError = fiveImageCollectionError(String(payload.image ?? ''), gallery)
          if (imageError) validationErrors.push(imageError)
          const allowed = new Set([payload.image, ...gallery])
          if ([payload.cardImage, payload.cardHoverImage].some(url => url && !allowed.has(url))) {
            validationErrors.push('Tester card images must use the main or gallery images.')
          }
        }
      }
      if (validationErrors.length > 0) {
        if(productEditor){
          const text=validationErrors.join(' ').toLowerCase()
          const sections=PRODUCT_EDITOR_SECTIONS.filter(section=>section.fields.some(name=>text.includes(name.toLowerCase())||text.includes(config.fields.find(field=>field.name===name)?.label.toLowerCase()??'__no_field__'))).map(section=>section.id)
          if(/price|stock|sale/.test(text)&&!sections.includes('pricing'))sections.push('pricing')
          if(/image|gallery|media/.test(text)&&!sections.includes('media'))sections.push('media')
          setInvalidSections(sections);if(sections[0])setActiveSection(sections[0])
        }
        setError(validationErrors.join(' '))
        return
      }

      setIsSaving(true)
      if (initialValue || (config.endpoint === 'products' && form.id)) {
        if (config.endpoint === 'products') {
          const productId = String(initialValue?.id || form.id)
          const saved=await adminProductsApi.update(productId, { ...payload, expectedRevision: String(form.catalogRevision ?? initialValue?.catalogRevision ?? '') })
          if(isTester) setForm(current=>({...current,catalogRevision:saved.catalogRevision}))
          try {
            if(isTester && stagedMediaRef.current.size) setMediaClaimPending(true)
            for (const [secureUrl, uploadToken] of stagedMediaRef.current) {
              if(isTester && ![payload.image,...(Array.isArray(payload.gallery)?payload.gallery:[])].includes(secureUrl)) await adminMediaApi.deleteStaged(uploadToken)
              else await adminMediaApi.claim(productId, uploadToken)
              stagedMediaRef.current.delete(secureUrl)
            }
            setMediaClaimPending(false)
          } catch (err) {
            setError(`Product saved, but media attachment failed: ${mediaErrorMessage(err)} Save again to retry.`)
            return
          }
        }
        else if (config.endpoint === 'categories') await adminCategoriesApi.update(String(initialValue?.id), payload)
        else if (config.endpoint === 'collections') await adminCollectionsApi.update(String(initialValue?.id), payload)
        onSaved(`${config.singular} updated.`)
      } else {
        if (config.endpoint === 'products') {
          const created = await adminProductsApi.create(payload)
          if (stagedMediaRef.current.size > 0) {
            setForm((current) => ({ ...current, id: created.id, catalogRevision: created.catalogRevision }))
            try {
              if(isTester) setMediaClaimPending(true)
              for (const [secureUrl, uploadToken] of stagedMediaRef.current) {
                if(isTester && ![payload.image,...(Array.isArray(payload.gallery)?payload.gallery:[])].includes(secureUrl)) await adminMediaApi.deleteStaged(uploadToken)
                else await adminMediaApi.claim(created.id, uploadToken)
                stagedMediaRef.current.delete(secureUrl)
              }
              setMediaClaimPending(false)
            } catch (err) {
              setError(`Product created (ID: ${created.id}), but media attachment failed: ${mediaErrorMessage(err)} Save again to retry.`)
              return
            }
          }
          onSaved(`${config.singular} created.`)
        } else if (config.endpoint === 'categories') {
          await adminCategoriesApi.create(payload)
          onSaved(`${config.singular} created.`)
        } else if (config.endpoint === 'collections') {
          await adminCollectionsApi.create(payload)
          onSaved(`${config.singular} created.`)
        }
      }
    } catch (err) {
      if (err instanceof AdminAuthError && err.status === 401) void refreshSession().catch(() => {})
      if(productEditor&&err instanceof SyntaxError){setInvalidSections(['merchandising']);setActiveSection('merchandising')}
      setError(
        config.endpoint === 'products'
          ? productErrorMessage(err)
          : config.endpoint === 'categories'
            ? categoryErrorMessage(err)
            : config.endpoint === 'collections'
              ? collectionErrorMessage(err)
              : err instanceof Error
                ? err.message
                : 'Unable to save.'
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className={cn('fixed inset-0 z-[70] bg-brownroyal/55 p-4 backdrop-blur-sm',containedEditor?'admin-product-editor-overlay':'overflow-y-auto')}>
      <div ref={dialog} tabIndex={containedEditor?-1:undefined} role={containedEditor?'dialog':undefined} aria-modal={containedEditor?true:undefined} aria-labelledby={containedEditor?'admin-product-editor-title':undefined} className={cn('mx-auto rounded-lg border border-champagne/30 bg-ivory shadow-2xl',containedEditor?'admin-product-editor':'my-6 max-w-5xl',categoryEditor&&'admin-category-editor')}>
        <div className="flex items-center justify-between border-b border-champagne/25 px-5 py-4">
          <h2 id="admin-product-editor-title" className="font-serif text-3xl font-semibold text-burgundy">
            {initialValue || (config.endpoint === 'products' && form.id) ? `Edit ${config.singular}` : `Add ${config.singular}`}
          </h2>
          {containedEditor&&<AdminStatusBadge value={initialValue?.id||form.id?String(form.status||'Draft'):'Unsaved'}/>}
          <button className="admin-button-secondary" disabled={isSaving || isUploadingMedia || isUploadingVideo} onClick={handleClose} type="button">
            Close
          </button>
        </div>
        <form className={containedEditor?'admin-product-editor-form':'p-5 space-y-6'} noValidate={productEditor} onSubmit={handleSubmit}>
          <div className={containedEditor?'admin-product-editor-body':'space-y-6'}>
          <fieldset disabled={isSaving} className="min-w-0"><legend className="sr-only">{config.singular} fields</legend>
          {config.endpoint === 'products' ? (
            <ProductFormSections
              config={config}
              categories={categories}
              form={form}
              getPath={getPath}
              setForm={setForm}
              setValue={setValue}
              onUploadMedia={onUploadMedia}
              onDeleteMedia={onDeleteMedia}
              onRevisionChange={(revision) => setForm((current) => ({ ...current, catalogRevision: revision }))}
              onVideoBusyChange={setIsUploadingVideo}
              activeSection={activeSection} onSectionChange={setActiveSection} invalidSections={invalidSections}
            />
          ) : categoryEditor ? <AdminCategoryFormSections form={form} onChange={patch=>setForm(current=>({...current,...patch}))}/> : (
            <div className="grid gap-4 md:grid-cols-2">
              {config.fields.map((field) => (
                <AdminFormField
                  allowUpload={config.endpoint !== 'categories'}
                  field={field}
                  key={field.name}
                  onChange={(value) => setValue(field, value)}
                  onMainImageSelect={(image) => {
                    setForm((current) => ({
                      ...current,
                      mainImage: image,
                      image,
                    }))
                  }}
                  value={getPath(form, field.name)}
                />
              ))}
            </div>
          )}
          {categoryError && config.endpoint === 'products' && <Alert tone="error">{categoryError}</Alert>}
          {config.endpoint === 'products' && !categoryLoading && !categoryError && categories.length === 0 && (
            <p className="text-sm text-brownroyal/65">No published, active categories are available. Create one in <a className="font-bold text-burgundy underline" href="/admin/categories">Categories</a>, then reopen this form.</p>
          )}
          {error && !containedEditor && <Alert className="mt-5" tone="error">{error}</Alert>}
          </fieldset>
          </div>
          <div className={containedEditor?'admin-product-editor-footer':'mt-6 flex justify-end gap-3 border-t border-champagne/25 pt-4'}>
            {containedEditor&&error&&<Alert className="w-full" tone="error">{error}</Alert>}
            {containedEditor&&<p className="mr-auto text-xs text-brownroyal/70" role="status">{error?'Review the fields and save errors.':isUploadingMedia||isUploadingVideo?'Wait for media operations to finish.':'Changes apply only through the existing Save workflow.'}</p>}
            <Button disabled={isSaving || isUploadingMedia || isUploadingVideo} onClick={handleClose} variant="outline">Cancel</Button>
            <Button disabled={isSaving || isUploadingMedia || isUploadingVideo} type="submit">
              {isSaving ? 'Saving...' : containedEditor ? initialValue||form.id?'Save Changes':`Create ${config.singular}` : 'Save Record'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ProductFormSections({
  config,
  categories,
  form,
  getPath,
  setValue,
  setForm,
  onUploadMedia,
  onDeleteMedia,
  onRevisionChange,
  onVideoBusyChange,
  activeSection, onSectionChange, invalidSections,
}: {
  config: AdminResourceConfig
  categories: Array<{ id: string; name: string }>
  form: AdminRecord
  getPath: (source: Record<string, unknown>, path: string) => unknown
  setValue: (field: AdminField, value: unknown) => void
  setForm: React.Dispatch<React.SetStateAction<AdminRecord>>
  onUploadMedia?: (fieldName: string, file: File, replaceUrl?: string) => Promise<string>
  onDeleteMedia?: (fieldName: string, imageUrl: string) => Promise<void>
  onRevisionChange?: (revision: string) => void
  onVideoBusyChange?: (busy: boolean) => void
  activeSection:string
  onSectionChange:(value:string)=>void
  invalidSections:string[]
}) {
  const {can} = useAdminAuth()
  const scheduling = useSaleSchedulingCapability(can('products:manage'))
  const [showHoverPreview,setShowHoverPreview]=useState(false)
  const edits = (form.saleScheduleEdits ?? {}) as Record<string,AdminSaleSnapshot>
  const editSale = (id: string, patch: AdminSaleSnapshot) => setForm(current => ({...current,
    saleScheduleEdits:{...(current.saleScheduleEdits as Record<string,AdminSaleSnapshot> ?? {}),[id]:{...edits[id],...patch}},
  }))
  const sections = PRODUCT_EDITOR_SECTIONS

  const fieldMap = new Map(config.fields.map((f) => [f.name, f]))
  const imageLimit = productMediaLimits(form.commerceKind === 'tester' ? 'tester' : 'standard').images
  const galleryImages = Array.isArray(form.gallery) ? form.gallery.map(String) : []
  const imageCount = distinctProductImageCount({
    image: String(form.image ?? ''), gallery: galleryImages,
    cardImage: String(form.cardImage ?? ''), cardHoverImage: String(form.cardHoverImage ?? ''),
  })

  return (
    <div className="admin-product-sections">
      <div className="admin-product-tabs" role="tablist" aria-label="Product editor sections">{sections.map((section,index)=><button
        type="button" role="tab" key={section.id} id={`product-tab-${section.id}`} aria-controls={`product-panel-${section.id}`}
        aria-selected={activeSection===section.id} tabIndex={activeSection===section.id?0:-1}
        onClick={()=>onSectionChange(section.id)} onKeyDown={event=>{
          let next=index
          if(event.key==='ArrowRight')next=(index+1)%sections.length
          else if(event.key==='ArrowLeft')next=(index+sections.length-1)%sections.length
          else if(event.key==='Home')next=0
          else if(event.key==='End')next=sections.length-1
          else return
          event.preventDefault();onSectionChange(sections[next].id);document.getElementById(`product-tab-${sections[next].id}`)?.focus()
        }}>{section.title}{invalidSections.includes(section.id)&&<span className="admin-product-tab-error" aria-label="Contains validation errors">!</span>}</button>)}</div>
      {sections.map((section) => {
        const isTester = form.commerceKind === 'tester'
        const sectionFields = section.fields
          .map((fieldName) => fieldMap.get(fieldName))
          .filter((f): f is AdminField => Boolean(f) && (!['sourceProductId','testerAvailable'].includes(f?.name??'') || isTester))

        if (sectionFields.length === 0) return null

        const isPresentationSection = section.id==='appearance'
        const bgHex = String(getPath(form, 'cardBackgroundColor') || '#E7C78F')
        const defaultCardImg = String(getPath(form, 'cardImage') || getPath(form, 'image') || '')
        const hoverCardImg = String(getPath(form, 'cardHoverImage') || '')

        return (
          <fieldset className="admin-product-editor-panel" key={section.id} data-product-section={section.id} hidden={activeSection!==section.id}
            role="tabpanel" id={`product-panel-${section.id}`} aria-labelledby={`product-tab-${section.id}`} tabIndex={0}>
            <legend className="px-2 font-serif text-lg font-bold text-burgundy bg-ivory rounded border border-champagne/30">
              {section.title}
            </legend>
            {section.id==='basic'&&!form.id&&<details className="admin-product-expandable"><summary>Copy Fragrance Details <span>Optional · copy selected fields once</span></summary><AdminFragranceCopy form={form} setForm={setForm}/></details>}
            {section.id==='pricing'&&Array.isArray(form.variants)&&form.variants.length>0&&<details className="admin-product-expandable"><summary>Saved canonical variant pricing <span>{form.variants.length} variants · database snapshots</span></summary>{form.variants.map((variant:AdminSaleSnapshot&{id:string;optionValue?:string})=><SaleScheduleFields key={variant.id} sale={variant} label={`Variant ${variant.optionValue??variant.id}`} enabled={scheduling} edited={edits[variant.id]} onChange={patch=>editSale(variant.id,patch)}/>)}</details>}
            {section.id==='pricing'&&!scheduling&&<p className="text-xs leading-relaxed text-brownroyal/70">Scheduled-sale controls are unavailable. Existing immediate-sale editing remains available; saved schedule bounds are preserved unless the existing workflow explicitly clears the sale.</p>}
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              {['media','appearance'].includes(section.id) && (
                <div className="md:col-span-2 space-y-1" aria-live="polite">
                  <p className="text-sm text-brownroyal/70">
                    Images: {imageCount} / {imageLimit} distinct images selected · {Math.max(0, imageLimit - imageCount)} remaining. The main, gallery, card and hover slots share this allowance.
                  </p>
                  {imageCount > imageLimit && <p role="alert" className="text-sm text-burgundy">Existing media exceeds the new limit. Remove or reuse images before changing media.</p>}
                  {isTester && Boolean(form.image) && fiveImageCollectionError(String(form.image), Array.isArray(form.gallery) ? form.gallery.map(String) : []) && (
                    <p role="alert" className="text-sm text-burgundy">
                      {fiveImageCollectionError(String(form.image), Array.isArray(form.gallery) ? form.gallery.map(String) : [])} Correct the collection before saving image changes.
                    </p>
                  )}
                </div>
              )}
              {section.id==='media' && (
                <AdminVideoUploader productId={String(form.id ?? '') || undefined}
                  kind={form.commerceKind === 'tester' ? 'tester' : 'standard'}
                  onRevisionChange={onRevisionChange} onBusyChange={onVideoBusyChange} />
              )}
              {sectionFields.map((field) => field.name==='commerceKind' ? <label key={field.name} className="admin-field">Product type<select value={String(form.commerceKind||'standard')} disabled={Boolean(form.id)} onChange={event=>setValue(field,event.target.value)}><option value="standard">Perfume / Attar</option><option value="tester">Individual 5 ml tester</option></select><span className="text-xs font-normal text-brownroyal/65">Product type cannot change after creation.</span></label>
              :field.name==='sourceProductId'?<AdminSourceFragranceSelector key={field.name} value={String(form.sourceProductId||'')} currentProductId={form.id} onChange={value=>setValue(field,value)}/>
              :field.name==='variations'?<details key={field.name} className="admin-product-expandable md:col-span-2"><summary>Advanced · Variations JSON</summary><p className="text-xs text-brownroyal/70">Existing canonical variant validation and revision protection apply. This is the existing advanced interface.</p><AdminFormField field={field} value={getPath(form,field.name)} onChange={value=>setValue(field,value)}/></details>
              :field.type==='checkbox'?<div key={field.name} className="admin-product-toggle-row"><div><strong>{field.label}</strong><p>{PRODUCT_FLAG_HELP[field.name]}</p></div><button type="button" role="switch" aria-label={field.label} aria-checked={Boolean(getPath(form,field.name))} className="admin-product-toggle" onClick={()=>setValue(field,!getPath(form,field.name))}><span/></button></div>
              :field.name === 'categoryId' ? (
                <label key={field.name}>
                  <span className="mb-2 block text-sm font-bold text-brownroyal">Category</span>
                  <select
                    className="h-12 w-full rounded-full border border-champagne/35 bg-marble px-4 outline-none focus:border-burgundy"
                    onChange={(event) => setValue(field, event.target.value)}
                    value={String(getPath(form, 'categoryId') ?? '')}
                  >
                    <option value="">No category</option>
                    {Boolean(getPath(form, 'categoryId')) && !categories.some(({ id }) => id === getPath(form, 'categoryId')) && (
                      <option value={String(getPath(form, 'categoryId'))}>{String(getPath(form, 'category') || 'Current category')}</option>
                    )}
                    {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                </label>
              ) : ['tags','occasion', 'notes.top', 'notes.middle', 'notes.base'].includes(field.name) ? (
                <div className={field.name.startsWith('notes.')?'admin-product-note-group':undefined} key={field.name}><AdminProductTagField
                  label={field.label}
                  onChange={value => setValue(field, value)}
                  presets={NOTE_PRESETS[field.name]}
                  value={getPath(form, field.name)}
                /></div>
              ) : ['cardImage', 'cardHoverImage'].includes(field.name) ? (
                <div key={field.name} className="min-w-0"><label>
                  <span className="mb-2 block text-sm font-bold text-brownroyal">{field.name==='cardImage'?'Product Card Image':field.label}</span>
                  <select className="h-12 w-full rounded-lg border border-champagne/35 bg-white px-3 text-sm focus:border-burgundy"
                    value={String(getPath(form, field.name) ?? '')} onChange={event => setValue(field, event.target.value)}>
                    <option value="">{field.name==='cardHoverImage'?'No hover image':'No dedicated card image'}</option>
                    {[...new Set([form.image, ...(Array.isArray(form.gallery) ? form.gallery : [])].filter(Boolean))].map((url,index) => (
                      <option value={String(url)} key={String(url)}>{url===form.image?'Main image':`Gallery image ${index+(form.image?0:1)}`}</option>
                    ))}
                    {Boolean(getPath(form, field.name)) && ![form.image, ...(Array.isArray(form.gallery) ? form.gallery : [])].includes(getPath(form, field.name)) && (
                      <option value={String(getPath(form, field.name))}>{isTester?'Legacy image — select a current image to replace':'Current dedicated image'}</option>
                    )}
                  </select>
                </label>{!isTester&&<AdminFormField field={{...field,label:field.name==='cardImage'?'Upload a dedicated card image':'Upload a dedicated hover image',help:undefined}} value={getPath(form,field.name)} onChange={value=>setValue(field,value)} onUpload={onUploadMedia?(file,replaceUrl)=>onUploadMedia(field.name,file,replaceUrl):undefined} onDelete={onDeleteMedia?url=>onDeleteMedia(field.name,url):undefined} maxItems={getPath(form,field.name)?1:Math.min(1,Math.max(0,imageLimit-imageCount))} showUrlInput={false} productPresentation/>}</div>
              ) : (
                <AdminFormField
                  allowUpload={true}
                  field={field.name==='image'?{...field,type:'images',label:'Main product image'}:field.name==='cardImage'?{...field,label:'Product Card Image',help:'Dedicated product image on the selected card background.'}:field.name==='cardBackgroundColor'?{...field,help:'Select a preset or enter a custom HEX background color.'}:field}
                  key={field.name}
                  onChange={(value) => setValue(field, value)}
                  onDelete={onDeleteMedia ? (imageUrl) => onDeleteMedia(field.name, imageUrl) : undefined}
                  onMainImageSelect={(image) => {
                    setForm((current) => ({
                      ...current,
                      image,
                      ...(isTester ? {gallery: [
                        ...(Array.isArray(current.gallery) ? current.gallery.filter(url => url !== image) : []),
                        ...(current.image && current.image !== image ? [current.image] : []),
                      ]} : {}),
                    }))
                  }}
                  onUpload={onUploadMedia ? (file, replaceUrl) => onUploadMedia(field.name, file, replaceUrl) : undefined}
                  maxItems={field.name === 'gallery' ? galleryImages.length + Math.max(0, imageLimit - imageCount) : field.name==='image'?form.image?1:Math.min(1,Math.max(0,imageLimit-imageCount)):undefined}
                  showUrlInput={!isTester || !['image', 'gallery'].includes(field.name)}
                  productPresentation
                  value={getPath(form, field.name)}
                />
              ))}
              {section.id==='publishing'&&<div className="admin-product-seo-preview md:col-span-2"><p className="text-xs text-brownroyal/65">SEO title: {Array.from(String(form.seoTitle||'')).length} characters · Meta description: {Array.from(String(form.seoDescription||'')).length} characters</p><p className="text-xs text-brownroyal/65">Illustrative search-result preview · typically 50–60 title and 150–160 description characters</p><small>royal-fusion.com › {String(form.slug||'product')}</small><h4>{String(form.seoTitle||form.name||'Product title')}</h4><p>{String(form.seoDescription||form.shortDescription||'Add a meta description to preview the search snippet.')}</p></div>}
              {section.fields.includes('price') && !form.id && !Array.isArray(form.variants) && scheduling && (
                <SaleScheduleFields sale={{regularPrice:Number(form.price),salePrice:form.salePrice ? Number(form.salePrice) : null}} label="New canonical variant" enabled={scheduling} edited={edits.new} onChange={patch=>editSale('new',patch)} controlsOnly />
              )}
            </div>

            {isPresentationSection && (
              <div className="mt-5 rounded-xl border border-champagne/35 bg-marble/60 p-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-oldgold mb-3">
                  Live Card Preview (Hover over card to preview lifestyle photoshoot)
                </p>
                <button type="button" className="admin-button-secondary mb-3" aria-pressed={showHoverPreview} disabled={!hoverCardImg} onClick={()=>setShowHoverPreview(value=>!value)}>{showHoverPreview?'Show default image':'Show hover preview'}</button>
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <div
                    className={cn('group relative aspect-[4/5] w-44 overflow-hidden rounded-[14px] border border-soft-border/80 shadow-md',showHoverPreview&&'admin-product-card-preview--hover')}
                    style={{ backgroundColor: bgHex }}
                  >
                    {Boolean(getPath(form, 'badge')) && (
                      <span className="absolute left-2.5 top-2.5 z-10 rounded-full border border-champagne/30 bg-royal-burgundy px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white">
                        {String(getPath(form, 'badge'))}
                      </span>
                    )}
                    {defaultCardImg ? (
                      <img
                        src={defaultCardImg}
                        alt="Product card preview"
                        className={cn(
                          'relative z-0 h-[82%] w-auto max-w-[82%] object-contain mx-auto my-auto absolute inset-0 m-auto transition-opacity duration-400 ease-out',
                          hoverCardImg && 'group-hover:opacity-0',
                        )}
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-xs font-bold text-brownroyal/40">
                        No card image selected
                      </div>
                    )}
                    {hoverCardImg && (
                      <img
                        src={hoverCardImg}
                        alt="Card hover preview"
                        className="absolute inset-0 z-0 h-full w-full object-cover opacity-0 transition-opacity duration-400 ease-out group-hover:opacity-100"
                      />
                    )}
                  </div>
                  <div className="space-y-1.5 text-xs text-brownroyal/80 max-w-sm">
                    <p className="font-serif text-base font-bold text-burgundy">{String(getPath(form, 'name') || 'Product Name')}</p>
                    <p><strong>Configured Color:</strong> <span className="font-mono font-semibold text-burgundy">{bgHex}</span></p>
                    <p><strong>Default Bottle Image:</strong> {getPath(form, 'cardImage') ? 'Dedicated card image' : 'Fallback to primary image'}</p>
                    <p><strong>Hover Image:</strong> {hoverCardImg ? 'Configured (crossfade active)' : 'None (default image retained)'}</p>
                  </div>
                </div>
              </div>
            )}
          </fieldset>
        )
      })}
    </div>
  )
}

function AdminFormField({
  field,
  value,
  onChange,
  onMainImageSelect,
  allowUpload = true,
  onUpload,
  onDelete,
  maxItems,
  showUrlInput,
  productPresentation = false,
}: {
  field: AdminField
  value: unknown
  onChange: (value: unknown) => void
  onMainImageSelect?: (value: string) => void
  allowUpload?: boolean
  onUpload?: (file: File, replaceUrl?: string) => Promise<string>
  onDelete?: (image: string) => Promise<void>
  maxItems?: number
  showUrlInput?: boolean
  productPresentation?: boolean
}) {
  const type = field.type ?? 'text'
  const label = (
    <span className="mb-2 block text-sm font-bold text-brownroyal">
      {field.label}
      {field.required && <span className="text-burgundy"> *</span>}
    </span>
  )

  if (type === 'checkbox') {
    return (
      <label className="flex items-center justify-between gap-4 rounded-lg border border-champagne/25 bg-marble p-4">
        <span className="font-bold text-brownroyal">{field.label}</span>
        <input
          checked={Boolean(value)}
          className="h-5 w-5 accent-burgundy"
          onChange={(event) => onChange(event.target.checked)}
          type="checkbox"
        />
      </label>
    )
  }

  if (type === 'textarea') {
    return (
      <label className="md:col-span-2">
        {label}
        <textarea
          className="min-h-28 w-full rounded-lg border border-champagne/35 bg-marble px-4 py-3 outline-none focus:border-burgundy"
          onChange={(event) => onChange(event.target.value)}
          required={field.required}
          value={String(value ?? '')}
        />
      </label>
    )
  }

  if (type === 'select') {
    return (
      <label>
        {label}
        <select
          className="h-12 w-full rounded-full border border-champagne/35 bg-marble px-4 outline-none focus:border-burgundy"
          onChange={(event) => onChange(event.target.value)}
          value={String(value ?? field.options?.[0] ?? '')}
        >
          {field.options?.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
    )
  }

  if (type === 'tags') {
    const currentTags = Array.isArray(value) ? value.map(String) : splitList(String(value ?? ''))
    const presets = NOTE_PRESETS[field.name]

    const togglePreset = (note: string) => {
      const exists = currentTags.some((t) => t.toLowerCase() === note.toLowerCase())
      const next = exists
        ? currentTags.filter((t) => t.toLowerCase() !== note.toLowerCase())
        : [...currentTags, note]
      onChange(next)
    }

    return (
      <div className="space-y-2">
        <label className="block">
          {label}
          <input
            className="h-12 w-full rounded-full border border-champagne/35 bg-marble px-4 outline-none focus:border-burgundy"
            onChange={(event) => onChange(splitList(event.target.value))}
            placeholder="Comma separated"
            value={currentTags.join(', ')}
          />
        </label>
        {presets && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-bold text-brownroyal/60">Quick Add Note:</span>
            {presets.map((note) => {
              const active = currentTags.some((t) => t.toLowerCase() === note.toLowerCase())
              return (
                <button
                  key={note}
                  type="button"
                  onClick={() => togglePreset(note)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-semibold transition',
                    active
                      ? 'bg-burgundy text-ivory'
                      : 'bg-champagne/20 text-brownroyal hover:bg-champagne/40',
                  )}
                >
                  {active ? `✓ ${note}` : `+ ${note}`}
                </button>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  if (type === 'color') {
    const currentColor = String(value || '#E7C78F')
    const presets = [
      { name: 'Warm Champagne', value: '#E7C78F' },
      { name: 'Soft Blush', value: '#EBC0BE' },
      { name: 'Muted Amber', value: '#D7A35B' },
      { name: 'Soft Ivory', value: '#F3E8D5' },
      { name: 'Warm Taupe', value: '#C7AE96' },
      { name: 'Dusty Rose', value: '#D6A3A8' },
      { name: 'Deep Wine', value: '#6B2A3C' },
      { name: 'Deep Espresso', value: '#4A3026' },
    ]

    const handleHexChange = (hex: string) => {
      let formatted = hex.trim()
      if (formatted && !formatted.startsWith('#')) {
        formatted = `#${formatted}`
      }
      onChange(formatted)
    }

    return (
      <div className="md:col-span-2 space-y-3">
        {label}
        <div className="flex flex-wrap items-center gap-2">
          {presets.map((preset) => {
            const isSelected = currentColor.toLowerCase() === preset.value.toLowerCase()
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => onChange(preset.value)}
                className={cn(
                  'flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                  isSelected
                    ? 'border-burgundy bg-burgundy/10 text-burgundy shadow-xs ring-1 ring-burgundy/30'
                    : 'border-champagne/40 bg-marble text-brownroyal hover:border-champagne hover:bg-champagne/15',
                )}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-black/15 shadow-xs"
                  style={{ backgroundColor: preset.value }}
                />
                <span>{preset.name}</span>
                <span className="font-mono text-[10px] text-brownroyal/60">({preset.value})</span>
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="flex h-11 items-center gap-2 rounded-full border border-champagne/35 bg-marble px-3">
            <input
              type="color"
              value={currentColor.startsWith('#') && (currentColor.length === 7 || currentColor.length === 4) ? currentColor : '#E7C78F'}
              onChange={(e) => onChange(e.target.value.toUpperCase())}
              className="h-7 w-7 cursor-pointer rounded-full border-0 bg-transparent p-0"
              title="Pick custom color"
            />
            <input
              type="text"
              placeholder="#E7C78F"
              value={String(value ?? '')}
              onChange={(e) => handleHexChange(e.target.value)}
              className="w-24 font-mono text-sm font-semibold uppercase outline-none bg-transparent text-brownroyal"
            />
          </div>
          <span className="text-xs text-brownroyal/65">
            Click any luxury preset or use the color picker / enter HEX.
          </span>
        </div>
        {field.help && <p className="mt-1 text-xs text-brownroyal/60">{field.help}</p>}
      </div>
    )
  }

  if (type === 'images') {
    const images = Array.isArray(value) ? value.map(String) : value ? [String(value)] : []
    const isSingleImageField =
      field.name === 'image' ||
      field.name === 'avatar' ||
      field.name === 'bannerSecureUrl' ||
      field.name === 'cardImage' ||
      field.name === 'cardHoverImage'

    return (
      <div className="md:col-span-2">
        {label}
        <AdminMediaUploader
          allowUpload={allowUpload}
          multiple={!isSingleImageField}
          onChange={(next) =>
            onChange(isSingleImageField ? next[next.length - 1] ?? next[0] ?? '' : next)
          }
          onDelete={onDelete}
          onMainImageSelect={onMainImageSelect}
          onUpload={onUpload}
          maxItems={maxItems}
          showUrlInput={showUrlInput}
          productPresentation={productPresentation}
          value={images}
        />
        {field.help && <p className="mt-2 text-xs text-brownroyal/60">{field.help}</p>}
      </div>
    )
  }

  if (type === 'json') {
    return (
      <label className="md:col-span-2">
        {label}
        <textarea
          className="min-h-40 w-full rounded-lg border border-champagne/35 bg-marble px-4 py-3 font-mono text-sm outline-none focus:border-burgundy"
          onChange={(event) => {
            try {
              onChange(JSON.parse(event.target.value || '[]'))
            } catch {
              onChange(event.target.value)
            }
          }}
          value={typeof value === 'string' ? value : JSON.stringify(value ?? [], null, 2)}
        />
        {field.help && <p className="mt-2 text-xs text-brownroyal/60">{field.help}</p>}
      </label>
    )
  }

  return (
    <label>
      {label}
      <input
        className="h-12 w-full rounded-full border border-champagne/35 bg-marble px-4 outline-none focus:border-burgundy"
        onChange={(event) => onChange(type === 'number' ? Number(event.target.value) : event.target.value)}
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' && ['price','salePrice','oldPrice'].includes(field.name) ? '0.01' : undefined}
        required={field.required}
        type={type === 'number' ? 'number' : type === 'date' ? 'date' : 'text'}
        value={String(value ?? '')}
      />
    </label>
  )
}

function AdminShellTitle({
  title,
  eyebrow,
  children,
}: {
  title: string
  eyebrow: string
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-oldgold">{eyebrow}</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold text-burgundy">{title}</h1>
      </div>
      {children}
    </div>
  )
}

function CellValue({ value, column }: { value: unknown; column: string }) {
  if (typeof value === 'boolean') {
    return <AdminStatusBadge value={column === 'featured' ? (value ? 'Featured' : 'Not featured') : value ? 'Yes' : 'No'} />
  }
  if (column === 'status' && typeof value === 'string') return <AdminStatusBadge value={value} />
  if (column === 'price' && typeof value === 'number') return <span className="font-semibold tabular-nums">PKR {value.toLocaleString('en-PK')}</span>
  if (column === 'name') return <span className="font-semibold text-burgundy">{String(value ?? '-')}</span>
  if (column === 'sku') return <span className="text-xs font-medium tracking-wide text-brownroyal">{String(value ?? '-')}</span>
  if (Array.isArray(value)) return <span>{value.join(', ')}</span>
  if (value && typeof value === 'object') return <span>{JSON.stringify(value)}</span>
  return <span className="line-clamp-2">{String(value ?? '-')}</span>
}

function Alert({
  children,
  tone,
  className,
}: {
  children: ReactNode
  tone: 'success' | 'error'
  className?: string
}) {
  return (
    <div
      className={cn(
        'rounded-lg border px-4 py-3 text-sm font-semibold',
        tone === 'success'
          ? 'border-[#2f8f5b]/20 bg-[#2f8f5b]/10 text-[#2f8f5b]'
          : 'border-burgundy/20 bg-burgundy/8 text-burgundy',
        className,
      )}
    >
      {children}
    </div>
  )
}

function createDefaultRecord(fields: AdminField[]) {
  return fields.reduce<Record<string, unknown>>((acc, field) => {
    const type = field.type ?? 'text'
    const value =
      type === 'checkbox'
        ? false
        : type === 'number'
          ? 0
          : type === 'tags' || type === 'images' || type === 'json'
            ? []
            : type === 'select'
              ? field.options?.[0] ?? ''
              : ''
    // These single-image controls use string API fields; galleries use arrays.
    if (field.name === 'cardImage' || field.name === 'cardHoverImage') return setPath(acc, field.name, '')
    return setPath(acc, field.name, value)
  }, {})
}

function normalizePayload(fields: AdminField[], form: AdminRecord) {
  const payload: Record<string, unknown> = { ...form }
  delete payload.id
  for (const field of fields) {
    if (field.type === 'json') {
      const value = getPath(payload, field.name)
      if (typeof value === 'string') {
        setPath(payload, field.name, JSON.parse(value || '[]'))
      }
    }
  }
  return payload
}

function validateAdminRecord(config: AdminResourceConfig, payload: Record<string, unknown>) {
  const errors: string[] = []

  for (const field of config.fields) {
    const value = getPath(payload, field.name)
    const isProductImageField = config.endpoint === 'products' && field.name === 'gallery'
    if (field.required && !isProductImageField && isEmptyAdminValue(value)) {
      errors.push(`${field.label} is required.`)
    }
    if (field.type === 'number' && !isEmptyAdminValue(value)) {
      const numberValue = Number(value)
      if (!Number.isFinite(numberValue) || numberValue < 0) {
        errors.push(`${field.label} must be a valid positive number.`)
      }
    }
  }

  if (config.endpoint === 'products') {
    const price = Number(payload.price)
    const salePrice = Number(payload.salePrice ?? 0)
    const stock = Number(payload.stockQuantity)
    if (!Number.isFinite(price) || price <= 0) errors.push('Product price must be greater than 0.')
    if (!Number.isInteger(stock) || stock < 0) errors.push('Stock quantity must be 0 or more.')
    if (salePrice > 0 && salePrice >= price) errors.push('Sale price must be lower than regular price.')
    if (!hasProductImage(payload)) errors.push('At least one product image is required.')
  }

  if (config.endpoint === 'coupons') {
    const discountValue = Number(payload.discountValue ?? 0)
    const minimumOrderAmount = Number(payload.minimumOrderAmount ?? 0)
    const type = String(payload.type ?? '')
    if (type !== 'Free Shipping' && discountValue <= 0) errors.push('Discount value is required.')
    if (type === 'Percentage' && discountValue > 100) errors.push('Percentage discount cannot exceed 100%.')
    if (minimumOrderAmount < 0) errors.push('Minimum order amount cannot be negative.')
    validateDateRange(payload, errors)
  }

  if (config.endpoint === 'banners') {
    if (isEmptyAdminValue(payload.image)) errors.push('Banner image is required.')
    validateDateRange(payload, errors)
  }

  if (config.endpoint === 'blogs' && isEmptyAdminValue(payload.image)) {
    errors.push('Featured image is required.')
  }

  if (config.endpoint === 'testimonials' || config.endpoint === 'reviews') {
    const rating = Number(payload.rating)
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      errors.push('Rating must be between 1 and 5.')
    }
    if (String(payload.text ?? '').trim().length < 5) {
      errors.push('Review text is required.')
    }
  }

  return [...new Set(errors)]
}

function isEmptyAdminValue(value: unknown) {
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'number') return !Number.isFinite(value)
  if (typeof value === 'string') return value.trim().length === 0
  return value === null || value === undefined
}

function hasProductImage(payload: Record<string, unknown>) {
  return !isEmptyAdminValue(payload.image) || !isEmptyAdminValue(payload.gallery)
}

function validateDateRange(payload: Record<string, unknown>, errors: string[]) {
  const startDate = String(payload.startDate ?? '')
  const endDate = String(payload.endDate ?? '')
  if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
    errors.push('End date must be after start date.')
  }
}

function getPath(source: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    if (!current || typeof current !== 'object') return undefined
    return (current as Record<string, unknown>)[key]
  }, source)
}

function setPath(source: Record<string, unknown>, path: string, value: unknown) {
  const next = structuredClone(source)
  const parts = path.split('.')
  let cursor: Record<string, unknown> = next
  parts.slice(0, -1).forEach((part) => {
    if (!cursor[part] || typeof cursor[part] !== 'object') cursor[part] = {}
    cursor = cursor[part] as Record<string, unknown>
  })
  cursor[parts[parts.length - 1]] = value
  return next
}

function splitList(value: string) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function toLabel(value: string) {
  return value
    .replace(/[A-Z]/g, (letter) => ` ${letter}`)
    .replace(/^./, (letter) => letter.toUpperCase())
}

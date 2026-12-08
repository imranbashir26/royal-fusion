import { Archive, Edit, Package, RotateCcw, Search } from 'lucide-react'
import { useState } from 'react'
import type { AdminProductPage, ProductListOptions } from '../services/adminProductsApi'
import { formatCheckoutCurrency } from '../utils/checkoutMoney'
import { AdminStatusBadge } from './AdminUi'

type ProductRecord = Record<string, unknown> & { id?: string }
export interface ProductListingFilters {
  categoryId: string
  productType: '' | 'perfume' | 'attar' | 'tester'
  stock: '' | NonNullable<ProductListOptions['stock']>
  sort: string
  pageSize: number
}
export const defaultProductFilters: ProductListingFilters = { categoryId:'', productType:'', stock:'', sort:'updated:desc', pageSize:25 }
export const readableProductType = (product: ProductRecord) => product.commerceKind === 'tester' ? 'Individual tester' : product.isAttar === true ? 'Attar' : 'Perfume'

export function AdminProductSummary({ summary }: { summary?: AdminProductPage['summary'] }) {
  return <section className="admin-product-summary" aria-label="Complete catalogue counts">
    {(['total','perfumes','attars','testers','discoveryPacks'] as const).map((key,index) => <div className="admin-panel" key={key}>
      <p>{['Total Products','Perfumes','Attars','Individual Testers','Discovery Packs'][index]}</p><strong>{typeof summary?.[key]==='number' ? summary[key].toLocaleString('en-PK') : '—'}</strong>
      <small>{key === 'total' ? 'Whole catalogue · includes tester packs' : 'All publication statuses'}</small>
    </div>)}
  </section>
}

export function AdminProductFilters({ search, status, filters, categories, onSearch, onStatus, onChange, onReset }: {
  search:string; status:string; filters:ProductListingFilters; categories:{id:string;name:string}[]
  onSearch:(value:string)=>void; onStatus:(value:string)=>void; onChange:(patch:Partial<ProductListingFilters>)=>void; onReset:()=>void
}) {
  return <div className="admin-panel admin-product-filters">
    <label className="admin-field admin-product-search-label">Search products<span className="admin-search"><Search size={17} aria-hidden="true"/><input type="search" maxLength={120} value={search} onChange={event=>onSearch(event.target.value)} placeholder="Product name or SKU"/></span></label>
    <label className="admin-field">Category<select value={filters.categoryId} onChange={event=>onChange({categoryId:event.target.value})}><option value="">All categories</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
    <label className="admin-field">Product type<select value={filters.productType} onChange={event=>onChange({productType:event.target.value as ProductListingFilters['productType']})}><option value="">All product types</option><option value="perfume">Perfumes</option><option value="attar">Attars</option><option value="tester">Individual testers</option></select></label>
    <label className="admin-field">Publication<select value={status} onChange={event=>onStatus(event.target.value)}>{['All','Published','Draft','Unpublished','Archived'].map(value=><option key={value}>{value}</option>)}</select></label>
    <label className="admin-field">Stock<select value={filters.stock} onChange={event=>onChange({stock:event.target.value as ProductListingFilters['stock']})}><option value="">All stock levels</option><option value="in_stock">In stock</option><option value="low_stock">Low stock · 1–5</option><option value="out_of_stock">Out of stock</option></select></label>
    <label className="admin-field">Sort by<select value={filters.sort} onChange={event=>onChange({sort:event.target.value})}>
      <option value="updated:desc">Recently updated</option><option value="name:asc">Name · A–Z</option><option value="name:desc">Name · Z–A</option><option value="price:asc">Regular price · lowest</option><option value="price:desc">Regular price · highest</option><option value="stock:asc">Stock · lowest</option><option value="stock:desc">Stock · highest</option><option value="created:desc">Newest created</option><option value="created:asc">Oldest created</option>
    </select></label>
    <label className="admin-field">Records per page<select value={filters.pageSize} onChange={event=>onChange({pageSize:Number(event.target.value)})}>{[25,50,100].map(size=><option key={size} value={size}>{size}</option>)}</select></label>
    <button type="button" className="admin-button-secondary admin-product-button" onClick={onReset}><RotateCcw size={15} aria-hidden="true"/>Reset Filters</button>
  </div>
}

function ProductThumbnail({ product }: { product:ProductRecord }) {
  const [broken,setBroken]=useState(false)
  const source=String(product.cardImage || product.image || '')
  return <span className="admin-product-thumbnail">{source&&!broken?<img src={source} alt="" loading="lazy" onError={()=>setBroken(true)}/>:<Package size={22} aria-label="No product image"/>}</span>
}
export function AdminProductTable({items,canEdit,onEdit,onArchive}:{items:ProductRecord[];canEdit:boolean;onEdit:(item:ProductRecord)=>void;onArchive:(item:ProductRecord)=>void}) {
  return <div className="admin-product-table-container" role="region" aria-label="Products catalogue"><div className="admin-product-mobile-table-heading" aria-hidden="true">Products</div><table className="admin-product-table" role="table"><colgroup><col className="admin-product-col-identity"/><col className="admin-product-col-category"/><col className="admin-product-col-price"/><col className="admin-product-col-stock"/><col className="admin-product-col-status"/><col className="admin-product-col-actions"/></colgroup><thead><tr>{['Product','Category','Regular price','Stock','Publication','Actions'].map((label,index)=><th scope="col" className={index===2||index===5?'admin-product-align-right':undefined} key={label}>{label}</th>)}</tr></thead>
    <tbody>{items.map(item=><tr key={item.id}>
      <td data-label="Product"><div className="admin-product-identity"><ProductThumbnail key={String(item.cardImage || item.image || '')} product={item}/><div><strong>{String(item.name)}</strong><small>{String(item.sku || 'No SKU')}</small><small>{readableProductType(item)} · {String(item.bottleSize || (item.commerceKind==='tester'?'5 ml':'Size not specified'))}</small></div></div></td>
      <td data-label="Category">{String(item.category || 'Unassigned')}</td><td data-label="Regular price" className="admin-product-money admin-product-align-right">{typeof item.price==='number'?formatCheckoutCurrency(item.price):'Unavailable'}{Number(item.salePrice)>0&&<small>Configured sale: {formatCheckoutCurrency(Number(item.salePrice))}</small>}</td>
      <td data-label="Stock"><span className={`admin-product-stock ${Number(item.stockQuantity)===0?'admin-product-stock--empty':Number(item.stockQuantity)<=5?'admin-product-stock--low':''}`}>{typeof item.stockQuantity!=='number'?'Unavailable':item.stockQuantity===0?'Out of stock':`${item.stockQuantity} in stock`}</span>{Number(item.stockQuantity)>0&&Number(item.stockQuantity)<=5&&<small className="admin-product-stock-help">Low stock</small>}</td>
      <td data-label="Publication"><AdminStatusBadge value={String(item.status)}/></td><td data-label="Actions" className="admin-product-align-right"><div className="admin-product-actions">{canEdit&&<><button type="button" className="admin-button-secondary admin-product-button" onClick={()=>onEdit(item)}><Edit size={15} aria-hidden="true"/>Edit</button>{item.status!=='Archived'&&<button type="button" className="admin-product-danger admin-product-button" onClick={()=>onArchive(item)}><Archive size={15} aria-hidden="true"/>Archive</button>}</>}</div></td>
    </tr>)}</tbody></table></div>
}

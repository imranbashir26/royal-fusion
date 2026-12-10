// Actual application, isolated public/Admin DTOs. Never proxies to an existing service.
import {createServer} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
import {dashboard,mutation} from '../../../backend/server/tests/support/seoFixture.js'
import {contentContext,projectionKeys} from '../../../shared/storeSettings.js'
import {policyPages} from '../../../shared/policyPages.js'
import {blogFixture} from '../support/blogFixtures.mjs'
import {reports,order,packs,articles,reviews,finder,productRow,variantRow,approvedPackView} from './fixtures.mjs'
const require=createRequire(import.meta.url)
export const engines=require('playwright')
const image='/src/assets/brand/logo.png', imageUrl='https://res.cloudinary.com/fixture/image/upload/photo.webp'
const date='2026-12-01T00:00:00.123456Z'
const products=[productRow,{...productRow,id:'45852db8-8b83-425e-8d1f-4112958ed506',slug:'attar-fixture',name:'Amber Attar',category_name:'Attar',concentration:'Attar',bottle_size:'12 ml'}, {...productRow,id:'45852db8-8b83-425e-8d1f-4112958ed507',slug:'tester-fixture',name:'Baraan Tester',commerce_kind:'tester',category_name:'Tester',concentration:'Tester',bottle_size:'5 ml'}].map(p=>({...p,main_image_url:image,gallery_urls:[image],description:'An expressive fragrance with warm woods, delicate florals and a lasting amber finish.',short_description:'A distinctive fragrance for everyday wear.'}))
const variants=products.map((p,i)=>({...variantRow,id:variantRow.id.slice(0,-1)+String(i+1),product_id:p.id,option_value:p.bottle_size}))
packs.push({...structuredClone(packs[1]),id:'55555555-5555-4555-8555-555555555556',packId:'55555555-5555-4555-8555-555555555556',...approvedPackView,minimumUnits:3,maximumUnits:9,manualAvailable:false,available:false,allowedVariants:Array.from({length:25},(_,i)=>({...packs[1].allowedVariants[i%3],testerVariantId:'20000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),name:'Fixture fragrance tester '+(i+1)}))})
const adminProducts=products.map(p=>({id:p.id,name:p.name,slug:p.slug,sku:p.sku,commerceKind:p.commerce_kind,categoryId:'category',category:p.category_name,bottleSize:p.bottle_size,price:2900,stockQuantity:12,scentFamily:'Woody',image,imageUrl:image,gallery:[image],active:true,status:'Published',catalogRevision:'1',description:p.description,shortDescription:p.short_description,updatedAt:date}))
const categories=[{id:'category',name:'Perfumes',slug:'perfumes',image,imageUrl:image,description:'',displayOrder:0,showOnHomepage:true,active:true,status:'Published',productCount:3,seoTitle:'',seoDescription:'',isCore:true,slugLocked:true,canDelete:false}]
const collections=[{id:'collection',name:'Everyday Essentials',slug:'everyday-essentials',description:'Fragrances for every occasion.',bannerSecureUrl:imageUrl,bannerCloudinaryPublicId:'fixture/photo',bannerAltText:'Existing product photograph',displayOrder:0,featured:false,active:true,status:'Published',productCount:3,seoTitle:'',seoDescription:'',updatedAt:date}]
const promotion={id:'promotion',name:'TEST — Winter Fragrance Collection',slug:'test-winter-fragrances',type:'campaign',title:'Discover the Essence of Winter',subtitle:'Rich, warm and captivating fragrances for the season.',body:'TEST ONLY',ctaText:'Explore Perfumes',ctaUrl:'/shop',placement:'homepage_hero',imageUrl,imagePublicId:'fixture/photo',imageAlt:'Existing fragrance photograph',active:false,startsAt:null,endsAt:null,displayOrder:0,status:'Inactive',validity:'Current',updatedAt:date,createdAt:date}
const coupon={id:'coupon',code:'RFTEST15',type:'Percentage',pricingPolicy:'LEGACY',discountValue:15,minimumOrderAmount:2000,maxDiscountAmount:500,description:'TEST ONLY — Fixture coupon',startDate:null,endDate:null,usageLimit:50,perCustomerUsageLimit:2,status:'Inactive',usedCount:0,updatedAt:date,productIds:[],categoryIds:[],legacyProductIds:[],legacyCategoryIds:[],redemptions:[],redemptionCount:0}
const customer={id:'00000000-0000-4000-8000-000000000101',name:'Fixture Customer',email:'customer@example.invalid',phone:'03000000000',status:'Active',createdAt:date,addresses:[],addressesTruncated:false}
const message={id:'message',name:'Fixture Customer',email:'customer@example.invalid',phone:'03000000000',subject:'Assistance choosing a fragrance for a special occasion',excerpt:'Please help me select a fragrance for a special occasion.',message:'Please help me select a fragrance for a special occasion. Thank you for your assistance.',status:'Unread',createdAt:date}
const rows=[{key:'contact',active:true,value:{businessAddress:'Shop #544, Saddar Bazar, Attock Cantt, Pakistan',phone:'+92 3278647667',whatsapp:'+92 3278647667',email:'billing@royal-fusion.com'}},{key:'commerce',active:true,value:{announcementEnabled:false}},{key:'shipping',active:true,value:{defaultShippingFee:200,freeShippingAbove:5000}}]
const ctx=contentContext(rows)
const settings={settings:{...ctx.settings,contactReceiverEmail:'fixture@example.invalid'},homepage:{},shipping:{defaultShippingFee:200,freeShippingAbove:5000},payments:[{name:'Cash on Delivery',active:true},{name:'Bank Transfer',active:true}],revision:{site:'a'.repeat(64),public:Object.fromEntries(projectionKeys.map(k=>[k,rows.some(r=>r.key===k)?'b'.repeat(64):null]))},validationContext:ctx,writeAccess:{enabled:true,code:'RELEASE_014_READY'}}
export const adminSession={authenticated:true,csrfToken:'fixture-csrf',identity:{id:'fixture-admin',email:'admin@example.invalid',emailVerified:true},administrator:{userId:'fixture-admin',name:'Fixture Administrator',role:'Admin',roleKey:'admin',permissions:['*']}}
const seo=dashboard();seo.pages=seo.pages.map(p=>mutation(p,{title:`${p.pageKey} – Royal Fusion`,description:'Fixture saved metadata for responsive presentation. This record is inactive.'}).page)
const {service:blogs}=blogFixture()
export async function startHarness(){
 const server=await createServer({root:fileURLToPath(new URL('../..',import.meta.url)),configFile:false,envDir:false,logLevel:'error',cacheDir:`${process.env.LOCALAPPDATA}/RoyalFusion/runtime/responsive-branding-20261210/vite-${process.pid}`,plugins:[react(),tailwind()],define:{'import.meta.env.PROD':'true','import.meta.env.VITE_API_URL':JSON.stringify('/api'),'import.meta.env.VITE_SUPABASE_URL':JSON.stringify('https://catalog.invalid'),'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify('sb_publishable_test_fixture'),'import.meta.env.VITE_ENABLE_SANITY_BLOGS':JSON.stringify('true'),'import.meta.env.VITE_BLOG_CANONICAL_ORIGIN':JSON.stringify('https://royalfusion.vercel.app')},server:{host:'127.0.0.1',port:0}})
 await server.listen();const origin=`http://127.0.0.1:${server.httpServer.address().port}`
 return {origin,close:()=>server.close()}
}
export async function fixtureContext(browser,origin,{admin=false,customerSignedIn=false,cart=false,wishlist=false,longTable=false,...options}={}){
 const productRows=longTable?Array.from({length:25},(_,i)=>({...adminProducts[i%3],id:'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),name:adminProducts[i%3].name+' · Fixture '+(i+1)})):adminProducts
 const context=await browser.newContext({serviceWorkers:'block',...options}),errors=[],unknown=[],writes=[]
 await context.addInitScript(()=>sessionStorage.setItem('royal-fusion-intro-played','true'))
 if(cart)await context.addInitScript(({products,variants})=>{const items=products.map((p,i)=>({lineId:JSON.stringify([p.id,variants[i].id]),productId:p.id,variantId:variants[i].id,identity:'canonical',size:p.bottle_size,quantity:1}));localStorage.setItem('royal-fusion-cart',JSON.stringify({version:2,state:{items,selectedLineIds:items.map(i=>i.lineId)}}))},{products,variants})
 if(wishlist)await context.addInitScript(ids=>localStorage.setItem('royal-fusion-wishlist',JSON.stringify({state:{productIds:ids},version:0})),products.map(p=>p.id))
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname
  const reply=data=>route.fulfill({json:{data}}),list=items=>({items,total:items.length,page:1,pageSize:20,totalPages:1})
  if(url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com'){
   const dir=process.env.LOCALAPPDATA+'/RoyalFusion/runtime/responsive-branding-20261210/fonts'
   if(fs.existsSync(dir+'/manifest.json')){const manifest=JSON.parse(fs.readFileSync(dir+'/manifest.json'));const file=url.hostname==='fonts.googleapis.com'?'fonts.css':manifest[req.url()];if(file){const body=fs.readFileSync(dir+'/'+file);return route.fulfill({contentType:file==='fonts.css'?'text/css':body.subarray(0,4).toString()==='wOF2'?'font/woff2':'font/ttf',body})}}
   return route.continue()
  }
  if(req.url()===approvedPackView.image){const file=process.env.LOCALAPPDATA+'/RoyalFusion/runtime/responsive-branding-20261210/approved-pack-photo';if(fs.existsSync(file))return route.fulfill({contentType:'image/webp',body:fs.readFileSync(file)})}
  if(url.hostname==='res.cloudinary.com'||url.hostname==='cdn.sanity.io'||p==='/fixture.webp'||p==='/assets/brand/logo.png')return route.fulfill({contentType:'image/png',body:fs.readFileSync(new URL('../../src/assets/brand/logo.png',import.meta.url))})
  if(url.hostname==='catalog.invalid'){
   const table=p.split('/').at(-1);let data=[]
   if(table==='products')data=products
   if(table==='product_variants')data=variants
   if(table==='categories')data=categories.map(c=>({...c}))
   if(table==='collections')data=collections.map(c=>({...c,banner_secure_url:imageUrl,display_order:0}))
   if(table==='collection_products')data=products.map((x,i)=>({collection_id:'collection',product_id:x.id,display_order:i}))
   if(table==='public_site_settings')data=rows
   if(table==='shipping_methods')data=[{id:'shipping',name:'Standard',active:true,display_order:0,base_fee:200,free_shipping_threshold:5000}]
   if(table==='shipping_rates')data=[]
   return route.fulfill({json:data,headers:{'access-control-allow-origin':'*'}})
  }
  if(url.origin!==origin)return route.abort()
  if(!p.startsWith('/api/'))return route.continue()
  if(req.method()!=='GET'){writes.push({method:req.method(),path:p});return route.fulfill({status:405,json:{error:{message:'No mutations in responsive fixture.'}}})}
  if(p==='/api/v1/auth/session')return reply(admin?adminSession:customerSignedIn?{authenticated:true,csrfToken:'fixture-csrf',identity:{id:customer.id,email:'customer@example.invalid',emailVerified:true},customer:{...customer}}:{authenticated:false,csrfToken:'fixture-csrf'})
  if(p.startsWith('/api/v1/public/blogs')){try{return route.fulfill({json:p.endsWith('/blogs')?await blogs.list(Object.fromEntries(url.searchParams)):await blogs.getBySlug(p.split('/').at(-1))})}catch{return route.fulfill({status:404,json:{error:{code:'BLOG_NOT_FOUND'}}})}}
  if(p.startsWith('/api/v2/public/tester-packs')||p.startsWith('/api/v2/admin/tester-packs')){
   if(p.endsWith('/tester-options'))return reply(packs[1].allowedVariants)
   if(p.endsWith('/tester-packs'))return reply(list(packs))
   return reply(packs.find(x=>p.endsWith(x.id)||p.endsWith(x.slug))??packs[0])
  }
  if(p.endsWith('/catalog/variant-prices'))return reply({currency:'PKR',items:variants.map(v=>({variantId:v.id,productId:v.product_id,regularPrice:2900,effectivePrice:2900,price:2900,salePrice:null,saleActive:false,pricingAt:date,validUntil:null}))})
  if(p==='/api/v1/public/fragrance-finder')return reply(finder.map((f,i)=>({...f,productId:products[i%3].id})))
  if(p.includes('/public/'))return reply([])
  if(p.startsWith('/api/v1/customer/')){
   if(p.endsWith('/order-claims'))return reply({enabled:false})
   if(p.endsWith('/profile'))return reply({...customer,address:'Fixture address',city:'Attock',province:'Punjab'})
   if(p.endsWith('/orders'))return reply({...list([{...order,itemCount:2}]),page:Number(url.searchParams.get('page')||1),pageSize:Number(url.searchParams.get('pageSize')||5)})
   if(p.includes('/orders/'))return reply({...order,shipping:{...order.shipping,name:'Fixture Customer',orderNotes:''},items:order.items.map(x=>({...x,kind:'normal_variant',packId:null,position:0,components:[]}))})
   return reply([])
  }
  if(p.startsWith('/api/v1/admin/')){
   const [, , , ,resource,id,action]=p.split('/')
   if(resource==='reports')return reply(id==='inventory'?{...list(reports.inventory.items),summary:{total:1,lowStock:1,outOfStock:0}}:reports)
   if(resource==='seo')return reply(seo)
   if(resource==='settings')return reply(id==='shipping-configuration'?{methods:[{code:'standard',name:'Standard',active:true,fee:200,freeShippingThreshold:5000,displayOrder:0}],rateCount:1}:settings)
   if(resource==='policies')return reply({items:policyPages.map(x=>({...x,cmsStatus:'missing',effectiveDate:null,updatedAt:null,revision:null,previewAvailable:false,publishedEffectiveDate:null,editUrl:null,source:'Static Content'})),summary:{total:4,published:0,publishedOnly:0,draftOnly:0,unpublishedChanges:0,missing:4,drafts:0,static:4,cmsSelected:0,unavailable:0},delivery:{enabled:false,scope:'server-configuration'},studio:{baseUrl:'http://127.0.0.1:3333',editingEnabled:false},connection:{checkedAt:date}})
   if(resource==='media'&&id==='capabilities')return reply({mediaV2:false})
   if(resource==='products'&&id==='sale-capabilities')return reply({scheduledSaleWrites:false})
   if(resource==='products')return reply(id?adminProducts.find(x=>x.id===id)??adminProducts[0]:{...list(productRows),summary:{total:5,perfumes:1,attars:1,testers:1,discoveryPacks:packs.length}})
   if(resource==='categories')return reply(id?categories[0]:{...list(categories),summary:{totalCategories:1,publishedCategories:1,assignedProducts:3}})
   if(resource==='collections')return reply(action==='products'?products.map((x,i)=>({collectionId:'collection',displayOrder:i,product:{...adminProducts[i],mainImageUrl:image}})):id==='banner-options'?[{mediaId:'media',publicId:'fixture/photo',secureUrl:imageUrl,ownerProductId:products[0].id,sourceProductId:products[0].id,sourceProductName:'Baraan',altText:'Existing product photography',slots:['hover']}]:id?collections[0]:{...list(collections),summary:{totalCollections:1,publishedCollections:1,productAssignments:3,featuredCollections:0}})
   if(resource==='promotions')return reply(id==='summary'?{total:1,live:0,scheduled:0,inactive:1,expired:0,asOf:date}:id==='image-options'?[]:id?promotion:{...list([promotion]),asOf:date})
   if(resource==='blogs')return reply({items:articles,summary:{total:12,published:8,drafts:4,unpublishedChanges:4},facets:{authors:[{id:'author-1',name:'Fixture Editorial'}],categories:[{id:'category-1',name:'Education'}]},pagination:{page:1,pageSize:20,total:12,totalPages:1},connection:{status:'connected',projectId:'6n1y88j4',dataset:'production',checkedAt:date},studio:{baseUrl:'http://127.0.0.1:3333',createUrl:'http://127.0.0.1:3333/intent/create/type=blogPost'}})
   if(resource==='fragrance-finder')return reply(id==='products'?list(finder.map(f=>f.assignedProduct)):finder)
   if(resource==='reviews')return reply(id==='summary'?reviews.summary:id==='products'?list([{id:products[0].id,name:'Fixture perfume'}]):id?reviews.items[0]:list(reviews.items))
   if(resource==='testimonials'){const items=reviews.items.map(r=>({...r,status:'Approved',eligible:true,displayed:false,eligibilityReason:null}));return reply(id?items.find(r=>r.id===id)??items[0]:{...list(items),summary:{eligible:12,featured:0,notFeatured:12,displayed:0}})}
   if(resource==='contact-messages')return reply(id==='summary'?{total:1,unread:1,read:0}:id?message:list([message]))
   if(resource==='orders')return reply(id?order:list([order]))
   if(resource==='customers')return reply(action==='orders'?list([order]):id?customer:list([customer]))
   if(resource==='coupons')return reply(id==='summary'?{totalCoupons:1,activeCoupons:0,inactiveCoupons:1,totalRedemptions:0}:id?coupon:list([coupon]))
  }
  unknown.push(p);return route.fulfill({status:404,json:{error:{code:'FIXTURE_ENDPOINT_MISSING',message:'Unmapped responsive fixture.'}}})
 })
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000)
 return {page,context,errors,unknown,writes}
}

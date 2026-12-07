// Reuses the marker-checked, loopback-only PG17 runner. This represents only the
// pre-existing media table contract; it is not an application migration or seed.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {connection} from './release005NativeFixture.js'

export async function mediaMigrationFixture(t){
 const owner=await connection(),database='rf_media_disposable_'+randomUUID().replaceAll('-','')
 try{
  await owner.query('create role rf_test login;create role rf_unprivileged;create role anon;create role authenticated;create role service_role')
  await owner.query('grant anon,authenticated,service_role to rf_test')
  await owner.query('create database '+database+' owner rf_test')
 }finally{await owner.end()}
 t.after(async()=>{
  const cleanup=await connection()
  try{await cleanup.query('drop database '+database)}finally{await cleanup.end()}
 })
 const db=await connection(database)
 try{
  await db.query('set role rf_test')
  await db.query(`create schema auth;create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
   grant usage on schema auth to anon,authenticated,service_role;
   create table public.products(id uuid primary key default gen_random_uuid(),commerce_kind text not null default 'standard',
    main_image_url text not null, gallery_urls text[] not null default '{}',card_image_url text not null default '',
    card_hover_image_url text not null default '',catalog_revision bigint not null default 1,
    constraint products_image_required check(length(trim(main_image_url))>0));`)
  const baseline=await readFile(new URL('../../../supabase/migrations/002_launch_schema_foundation.sql',import.meta.url),'utf8')
  const table=baseline.match(/create table if not exists public\.product_media \([\s\S]*?\n\);/i)?.[0]
  assert(table,'Existing media table definition is required')
  await db.query(table)
  await db.query(`create unique index product_media_cloudinary_unique on public.product_media(cloudinary_public_id);
   create unique index product_media_primary_unique on public.product_media(product_id) where is_primary;
   grant select,insert,update,delete on public.products,public.product_media to service_role;`)
  // Unchanged reviewed candidate, in an owned disposable database only.
  await db.query(await readFile(new URL('../../../supabase/release-migrations/012_atomic_product_media.sql',import.meta.url),'utf8'))
 }finally{await db.end()}
 return {port:59705,database}
}

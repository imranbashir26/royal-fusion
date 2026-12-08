-- Reviewable migration. Apply only after a separate production release approval.
-- Existing product_media already has image/video type and Cloudinary ownership.

create or replace function public.assert_product_media_limits_v2(p_product_id uuid)
returns void language plpgsql security definer set search_path = '' as $fn$
declare
  item public.products%rowtype;
  image_count integer;
  video_count integer;
  image_limit integer;
  video_limit integer;
begin
  select * into item from public.products where id = p_product_id for update;
  if not found then return; end if;
  image_limit := case when item.commerce_kind in ('tester', 'tester_pack') then 5 else 10 end;
  video_limit := case when item.commerce_kind in ('tester', 'tester_pack') then 1 else 2 end;

  select count(distinct url) into image_count
  from unnest(array[item.main_image_url, item.card_image_url, item.card_hover_image_url]
    || coalesce(item.gallery_urls, '{}'::text[])) as image_urls(url)
  where url is not null and btrim(url) <> '';
  select count(*) into video_count from public.product_media
  where product_id = p_product_id and media_type = 'video';

  if image_count > image_limit then
    raise exception using errcode = '23514', message = 'PRODUCT_IMAGE_LIMIT';
  end if;
  if video_count > video_limit then
    raise exception using errcode = '23514', message = 'PRODUCT_VIDEO_LIMIT';
  end if;
end;
$fn$;

create or replace function public.product_media_limit_guard_v2()
returns trigger language plpgsql security definer set search_path = '' as $fn$
begin
  if tg_op = 'DELETE' then
    perform public.assert_product_media_limits_v2(old.product_id);
  elsif tg_table_name = 'products' then
    perform public.assert_product_media_limits_v2(new.id);
  else
    perform public.assert_product_media_limits_v2(new.product_id);
    if tg_op = 'UPDATE' and old.product_id is distinct from new.product_id then
      perform public.assert_product_media_limits_v2(old.product_id);
    end if;
  end if;
  return null;
end;
$fn$;

create constraint trigger products_media_limit_v2
after insert or update of main_image_url, gallery_urls, card_image_url, card_hover_image_url, commerce_kind
on public.products deferrable initially deferred for each row
execute function public.product_media_limit_guard_v2();

create constraint trigger product_media_limit_v2
after insert or update or delete on public.product_media
deferrable initially deferred for each row
execute function public.product_media_limit_guard_v2();

create or replace function public.product_media_image_reference_guard_v2()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  item public.products%rowtype;
begin
  if new.media_type <> 'image' then return null; end if;
  select * into item from public.products where id = new.product_id for update;
  if not found then return null; end if;
  if new.secure_url is distinct from item.main_image_url and
     new.secure_url is distinct from item.card_image_url and
     new.secure_url is distinct from item.card_hover_image_url and
     not (new.secure_url = any(coalesce(item.gallery_urls, '{}'::text[]))) then
    raise exception using errcode = '23514', message = 'MEDIA_NOT_REFERENCED';
  end if;
  return null;
end;
$fn$;

create constraint trigger product_media_image_reference_v2
after insert or update of product_id, secure_url, media_type on public.product_media
deferrable initially deferred for each row
execute function public.product_media_image_reference_guard_v2();

create function public.attach_product_media_v2(
  p_product_id uuid, p_public_id text, p_secure_url text, p_media_type text,
  p_slot text, p_alt_text text default '', p_display_order integer default null,
  p_replace_id uuid default null, p_expected_revision text default null,
  p_replace_url text default null, p_claim_only boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  item public.products%rowtype;
  existing public.product_media%rowtype;
  replaced public.product_media%rowtype;
  result_row public.product_media%rowtype;
  old_url text;
  retired_public_id text;
  retired_public_ids text[] := '{}'::text[];
  retired_secure_url text;
  retired_media_type text;
  retired_assets jsonb := '[]'::jsonb;
  gallery text[];
  gallery_position integer;
  next_main text;
  next_card text;
  next_hover text;
  target_order integer;
  primary_slot boolean;
  product_changed boolean := false;
  media_changed boolean := false;
  slot_satisfied boolean := false;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MEDIA_SERVICE_ROLE_REQUIRED';
  end if;
  if p_public_id is null or p_public_id !~ '^royal-fusion/products/' or
     p_secure_url is null or p_secure_url !~ '^https://res\.cloudinary\.com/' or
     p_media_type is null or p_media_type not in ('image', 'video') or
     p_slot is null or
     (p_media_type = 'image' and p_slot not in ('main', 'gallery', 'card', 'cardHover')) or
     (p_media_type = 'video' and p_slot <> 'video') or
     (p_media_type = 'image' and p_secure_url !~ '/image/upload/') or
     (p_media_type = 'video' and p_secure_url !~ '\.mp4(\?.*)?$') or
     (p_media_type = 'video' and p_secure_url !~ '/video/upload/') or
     length(coalesce(p_alt_text, '')) > 500 or
     p_display_order is not null and (p_display_order < 0 or p_display_order > 1000) then
    raise exception using errcode = '22023', message = 'INVALID_MEDIA_ATTACHMENT';
  end if;

  select * into item from public.products where id = p_product_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'PRODUCT_NOT_FOUND'; end if;
  -- Claiming establishes ownership of an already-saved reference; it never edits it.
  if p_claim_only then
    if p_media_type <> 'image' or p_replace_id is not null or p_replace_url is not null or
       not coalesce(case p_slot
         when 'main' then item.main_image_url = p_secure_url
         when 'card' then item.card_image_url = p_secure_url
         when 'cardHover' then item.card_hover_image_url = p_secure_url
         when 'gallery' then p_secure_url = any(coalesce(item.gallery_urls, '{}'::text[]))
         else false end, false) then
      raise exception using errcode = 'P0001', message = 'CATALOG_STALE';
    end if;
  end if;
  select * into existing from public.product_media where cloudinary_public_id = p_public_id;
  if found and (existing.product_id <> p_product_id or existing.secure_url <> p_secure_url or existing.media_type <> p_media_type) then
    raise exception using errcode = '23505', message = 'MEDIA_ALREADY_OWNED';
  end if;
  if existing.id is not null then
    slot_satisfied := case
      when p_media_type = 'video' then true
      when p_slot = 'main' then item.main_image_url = p_secure_url
      when p_slot = 'card' then item.card_image_url = p_secure_url
      when p_slot = 'cardHover' then item.card_hover_image_url = p_secure_url
      else p_secure_url = any(coalesce(item.gallery_urls, '{}'::text[]))
    end;
    if slot_satisfied and existing.alt_text = coalesce(p_alt_text, '') and
       (p_display_order is null or existing.display_order = p_display_order) and
       (p_media_type = 'video' or existing.is_primary = (item.main_image_url = p_secure_url)) and
       (p_replace_id is null or p_replace_id = existing.id or not exists (
          select 1 from public.product_media where id = p_replace_id and product_id = p_product_id
       )) and
       (p_replace_url is null or p_replace_url = p_secure_url or not exists (
          select 1 from unnest(array[item.main_image_url, item.card_image_url, item.card_hover_image_url] ||
            coalesce(item.gallery_urls, '{}'::text[])) as retry_refs(url) where retry_refs.url = p_replace_url
       )) then
      return jsonb_build_object('id', existing.id, 'productId', p_product_id,
        'publicId', p_public_id, 'secureUrl', p_secure_url, 'mediaType', p_media_type,
        'slot', p_slot, 'displayOrder', existing.display_order, 'idempotent', true,
        'retiredPublicId', null, 'retiredPublicIds', '[]'::jsonb, 'retiredAssets', '[]'::jsonb,
        'catalogRevision', item.catalog_revision::text);
    end if;
  end if;
  if p_expected_revision is not null and item.catalog_revision::text <> p_expected_revision then
    raise exception using errcode = 'P0001', message = 'CATALOG_STALE';
  end if;
  if p_replace_id is not null then
    if p_media_type = 'image' and p_slot <> 'gallery' then
      raise exception using errcode = '22023', message = 'INVALID_MEDIA_REPLACEMENT';
    end if;
    select * into replaced from public.product_media where id = p_replace_id and product_id = p_product_id;
    if not found or replaced.media_type <> p_media_type then
      raise exception using errcode = '22023', message = 'INVALID_MEDIA_REPLACEMENT';
    end if;
    if replaced.cloudinary_public_id = p_public_id then p_replace_id := null; end if;
  end if;
  if p_replace_url is not null and p_media_type <> 'image' then
    raise exception using errcode = '22023', message = 'INVALID_MEDIA_REPLACEMENT';
  end if;
  if p_replace_id is not null and p_replace_url is not null and replaced.secure_url <> p_replace_url then
    raise exception using errcode = '22023', message = 'INVALID_MEDIA_REPLACEMENT';
  end if;

  gallery := coalesce(item.gallery_urls, '{}'::text[]);
  if p_media_type = 'image' then
    if p_slot = 'main' then old_url := item.main_image_url;
    elsif p_slot = 'card' then old_url := item.card_image_url;
    elsif p_slot = 'cardHover' then old_url := item.card_hover_image_url;
    else old_url := coalesce(p_replace_url, replaced.secure_url);
    end if;
    if p_replace_url is not null and old_url is distinct from p_replace_url then
      raise exception using errcode = '22023', message = 'INVALID_MEDIA_REPLACEMENT';
    end if;
    if p_slot = 'gallery' and old_url is not null then
      gallery_position := array_position(gallery, old_url);
      if gallery_position is null then raise exception using errcode = '22023', message = 'MEDIA_NOT_REFERENCED'; end if;
      gallery := array_replace(gallery, old_url, p_secure_url);
    elsif p_slot = 'gallery' and not (p_secure_url = any(gallery)) then
      gallery := array_append(gallery, p_secure_url);
    end if;
    next_main := case when p_slot = 'main' or (old_url is not null and item.main_image_url = old_url) then p_secure_url else item.main_image_url end;
    next_card := case when p_slot = 'card' or (old_url is not null and item.card_image_url = old_url) then p_secure_url else item.card_image_url end;
    next_hover := case when p_slot = 'cardHover' or (old_url is not null and item.card_hover_image_url = old_url) then p_secure_url else item.card_hover_image_url end;
    if p_slot <> 'gallery' and old_url is not null then gallery := array_replace(gallery, old_url, p_secure_url); end if;
    product_changed := next_main is distinct from item.main_image_url or next_card is distinct from item.card_image_url or
      next_hover is distinct from item.card_hover_image_url or gallery is distinct from item.gallery_urls;
    if product_changed then
      update public.products set main_image_url=next_main, card_image_url=next_card,
        card_hover_image_url=next_hover, gallery_urls=gallery
      where id=p_product_id;
    end if;
    primary_slot := next_main = p_secure_url;
    target_order := coalesce(p_display_order, existing.display_order, 0);
  else
    if p_replace_id is not null then target_order := replaced.display_order;
    elsif existing.id is not null then target_order := coalesce(p_display_order, existing.display_order);
    else target_order := coalesce(p_display_order, (select coalesce(max(display_order), -1) + 1 from public.product_media where product_id = p_product_id and media_type = 'video'));
    end if;
    primary_slot := false;
  end if;

  if primary_slot then
    update public.product_media set is_primary = false
      where product_id = p_product_id and is_primary and id is distinct from existing.id;
    if found then media_changed := true; end if;
  end if;
  if existing.id is not null then
    result_row := existing;
    update public.product_media set alt_text = coalesce(p_alt_text, ''),
      display_order = target_order,
      is_primary = primary_slot, updated_at = now()
    where id = existing.id and (alt_text is distinct from coalesce(p_alt_text, '') or
      display_order is distinct from target_order or is_primary is distinct from primary_slot)
    returning * into result_row;
    if found then media_changed := true; else result_row := existing; end if;
  else
    insert into public.product_media(product_id, cloudinary_public_id, secure_url, alt_text, media_type, display_order, is_primary)
    values(p_product_id, p_public_id, p_secure_url, coalesce(p_alt_text, ''), p_media_type,
      target_order, primary_slot)
    returning * into result_row;
    media_changed := true;
  end if;

  if p_replace_id is not null and replaced.id <> result_row.id then
    if p_media_type = 'video' or not exists(select 1 from unnest(array[
      (select main_image_url from public.products where id=p_product_id),
      (select card_image_url from public.products where id=p_product_id),
      (select card_hover_image_url from public.products where id=p_product_id)] ||
      coalesce((select gallery_urls from public.products where id=p_product_id), '{}'::text[])) as refs(url)
      where url = replaced.secure_url) then
      delete from public.product_media where id = replaced.id;
      retired_public_id := replaced.cloudinary_public_id;
      retired_secure_url := replaced.secure_url;
      retired_media_type := replaced.media_type;
      media_changed := true;
    end if;
  elsif old_url is not null and old_url <> p_secure_url and
    not exists(select 1 from unnest(array[(select main_image_url from public.products where id=p_product_id),
      (select card_image_url from public.products where id=p_product_id),
      (select card_hover_image_url from public.products where id=p_product_id)] ||
      coalesce((select gallery_urls from public.products where id=p_product_id), '{}'::text[])) as refs(url) where url = old_url) then
    delete from public.product_media where product_id = p_product_id and secure_url = old_url
    returning cloudinary_public_id, secure_url, media_type
      into retired_public_id, retired_secure_url, retired_media_type;
  end if;
  if retired_public_id is not null then
    retired_public_ids := array_append(retired_public_ids, retired_public_id);
    retired_assets := jsonb_build_array(jsonb_build_object(
      'publicId', retired_public_id, 'secureUrl', retired_secure_url, 'mediaType', retired_media_type));
  end if;
  if product_changed or media_changed then
    update public.products set catalog_revision = catalog_revision + 1 where id = p_product_id;
  end if;
  perform public.assert_product_media_limits_v2(p_product_id);
  return jsonb_build_object('id', result_row.id, 'productId', p_product_id,
    'publicId', p_public_id, 'secureUrl', p_secure_url, 'mediaType', p_media_type,
    'slot', p_slot, 'displayOrder', result_row.display_order,
    'retiredPublicId', retired_public_id, 'retiredPublicIds', retired_public_ids,
    'retiredAssets', retired_assets,
    'catalogRevision', (select catalog_revision::text from public.products where id=p_product_id));
end;
$fn$;

create function public.remove_product_media_v2(p_product_id uuid, p_media_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  item public.products%rowtype;
  media public.product_media%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MEDIA_SERVICE_ROLE_REQUIRED';
  end if;
  select * into item from public.products where id=p_product_id for update;
  if not found then raise exception using errcode='P0002', message='PRODUCT_NOT_FOUND'; end if;
  select * into media from public.product_media where id=p_media_id and product_id=p_product_id;
  if not found then raise exception using errcode='P0002', message='MEDIA_NOT_FOUND'; end if;
  if item.main_image_url=media.secure_url then
    raise exception using errcode='23514', message='MAIN_IMAGE_REQUIRED';
  end if;
  if media.media_type='image' then
    update public.products set gallery_urls=array_remove(gallery_urls,media.secure_url),
      card_image_url=case when card_image_url=media.secure_url then '' else card_image_url end,
      card_hover_image_url=case when card_hover_image_url=media.secure_url then '' else card_hover_image_url end,
      catalog_revision=catalog_revision+1 where id=p_product_id;
  else
    update public.products set catalog_revision=catalog_revision+1 where id=p_product_id;
  end if;
  delete from public.product_media where id=p_media_id;
  perform public.assert_product_media_limits_v2(p_product_id);
  return jsonb_build_object('productId',p_product_id,'mediaId',p_media_id,
    'secureUrl',media.secure_url,'publicId',media.cloudinary_public_id,'mediaType',media.media_type,
    'catalogRevision',(select catalog_revision::text from public.products where id=p_product_id));
end;
$fn$;

create function public.reorder_product_videos_v2(p_product_id uuid, p_media_ids uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  item public.products%rowtype;
  current_ids uuid[];
  media_id uuid;
  position integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode='42501', message='MEDIA_SERVICE_ROLE_REQUIRED';
  end if;
  select * into item from public.products where id=p_product_id for update;
  if not found then raise exception using errcode='P0002', message='PRODUCT_NOT_FOUND'; end if;
  select coalesce(array_agg(id order by id),'{}'::uuid[]) into current_ids
  from public.product_media where product_id=p_product_id and media_type='video';
  if p_media_ids is null or cardinality(p_media_ids) <> cardinality(current_ids) or
    coalesce((select array_agg(id order by id) from unnest(p_media_ids) as submitted(id)),'{}'::uuid[]) <> current_ids then
    raise exception using errcode='22023', message='INVALID_VIDEO_ORDER';
  end if;
  foreach media_id in array p_media_ids loop
    update public.product_media set display_order=position,updated_at=now()
      where id=media_id and product_id=p_product_id and media_type='video';
    position := position + 1;
  end loop;
  update public.products set catalog_revision=catalog_revision+1 where id=p_product_id;
  return jsonb_build_object('productId',p_product_id,
    'catalogRevision',(select catalog_revision::text from public.products where id=p_product_id));
end;
$fn$;

revoke all on function public.assert_product_media_limits_v2(uuid) from public, anon, authenticated;
revoke all on function public.product_media_limit_guard_v2() from public, anon, authenticated;
revoke all on function public.product_media_image_reference_guard_v2() from public, anon, authenticated;
revoke all on function public.attach_product_media_v2(uuid,text,text,text,text,text,integer,uuid,text,text,boolean) from public, anon, authenticated;
revoke all on function public.remove_product_media_v2(uuid,uuid) from public, anon, authenticated;
revoke all on function public.reorder_product_videos_v2(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.attach_product_media_v2(uuid,text,text,text,text,text,integer,uuid,text,text,boolean) to service_role;
grant execute on function public.remove_product_media_v2(uuid,uuid) to service_role;
grant execute on function public.reorder_product_videos_v2(uuid,uuid[]) to service_role;

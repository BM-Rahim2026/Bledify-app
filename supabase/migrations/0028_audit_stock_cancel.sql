-- Audit fixes and two marketplace basics:
-- 1. indexes on foreign keys and the admin's date-range queries; 2. a shop's commission terms are private;
-- 3. stock for one-off pieces (sold out = cannot be ordered); 4. buyers can cancel an order the shop has not confirmed.

-- 1. indexes
create index if not exists members_invite_idx on public.members (invite_id);
create index if not exists members_invited_by_idx on public.members (invited_by);
create index if not exists favorites_product_idx on public.favorites (product_id);
create index if not exists favorites_shop_idx on public.favorites (shop_id);
create index if not exists reviews_customer_idx on public.reviews (customer_id);
create index if not exists seller_ledger_order_idx on public.seller_ledger (order_id);
create index if not exists offer_entries_product_idx on public.offer_entries (product_id);
create index if not exists offer_entries_shop_idx on public.offer_entries (shop_id);
create index if not exists reports_shop_idx on public.reports (shop_id);
create index if not exists reports_reporter_idx on public.reports (reporter_id);
create index if not exists access_requests_invite_idx on public.access_requests (invite_id);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_shop_status_idx on public.orders (shop_id, status);

-- 2. payout_terms (used by the order trigger) answered any member about any shop's commission:
--    now only the shop's owner, the team, or the database itself (no signed-in user).
create or replace function public.payout_terms(p_shop uuid, out pct numeric, out delay int)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and not exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid()) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select coalesce(s.commission_pct, ps.commission_pct), ps.payout_delay_days into pct, delay
  from public.platform_settings ps left join public.shops s on s.id = p_shop;
end $$;

-- 3. stock: null = made to order / not counted; a number = pieces left
alter table public.products add column if not exists stock int check (stock is null or stock >= 0);

-- every order (Bledify or recorded by the shop) takes its pieces; not enough → OUT_OF_STOCK
create or replace function public.orders_take_stock()
returns trigger language plpgsql security definer set search_path = public as $$
declare it jsonb; left_ int; pname text;
begin
  for it in select * from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) loop
    continue when (it->>'product_id') is null;
    select stock, name into left_, pname from public.products where id = (it->>'product_id')::uuid for update;
    continue when left_ is null;
    if left_ < greatest((it->>'quantity')::int, 0) then
      raise exception 'OUT_OF_STOCK' using errcode = 'P0409', detail = coalesce(pname, '');
    end if;
    update public.products set stock = stock - greatest((it->>'quantity')::int, 0) where id = (it->>'product_id')::uuid;
  end loop;
  return null;
end $$;
drop trigger if exists orders_take_stock on public.orders;
create trigger orders_take_stock after insert on public.orders
  for each row execute function public.orders_take_stock();

-- a cancelled (or returned) order gives its pieces back, once
create or replace function public.orders_give_back_stock()
returns trigger language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  if new.status in ('cancelled', 'returned') and old.status not in ('cancelled', 'returned') then
    for it in select * from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) loop
      continue when (it->>'product_id') is null;
      update public.products set stock = stock + greatest((it->>'quantity')::int, 0)
      where id = (it->>'product_id')::uuid and stock is not null;
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists orders_give_back_stock on public.orders;
create trigger orders_give_back_stock after update of status on public.orders
  for each row execute function public.orders_give_back_stock();
revoke all on function public.orders_take_stock() from public, anon, authenticated;
revoke all on function public.orders_give_back_stock() from public, anon, authenticated;

-- stock in what buyers see
create or replace function public.product_card(p public.products, s public.shops)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.name, 'price_dzd', p.price_dzd, 'stock', p.stock,
    'image', coalesce(p.images[1], ''), 'category', p.category, 'subcategory', p.subcategory, 'tags', to_jsonb(p.tags),
    'shop_id', s.id, 'shop_name', s.name, 'shop_slug', s.slug, 'shop_wilaya', s.wilaya,
    'shop_verified', s.verified) || (
    select jsonb_build_object('rating', round(avg(r.rating), 1), 'review_count', count(*))
    from public.reviews r where r.product_id = p.id and not r.hidden)
$$;

create or replace function public.public_product(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.name, 'description', p.description, 'story', p.story, 'price_dzd', p.price_dzd, 'stock', p.stock,
    'images', to_jsonb(p.images), 'category', p.category, 'subcategory', p.subcategory, 'tags', to_jsonb(p.tags),
    'pay_cod', p.pay_cod, 'pay_card', p.pay_card, 'deposit_pct', p.deposit_pct,
    'shop', jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug, 'wilaya', s.wilaya,
      'description', s.description, 'delivery_home_dzd', s.delivery_home_dzd,
      'delivery_desk_dzd', s.delivery_desk_dzd, 'delivery_zones', s.delivery_zones, 'verified', s.verified,
      'logo', s.logo, 'logo_url', s.logo_url, 'category', public.shop_category(s.id),
      'delivered_count', (select count(*) from public.orders o where o.shop_id = s.id and o.status = 'delivered'))
      || public.shop_rating(s.id),
    'reviews', coalesce((
      select jsonb_agg(x.j) from (
        select public.review_json(r) j from public.reviews r
        where r.product_id = p.id and not r.hidden order by r.created_at desc limit 20) x), '[]'::jsonb),
    'related', coalesce((
      select jsonb_agg(x.card) from (
        select public.product_card(p2, s) card from public.products p2
        where p2.shop_id = s.id and p2.active and p2.id <> p.id
        order by p2.position, p2.created_at limit 6) x), '[]'::jsonb)
  ) || (select jsonb_build_object('rating', round(avg(r.rating), 1), 'review_count', count(*))
        from public.reviews r where r.product_id = p.id and not r.hidden)
  from public.products p join public.shops s on s.id = p.shop_id
  where p.id = p_id and p.active
$$;

create or replace function public.get_public_shop(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name, 'slug', s.slug, 'description', s.description,
    'wilaya', s.wilaya, 'verified', s.verified,
    'logo', s.logo, 'logo_url', s.logo_url, 'category', public.shop_category(s.id),
    'delivery_home_dzd', s.delivery_home_dzd, 'delivery_desk_dzd', s.delivery_desk_dzd,
    'delivery_zones', s.delivery_zones,
    'cover', coalesce(nullif(s.cover_url, ''),
             (select p.images[1] from public.products p
              where p.shop_id = s.id and p.active and array_length(p.images, 1) > 0
              order by p.position, p.created_at limit 1), ''),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'description', p.description, 'category', p.category,
        'price_dzd', p.price_dzd, 'stock', p.stock, 'images', to_jsonb(p.images),
        'pay_cod', p.pay_cod, 'pay_card', p.pay_card, 'deposit_pct', p.deposit_pct) order by p.position, p.created_at)
      from public.products p where p.shop_id = s.id and p.active), '[]'::jsonb),
    'delivered_count', (select count(*) from public.orders o where o.shop_id = s.id and o.status = 'delivered'),
    'reviews', coalesce((
      select jsonb_agg(x.j) from (
        select public.review_json(r) || jsonb_build_object('product_name', p.name) j
        from public.reviews r join public.products p on p.id = r.product_id
        where r.shop_id = s.id and not r.hidden order by r.created_at desc limit 6) x), '[]'::jsonb)
  ) || public.shop_rating(s.id)
  from public.shops s where s.slug = lower(p_slug) and s.status = 'approved' and not s.suspended
$$;

-- 4. the buyer cancels an order the shop has not confirmed yet (a paid deposit becomes a refund due)
create or replace function public.cancel_my_order(p_order uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = '42501'; end if;
  perform set_config('bledify.buyer_cancel', 'on', true);
  update public.orders set status = 'cancelled'
  where id = p_order and customer_id = auth.uid() and status in ('new', 'pending');
  if not found then raise exception 'ORDER_NOT_CANCELLABLE' using errcode = 'P0409'; end if;
  perform set_config('bledify.buyer_cancel', 'off', true);
end $$;
revoke all on function public.cancel_my_order(uuid) from public, anon;
grant execute on function public.cancel_my_order(uuid) to authenticated;

create or replace function public.notify_order()
returns trigger language plpgsql security definer set search_path = public as $$
declare shop_name text;
begin
  if new.source <> 'shop' then return null; end if;
  select name into shop_name from public.shops where id = new.shop_id;
  if (tg_op = 'INSERT' and new.payment_status not in ('pending', 'failed'))
     or (tg_op = 'UPDATE' and old.payment_status = 'pending' and new.payment_status = 'paid') then
    perform public.notify(new.owner_id, 'order_new',
      jsonb_build_object('number', new.number, 'total', new.total_dzd, 'name', new.customer_name), '/seller/orders/' || new.id);
  end if;
  -- cancelled by the buyer: the shop is told, not the buyer
  if tg_op = 'UPDATE' and new.status = 'cancelled' and old.status is distinct from 'cancelled'
     and current_setting('bledify.buyer_cancel', true) = 'on' then
    perform public.notify(new.owner_id, 'order_cancelled_by_buyer',
      jsonb_build_object('number', new.number, 'name', new.customer_name), '/seller/orders/' || new.id);
    return null;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('confirmed', 'shipped', 'delivered', 'cancelled') then
    perform public.notify(new.customer_id, 'order_' || new.status,
      jsonb_build_object('number', new.number, 'shop', shop_name), '/orders');
  end if;
  return null;
end $$;
drop trigger if exists notify_order on public.orders;
create trigger notify_order after insert or update of status, payment_status on public.orders
  for each row execute function public.notify_order();

-- report / dispute handled
create or replace function public.notify_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('resolved', 'dismissed') then
    perform public.notify(new.reporter_id, 'report_' || new.status,
      jsonb_build_object('kind', new.kind, 'resolution', new.resolution), case when new.kind = 'order' then '/orders' else '' end);
  end if;
  return null;
end $$;
drop trigger if exists notify_report on public.reports;
create trigger notify_report after update of status on public.reports
  for each row execute function public.notify_report();

-- ---------------------------------------------------------------- graduated warnings to shops
-- warning → final warning → suspension (admin_update_shop). Each is shown to the shop.
create table if not exists public.shop_warnings (
  id bigserial primary key,
  shop_id uuid not null references public.shops (id) on delete cascade,
  level text not null check (level in ('warning', 'final')),
  reason text not null check (reason in ('imported', 'late_shipping', 'cancellations', 'quality', 'listing_rules',
                                          'outside_contact', 'behaviour', 'other')),
  details text not null default '' check (length(details) <= 1000),
  admin_email text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists shop_warnings_shop_idx on public.shop_warnings (shop_id, created_at desc);
alter table public.shop_warnings enable row level security;
revoke all on public.shop_warnings from anon, authenticated;

create or replace function public.admin_warn_shop(p_shop uuid, p_level text, p_reason text, p_details text default '')
returns bigint language plpgsql volatile security definer set search_path = public, auth as $$
declare wid bigint; s record; me text;
begin
  perform public.require_admin();
  select * into s from public.shops where id = p_shop;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select email into me from auth.users where id = auth.uid();
  insert into public.shop_warnings (shop_id, level, reason, details, admin_email)
  values (p_shop, p_level, p_reason, coalesce(p_details, ''), coalesce(me, '')) returning id into wid;
  perform public.notify(s.owner_id, 'shop_warning_' || p_level,
                        jsonb_build_object('shop', s.name, 'reason', p_reason, 'details', coalesce(p_details, '')), '/seller');
  insert into public.admin_audit (admin_id, admin_email, action, target_type, target_id, details)
  values (auth.uid(), coalesce(me, ''), 'warn', 'shops', p_shop::text,
          jsonb_build_object('level', p_level, 'reason', p_reason, 'details', coalesce(p_details, '')));
  return wid;
end $$;

create or replace function public.admin_shop_warnings(p_shop uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(to_jsonb(w) order by w.created_at desc) from public.shop_warnings w where w.shop_id = p_shop), '[]'::jsonb);
end $$;

-- the shop's own warnings of the last 6 months
create or replace function public.my_shop_warnings()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'level', w.level, 'reason', w.reason, 'details', w.details,
                                               'created_at', w.created_at) order by w.created_at desc), '[]'::jsonb)
  from public.shop_warnings w join public.shops s on s.id = w.shop_id
  where s.owner_id = auth.uid() and w.created_at > now() - interval '180 days'
$$;

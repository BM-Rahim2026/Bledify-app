-- Admin lists page through everything (100 rows a page, newest first) instead of stopping at 200-500.
-- Each list function gains p_offset; the order is made stable (created_at, then id) so pages never overlap.

drop function if exists public.admin_orders(text, text, text);
create or replace function public.admin_orders(p_q text default '', p_status text default '', p_payment text default '', p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(x.j order by x.created_at desc, x.id desc) from (
    select o.created_at, o.id, jsonb_build_object(
      'id', o.id, 'number', o.number, 'status', o.status, 'payment_status', o.payment_status,
      'payment_method', o.payment_method, 'total_dzd', o.total_dzd, 'amount_online_dzd', o.amount_online_dzd,
      'customer_name', o.customer_name, 'phone', o.phone, 'wilaya', o.wilaya, 'created_at', o.created_at,
      'source', o.source, 'items_count', jsonb_array_length(o.items),
      'shop', jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug)) j
    from public.orders o join public.shops s on s.id = o.shop_id
    where (coalesce(p_q, '') = '' or o.number ilike '%' || p_q || '%' or o.customer_name ilike '%' || p_q || '%'
           or o.phone like '%' || regexp_replace(p_q, '\D', '', 'g') || '%' and regexp_replace(p_q, '\D', '', 'g') <> ''
           or s.name ilike '%' || p_q || '%')
      and (coalesce(p_status, '') = '' or o.status = p_status)
      and (coalesce(p_payment, '') = '' or o.payment_status = p_payment)
    order by o.created_at desc, o.id desc limit 100 offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_orders(text, text, text, int) from public, anon;
grant execute on function public.admin_orders(text, text, text, int) to authenticated;

drop function if exists public.admin_shops(text, text);
create or replace function public.admin_shops(p_q text default '', p_filter text default '', p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(x.j order by x.created_at desc, x.id desc) from (
    select s.created_at, s.id, jsonb_build_object(
      'id', s.id, 'name', s.name, 'slug', s.slug, 'wilaya', s.wilaya, 'verified', s.verified,
      'suspended', s.suspended, 'is_demo', s.is_demo, 'status', s.status, 'created_at', s.created_at, 'email', u.email,
      'phone', s.phone, 'logo', s.logo, 'logo_url', s.logo_url, 'category', public.shop_category(s.id),
      'products', (select count(*) from public.products p where p.shop_id = s.id),
      'orders', (select count(*) from public.orders o where o.shop_id = s.id and o.payment_status not in ('pending', 'failed')),
      'delivered', (select count(*) from public.orders o where o.shop_id = s.id and o.status = 'delivered')) j
    from public.shops s join auth.users u on u.id = s.owner_id
    where (coalesce(p_q, '') = '' or s.name ilike '%' || p_q || '%' or s.slug ilike '%' || p_q || '%'
           or u.email ilike '%' || p_q || '%' or s.phone like '%' || p_q || '%')
      and (coalesce(p_filter, '') = ''
           or (p_filter = 'unverified' and not s.verified)
           or (p_filter = 'verified' and s.verified)
           or (p_filter = 'suspended' and s.suspended)
           or (p_filter = 'demo' and s.is_demo)
           or (p_filter = 'pending' and s.status = 'pending')
           or (p_filter = 'rejected' and s.status = 'rejected'))
    order by s.created_at desc, s.id desc limit 100 offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_shops(text, text, int) from public, anon;
grant execute on function public.admin_shops(text, text, int) to authenticated;

drop function if exists public.admin_products(text, text, text);
create or replace function public.admin_products(p_q text default '', p_category text default '', p_filter text default '', p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(x.j order by x.created_at desc, x.id desc) from (
    select p.created_at, p.id, jsonb_build_object(
      'id', p.id, 'name', p.name, 'price_dzd', p.price_dzd, 'image', coalesce(p.images[1], ''),
      'category', p.category, 'subcategory', p.subcategory, 'active', p.active, 'seller_active', p.seller_active,
      'blocked', p.blocked, 'block_reason', p.block_reason, 'created_at', p.created_at,
      'shop', jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug, 'suspended', s.suspended)) j
    from public.products p join public.shops s on s.id = p.shop_id
    where (coalesce(p_q, '') = '' or p.name ilike '%' || p_q || '%' or s.name ilike '%' || p_q || '%')
      and (coalesce(p_category, '') = '' or p.category = p_category)
      and (coalesce(p_filter, '') = ''
           or (p_filter = 'blocked' and p.blocked)
           or (p_filter = 'hidden' and not p.active and not p.blocked)
           or (p_filter = 'visible' and p.active))
    order by p.created_at desc, p.id desc limit 100 offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_products(text, text, text, int) from public, anon;
grant execute on function public.admin_products(text, text, text, int) to authenticated;

drop function if exists public.admin_customers(text, text);
create or replace function public.admin_customers(p_q text default '', p_filter text default '', p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(x.j order by x.created_at desc, x.id desc) from (
    select u.created_at, u.id, jsonb_build_object('id', u.id, 'email', u.email, 'name', u.raw_user_meta_data->>'full_name',
      'phone', u.raw_user_meta_data->>'phone', 'created_at', u.created_at, 'confirmed', u.email_confirmed_at is not null,
      'orders', coalesce(st.orders, 0), 'delivered', coalesce(st.delivered, 0), 'refused', coalesce(st.refused, 0),
      'spent', coalesce(st.spent, 0), 'last_order', st.last_order,
      'shop', (select jsonb_build_object('id', s.id, 'name', s.name) from public.shops s where s.owner_id = u.id),
      'blocked', b.user_id is not null) j
    from auth.users u
    left join (select customer_id, count(*) orders, count(*) filter (where status = 'delivered') delivered,
                 count(*) filter (where status in ('returned', 'cancelled')) refused,
                 sum(total_dzd) filter (where status = 'delivered') spent, max(created_at) last_order
               from public.orders where customer_id is not null and payment_status not in ('pending', 'failed') group by customer_id) st on st.customer_id = u.id
    left join public.blocked_users b on b.user_id = u.id
    where (coalesce(p_q, '') = '' or u.email ilike '%' || p_q || '%' or u.raw_user_meta_data->>'full_name' ilike '%' || p_q || '%'
           or u.raw_user_meta_data->>'phone' like '%' || p_q || '%')
      and (coalesce(p_filter, '') = ''
           or (p_filter = 'buyers' and st.orders > 0)
           or (p_filter = 'sellers' and exists (select 1 from public.shops s where s.owner_id = u.id))
           or (p_filter = 'risky' and coalesce(st.refused, 0) >= 2)
           or (p_filter = 'blocked' and b.user_id is not null))
    order by u.created_at desc, u.id desc limit 100 offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_customers(text, text, int) from public, anon;
grant execute on function public.admin_customers(text, text, int) to authenticated;

drop function if exists public.admin_reviews(text);
create or replace function public.admin_reviews(p_filter text default '', p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(x.j order by x.created_at desc, x.id desc) from (
    select r.created_at, r.id, jsonb_build_object('id', r.id, 'author', r.author, 'rating', r.rating, 'comment', r.comment,
      'hidden', r.hidden, 'created_at', r.created_at, 'product', jsonb_build_object('id', p.id, 'name', p.name),
      'shop', jsonb_build_object('name', s.name, 'slug', s.slug)) j
    from public.reviews r join public.products p on p.id = r.product_id join public.shops s on s.id = r.shop_id
    where coalesce(p_filter, '') = '' or (p_filter = 'hidden' and r.hidden) or (p_filter = 'low' and r.rating <= 2)
    order by r.created_at desc, r.id desc limit 100 offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_reviews(text, int) from public, anon;
grant execute on function public.admin_reviews(text, int) to authenticated;

drop function if exists public.admin_reports(text, text);
create or replace function public.admin_reports(p_status text default 'open', p_kind text default '', p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(x.j order by x.created_at desc, x.id desc) from (
    select r.created_at, r.id, jsonb_build_object('id', r.id, 'kind', r.kind, 'target_id', r.target_id, 'reason', r.reason, 'details', r.details,
      'status', r.status, 'resolution', r.resolution, 'resolved_by', r.resolved_by, 'created_at', r.created_at, 'resolved_at', r.resolved_at,
      'reporter', jsonb_build_object('id', r.reporter_id, 'email', (select email from auth.users where id = r.reporter_id)),
      'shop', (select jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug) from public.shops s where s.id = r.shop_id),
      'target', case r.kind
        when 'product' then (select jsonb_build_object('name', p.name, 'image', coalesce(p.images[1], ''), 'blocked', p.blocked) from public.products p where p.id = r.target_id)
        when 'order' then (select jsonb_build_object('name', o.number, 'status', o.status, 'payment_status', o.payment_status, 'total_dzd', o.total_dzd)
                           from public.orders o where o.id = r.target_id)
        else (select jsonb_build_object('name', s.name, 'suspended', s.suspended) from public.shops s where s.id = r.target_id) end,
      'shop_reports', (select count(*) from public.reports r2 where r2.shop_id = r.shop_id)) j
    from public.reports r
    where (coalesce(p_status, '') = '' or r.status = p_status) and (coalesce(p_kind, '') = '' or r.kind = p_kind)
    order by r.created_at desc, r.id desc limit 100 offset greatest(coalesce(p_offset, 0), 0)) x), '[]'::jsonb);
end $$;
revoke all on function public.admin_reports(text, text, int) from public, anon;
grant execute on function public.admin_reports(text, text, int) to authenticated;

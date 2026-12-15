-- In-house error monitoring: server and browser errors, grouped by cause (fingerprint), shown at /admin/errors
-- and counted in the team's morning email. Written only by the server (service role).
create table if not exists public.app_errors (
  fingerprint text primary key check (length(fingerprint) between 8 and 64),
  source text not null check (source in ('server', 'client', 'api')),
  message text not null check (length(message) <= 500),
  path text not null default '' check (length(path) <= 300),
  stack text not null default '' check (length(stack) <= 4000),
  digest text not null default '',
  user_agent text not null default '' check (length(user_agent) <= 300),
  user_id uuid,
  count int not null default 1,
  users int not null default 1,         -- rough number of distinct accounts hit (last one counted)
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by text not null default ''
);
create index if not exists app_errors_open_idx on public.app_errors (last_seen desc) where resolved_at is null;
alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;

-- One occurrence: new group, or count + 1 (a resolved error that comes back reopens). At most 2000 groups.
create or replace function public.log_app_error(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare fp text := left(coalesce(p->>'fingerprint', ''), 64);
begin
  if length(fp) < 8 then return; end if;
  if not exists (select 1 from public.app_errors where fingerprint = fp)
     and (select count(*) from public.app_errors) >= 2000 then return; end if;
  insert into public.app_errors (fingerprint, source, message, path, stack, digest, user_agent, user_id)
  values (fp, coalesce(nullif(p->>'source', ''), 'server'), left(coalesce(p->>'message', ''), 500),
          left(coalesce(p->>'path', ''), 300), left(coalesce(p->>'stack', ''), 4000), left(coalesce(p->>'digest', ''), 100),
          left(coalesce(p->>'user_agent', ''), 300), nullif(p->>'user_id', '')::uuid)
  on conflict (fingerprint) do update set
    count = app_errors.count + 1,
    users = app_errors.users + case when excluded.user_id is distinct from app_errors.user_id and excluded.user_id is not null then 1 else 0 end,
    last_seen = now(), path = excluded.path, stack = case when excluded.stack <> '' then excluded.stack else app_errors.stack end,
    digest = excluded.digest, user_agent = excluded.user_agent, user_id = coalesce(excluded.user_id, app_errors.user_id),
    resolved_at = null, resolved_by = '';
end $$;
revoke all on function public.log_app_error(jsonb) from public, anon, authenticated;
grant execute on function public.log_app_error(jsonb) to service_role;

-- p_status: open | resolved | ''
create or replace function public.admin_errors(p_status text default 'open')
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(to_jsonb(e) || jsonb_build_object('user_email', u.email) order by e.last_seen desc)
    from (select * from public.app_errors
          where p_status = '' or (p_status = 'open') = (resolved_at is null)
          order by last_seen desc limit 300) e
    left join auth.users u on u.id = e.user_id), '[]'::jsonb);
end $$;

create or replace function public.admin_resolve_error(p_fingerprint text, p_resolved boolean)
returns void language plpgsql volatile security definer set search_path = public, auth as $$
begin
  perform public.require_admin();
  update public.app_errors set
    resolved_at = case when p_resolved then now() end,
    resolved_by = case when p_resolved then coalesce((select email from auth.users where id = auth.uid()), '') else '' end
  where fingerprint = p_fingerprint;
end $$;

-- the team's to-do list counts errors seen in the last 7 days that are not marked resolved
create or replace function public.todo_counts()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'applications', (select count(*) from public.shops where status = 'pending'),
    'review_queue', (select count(*) from public.products p join public.shops s on s.id = p.shop_id
                     where p.reviewed_at is null and not p.blocked and s.status = 'approved' and not s.verified),
    'reports', (select count(*) from public.reports where status = 'open'),
    'refunds', (select count(*) from public.orders where payment_status = 'refund_due'),
    'offers', (select count(*) from public.offer_entries where status = 'pending'),
    'access_requests', (select count(*) from public.access_requests where status = 'pending'),
    'errors', (select count(*) from public.app_errors where resolved_at is null and last_seen > now() - interval '7 days'))
$$;
revoke all on function public.todo_counts() from public, anon, authenticated;

revoke all on function public.admin_errors(text) from public, anon;
revoke all on function public.admin_resolve_error(text, boolean) from public, anon;
grant execute on function public.admin_errors(text) to authenticated;
grant execute on function public.admin_resolve_error(text, boolean) to authenticated;

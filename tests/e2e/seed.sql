-- Fixtures for the browser tests (any password works with the fake auth server).
insert into auth.users (id, email, raw_user_meta_data, created_at, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'admin@e2e.test',  '{"full_name":"Admin E2E"}',  now() - interval '30 days', now()),
  ('22222222-2222-2222-2222-222222222222', 'seller@e2e.test', '{"full_name":"Samia Atelier"}', now() - interval '20 days', now()),
  ('33333333-3333-3333-3333-333333333333', 'buyer@e2e.test',  '{"full_name":"Karim Client","phone":"0661234567"}', now() - interval '10 days', now()),
  ('44444444-4444-4444-4444-444444444444', 'outsider@e2e.test', '{"full_name":"Sans Invitation"}', now() - interval '1 day', now());
insert into public.members (user_id) values
  ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222'), ('33333333-3333-3333-3333-333333333333');
insert into public.admins (user_id) values ('11111111-1111-1111-1111-111111111111');

insert into public.shops (id, owner_id, name, slug, wilaya, description, status, delivery_home_dzd, delivery_desk_dzd)
values ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'Atelier E2E', 'atelier-e2e',
        '16 - Alger', 'Tapis et douceurs faits main.', 'approved', 600, 400);
insert into public.products (id, owner_id, shop_id, name, price_dzd, category, subcategory, stock, active, description) values
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001',
   'Tapis kabyle unique', 9000, 'home', 'rugs', 1, true, 'Pièce unique tissée à la main.'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001',
   'Makrout au miel', 1200, 'food', 'trad_cakes', null, true, 'Fait sur commande.'),
  ('bbbbbbbb-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001',
   'Burnous déjà vendu', 15000, 'fashion', 'men', 0, true, 'Plus disponible.');

-- 150 orders recorded by the shop, for the admin paging test
insert into public.orders (owner_id, shop_id, customer_name, phone, wilaya, items, source, created_at)
select '22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001', 'Client ' || g,
       '0550' || lpad(g::text, 6, '0'), '16 - Alger', '[]'::jsonb, 'manual', now() - make_interval(hours => g)
from generate_series(1, 150) g;

insert into public.invites (code, by_team, max_uses, note) values ('TEST2345', true, 100, 'e2e');
insert into public.app_errors (fingerprint, source, message, path, count)
values ('e2e0000000000001', 'client', 'TypeError: e2e sample error', '/explore', 7);

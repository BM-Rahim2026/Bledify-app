-- Bledify ships packed products across Algeria; it is not a same-day food service.
-- Also removed: fresh bread & galettes, fresh fruit & vegetables, eggs (eaten the same day / do not travel).
-- Their listings are deleted; cakes, sweets, couscous & pasta, chocolate, trays, dairy and pantry products stay.
delete from public.products where subcategory in ('breads', 'produce', 'eggs');

create or replace function public.subcategories_of(p_category text)
returns text[] language sql immutable as $$
  select case p_category
    when 'food' then array['trad_cakes','modern_cakes','couscous_pasta','jams_sweets','chocolate','trays_boxes']
    when 'fashion' then array['women_traditional','modern_modest','hijabs','men','kids_babies','knitting','shoes']
    when 'crafts' then array['pottery','copper','embroidery','weaving','basketry','leather','wood','calligraphy','instruments']
    when 'home' then array['rugs','linens','cushions','tableware','utensils','lighting','wall_decor','candles_incense','baskets_storage','furniture']
    when 'terroir' then array['olive_oil','honey','dates','dairy','grains','spices_herbs','dried_fruits_nuts','processed','plants_seeds']
    when 'occasions' then array['trousseau','henna','decorated_trays','favors','invitations','birth_circumcision','custom_gifts']
    when 'beauty' then array['soaps','oils','face','hair','hammam_body','perfumes','khol_swak','baby_mom','men_beard','gift_sets']
    when 'jewelry' then array['silver_traditional','fantasy','beads_stones','personalized','bags','hair_accessories','belts','small_accessories','jewelry_boxes']
    else array[]::text[] end
$$;

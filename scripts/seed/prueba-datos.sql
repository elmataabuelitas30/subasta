-- Datos de PRUEBA para verificar la plataforma con Supabase real. Todo lleva el prefijo «[PRUEBA]» y se borra con prueba-limpiar.sql.
-- No son datos reales: no tienen fotos ni documentos. Ejecutar en el SQL Editor (rol postgres).
do $$
declare
  vend uuid := 'aaaaaaaa-0000-4000-8000-0000000000b1';   -- vendedor de prueba (sin contraseña: no puede iniciar sesión)
  comp uuid := 'aaaaaaaa-0000-4000-8000-0000000000c1';   -- comprador de prueba (sin contraseña)
  adm  uuid;
  a1 uuid; a2 uuid; a3 uuid; a4 uuid; a5 uuid; a6 uuid; a7 uuid; a8 uuid;
begin
  select id into adm from auth.users where email = 'julianz@starters.org.co';
  if adm is null then raise exception 'No existe el usuario administrador'; end if;

  insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', vend, 'authenticated', 'authenticated', 'vendedor.prueba@example.invalid', '{"full_name":"[PRUEBA] Vendedor","city":"Medellín"}', '{"provider":"email","providers":["email"]}', now(), now()),
         ('00000000-0000-0000-0000-000000000000', comp, 'authenticated', 'authenticated', 'comprador.prueba@example.invalid', '{"full_name":"[PRUEBA] Comprador","city":"Cali"}', '{"provider":"email","providers":["email"]}', now(), now())
  on conflict (id) do nothing;

  update public.profiles set verification_status = 'approved' where id = vend;
  insert into public.user_roles (user_id, role) values (vend, 'seller'), (vend, 'buyer'), (comp, 'buyer') on conflict do nothing;
  insert into public.seller_applications (user_id, status, legal_name, doc_type, doc_number, contact_phone, contact_email, assets_info)
    select vend, 'approved', '[PRUEBA] Vendedor', 'CC', '0000000000', '3000000000', 'vendedor.prueba@example.invalid', 'Registro de prueba para verificar la plataforma'
    where not exists (select 1 from public.seller_applications where user_id = vend);

  -- Activos aprobados
  insert into public.assets (owner_id, category, title, description, brand, model, year, condition, location_city, specs, status)
  values
   (vend, 'maquinaria-pesada', '[PRUEBA] Excavadora hidráulica 320', 'Registro de prueba: excavadora hidráulica sobre orugas para verificar la plataforma.', 'Caterpillar', '320', 2018, 'usado_bueno', 'Medellín', '{"hours":6400,"weight":21000,"power":148,"fuel":"Diésel"}', 'approved'),
   (vend, 'maquinaria-pesada', '[PRUEBA] Retroexcavadora 416', 'Registro de prueba: retroexcavadora para verificar la plataforma.', 'Caterpillar', '416F', 2016, 'usado_regular', 'Bogotá D.C.', '{"hours":9100,"weight":7800,"power":93,"fuel":"Diésel"}', 'approved'),
   (adm,  'maquinaria-pesada', '[PRUEBA] Cargador frontal 950', 'Registro de prueba: cargador frontal para verificar la plataforma.', 'Komatsu', 'WA320', 2019, 'usado_excelente', 'Cali', '{"hours":3200,"weight":13500,"power":170,"fuel":"Diésel"}', 'approved'),
   (vend, 'vehiculos-carga', '[PRUEBA] Volqueta 6x4', 'Registro de prueba: volqueta de carga para verificar la plataforma.', 'Kenworth', 'T800', 2015, 'usado_bueno', 'Barranquilla', '{"plate":"PRB000","km":385000,"capacity":14,"fuel":"Diésel"}', 'approved'),
   (vend, 'generacion-energia', '[PRUEBA] Planta eléctrica 250 kVA', 'Registro de prueba: planta eléctrica para verificar la plataforma.', 'Cummins', 'C250', 2017, 'usado_bueno', 'Medellín', '{"kva":250,"hours":2100,"voltage":"220/440 V","fuel":"Diésel"}', 'approved'),
   (vend, 'equipos-industriales', '[PRUEBA] Compresor de tornillo 75 kW', 'Registro de prueba: compresor industrial para verificar la plataforma.', 'Atlas Copco', 'GA75', 2014, 'usado_regular', 'Bogotá D.C.', '{"power":75,"hours":18000,"voltage":"440 V","capacity":"12 m3/min"}', 'approved');

  -- Subastas (precios y fechas de prueba)
  insert into public.auctions (seller_id, asset_id, title, description, category, start_price, reserve_price, min_increment, starts_at, ends_at, status, current_price)
  select a.owner_id, a.id, a.title, a.description, a.category, v.sp, v.rp, v.inc, now() - interval '1 hour', now() + v.dur, 'active', v.sp
  from public.assets a join (values ('[PRUEBA] Excavadora hidráulica 320', 95000000, 120000000, 1000000, interval '2 days'),
                                    ('[PRUEBA] Retroexcavadora 416', 60000000, null::numeric, 500000, interval '5 days'),
                                    ('[PRUEBA] Cargador frontal 950', 140000000, 170000000, 2000000, interval '40 hours'),
                                    ('[PRUEBA] Volqueta 6x4', 180000000, 210000000, 2000000, interval '2 hours')) v(t, sp, rp, inc, dur) on v.t = a.title;
  -- Programada (inicia en 3 días)
  insert into public.auctions (seller_id, asset_id, title, description, category, start_price, reserve_price, min_increment, starts_at, ends_at, status, current_price)
  select a.owner_id, a.id, a.title, a.description, a.category, 45000000, null, 500000, now() + interval '3 days', now() + interval '10 days', 'scheduled', 45000000
  from public.assets a where a.title = '[PRUEBA] Planta eléctrica 250 kVA';
  -- Cerrada con pujas (alimenta la referencia de mercado)
  insert into public.auctions (seller_id, asset_id, title, description, category, start_price, min_increment, starts_at, ends_at, status, current_price, bid_count, leader_id, winner_id)
  select a.owner_id, a.id, a.title || ' (cerrada)', a.description, a.category, 20000000, 500000, now() - interval '9 days', now() - interval '2 days', 'ended', 26500000, 3, comp, comp
  from public.assets a where a.title = '[PRUEBA] Compresor de tornillo 75 kW';
  insert into public.bids (auction_id, bidder_id, amount, created_at)
  select x.id, comp, v.amt, now() - v.ago from public.auctions x, (values (20500000, interval '5 days'), (24000000, interval '4 days'), (26500000, interval '3 days')) v(amt, ago)
  where x.title = '[PRUEBA] Compresor de tornillo 75 kW (cerrada)';
  -- Los disparadores fijan estado y precio al insertar: se corrige la subasta cerrada de prueba.
  update public.auctions set status = 'ended', current_price = 26500000, bid_count = 3, leader_id = comp, winner_id = comp where title = '[PRUEBA] Compresor de tornillo 75 kW (cerrada)';
end $$;
select title, status, current_price from public.auctions where title like '[PRUEBA]%' order by created_at;

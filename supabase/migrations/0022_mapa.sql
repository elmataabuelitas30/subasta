-- Ingeserve S.A.S · Ubicación geográfica de los activos y mapa.
-- Privacidad por diseño: las coordenadas EXACTAS viven solo en public.assets (visibles para el dueño, el administrador y el
-- inspector asignado). El público nunca las lee directamente: solo recibe el punto que el vendedor autorizó mostrar
-- (exacto, aproximado con un desplazamiento secreto de 1–3 km, o el centro de la ciudad) mediante funciones.

-- ───────────── Lugares de referencia (ciudades de Colombia con coordenadas del casco urbano) ─────────────
create table public.co_places (
  id          serial primary key,
  department  text not null,
  city        text not null,
  lat         double precision not null check (lat between -4.3 and 13.5),
  lng         double precision not null check (lng between -82.0 and -66.8),
  is_capital  boolean not null default false,
  unique (department, city)
);
alter table public.co_places enable row level security;
create policy co_places_read on public.co_places for select using (true);
revoke all on public.co_places from anon, authenticated;
grant select on public.co_places to anon, authenticated;

insert into public.co_places (department, city, lat, lng, is_capital) values
  ('Bogotá D.C.', 'Bogotá D.C.', 4.7110, -74.0721, true),
  ('Antioquia', 'Medellín', 6.2442, -75.5812, true),
  ('Antioquia', 'Bello', 6.3373, -75.5579, false),
  ('Antioquia', 'Itagüí', 6.1846, -75.5991, false),
  ('Antioquia', 'Envigado', 6.1759, -75.5917, false),
  ('Antioquia', 'Sabaneta', 6.1515, -75.6167, false),
  ('Antioquia', 'Rionegro', 6.1552, -75.3737, false),
  ('Antioquia', 'Apartadó', 7.8826, -76.6258, false),
  ('Antioquia', 'Caucasia', 7.9853, -75.1989, false),
  ('Atlántico', 'Barranquilla', 10.9685, -74.7813, true),
  ('Atlántico', 'Soledad', 10.9184, -74.7646, false),
  ('Bolívar', 'Cartagena', 10.3910, -75.4794, true),
  ('Boyacá', 'Tunja', 5.5353, -73.3678, true),
  ('Boyacá', 'Duitama', 5.8268, -73.0334, false),
  ('Boyacá', 'Sogamoso', 5.7145, -72.9339, false),
  ('Caldas', 'Manizales', 5.0703, -75.5138, true),
  ('Caquetá', 'Florencia', 1.6144, -75.6062, true),
  ('Casanare', 'Yopal', 5.3378, -72.3959, true),
  ('Cauca', 'Popayán', 2.4448, -76.6147, true),
  ('Cesar', 'Valledupar', 10.4631, -73.2532, true),
  ('Cesar', 'Aguachica', 8.3097, -73.6143, false),
  ('Chocó', 'Quibdó', 5.6947, -76.6611, true),
  ('Córdoba', 'Montería', 8.7480, -75.8814, true),
  ('Córdoba', 'Montelíbano', 7.9783, -75.4172, false),
  ('Cundinamarca', 'Soacha', 4.5794, -74.2168, false),
  ('Cundinamarca', 'Chía', 4.8610, -74.0326, false),
  ('Cundinamarca', 'Zipaquirá', 5.0222, -74.0047, false),
  ('Cundinamarca', 'Facatativá', 4.8136, -74.3544, false),
  ('Cundinamarca', 'Funza', 4.7164, -74.2119, false),
  ('Cundinamarca', 'Mosquera', 4.7059, -74.2302, false),
  ('Cundinamarca', 'Cota', 4.8099, -74.1000, false),
  ('Cundinamarca', 'Girardot', 4.3030, -74.8030, false),
  ('Huila', 'Neiva', 2.9273, -75.2819, true),
  ('La Guajira', 'Riohacha', 11.5444, -72.9072, true),
  ('La Guajira', 'Maicao', 11.3787, -72.2414, false),
  ('Magdalena', 'Santa Marta', 11.2408, -74.1990, true),
  ('Magdalena', 'Ciénaga', 11.0070, -74.2470, false),
  ('Meta', 'Villavicencio', 4.1420, -73.6266, true),
  ('Meta', 'Acacías', 3.9876, -73.7581, false),
  ('Meta', 'Puerto Gaitán', 4.3139, -72.0820, false),
  ('Nariño', 'Pasto', 1.2136, -77.2811, true),
  ('Nariño', 'Ipiales', 0.8303, -77.6444, false),
  ('Nariño', 'Tumaco', 1.7986, -78.8156, false),
  ('Norte de Santander', 'Cúcuta', 7.8939, -72.5078, true),
  ('Norte de Santander', 'Ocaña', 8.2370, -73.3566, false),
  ('Putumayo', 'Mocoa', 1.1528, -76.6522, true),
  ('Quindío', 'Armenia', 4.5339, -75.6811, true),
  ('Risaralda', 'Pereira', 4.8133, -75.6961, true),
  ('Risaralda', 'Dosquebradas', 4.8391, -75.6717, false),
  ('San Andrés y Providencia', 'San Andrés', 12.5847, -81.7006, true),
  ('Santander', 'Bucaramanga', 7.1254, -73.1198, true),
  ('Santander', 'Floridablanca', 7.0622, -73.0864, false),
  ('Santander', 'Barrancabermeja', 7.0653, -73.8547, false),
  ('Sucre', 'Sincelejo', 9.3047, -75.3978, true),
  ('Tolima', 'Ibagué', 4.4389, -75.2322, true),
  ('Valle del Cauca', 'Cali', 3.4516, -76.5320, true),
  ('Valle del Cauca', 'Palmira', 3.5394, -76.3036, false),
  ('Valle del Cauca', 'Yumbo', 3.5853, -76.4944, false),
  ('Valle del Cauca', 'Buenaventura', 3.8801, -77.0312, false),
  ('Valle del Cauca', 'Tuluá', 4.0847, -76.1954, false),
  ('Valle del Cauca', 'Cartago', 4.7464, -75.9117, false),
  ('Arauca', 'Arauca', 7.0847, -70.7591, true),
  ('Amazonas', 'Leticia', -4.2153, -69.9406, true),
  ('Guainía', 'Inírida', 3.8653, -67.9239, true),
  ('Guaviare', 'San José del Guaviare', 2.5729, -72.6459, true),
  ('Vaupés', 'Mitú', 1.2536, -70.2339, true),
  ('Vichada', 'Puerto Carreño', 6.1890, -67.4859, true);

-- Normaliza texto para comparar ciudades: sin tildes, minúsculas, sin «D.C.» final.
create or replace function public.norm_txt(t text) returns text language sql immutable as $$
  select btrim(regexp_replace(lower(translate(coalesce(t, ''), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '\s*d\.?\s?c\.?$', ''));
$$;

-- ───────────── Columnas de ubicación del activo ─────────────
alter table public.assets
  add column place_id int references public.co_places(id),
  add column department text,
  add column lat double precision,
  add column lng double precision,
  add column location_privacy text not null default 'city' check (location_privacy in ('exact', 'approximate', 'city')),
  add column geo_salt uuid not null default gen_random_uuid();
alter table public.assets add constraint assets_coords_chk check (
  (lat is null) = (lng is null) and (lat is null or (lat between -4.3 and 13.5 and lng between -82.0 and -66.8)));
create index assets_place_idx on public.assets (place_id);

-- Activos que ya existían: si su ciudad coincide con un lugar de referencia, se enlaza (sin inventar coordenadas exactas).
update public.assets a set place_id = p.id, department = p.department
from public.co_places p where a.place_id is null and public.norm_txt(a.location_city) = public.norm_txt(p.city);

-- ───────────── Punto que el público puede ver de un activo (respeta la privacidad elegida) ─────────────
create or replace function public.asset_geo(p_asset uuid)
returns table (accuracy text, lat double precision, lng double precision, city text, department text, address text)
language plpgsql stable security definer set search_path = public as $$
declare
  a public.assets; p public.co_places;
  ang double precision; rkm double precision;
begin
  select * into a from public.assets where id = p_asset and status = 'approved';
  if not found then return; end if;
  select * into p from public.co_places where id = a.place_id;
  city := coalesce(p.city, a.location_city);
  department := coalesce(p.department, a.department);
  if a.lat is not null and a.location_privacy = 'exact' then
    accuracy := 'exact'; lat := a.lat; lng := a.lng; address := a.location_detail;
  elsif a.lat is not null and a.location_privacy = 'approximate' then
    -- Desplazamiento de 1 a 3 km con rumbo derivado de un secreto del activo: no se puede deshacer desde fuera.
    ang := radians((abs(hashtext(a.geo_salt::text || 'a')::bigint) % 3600) / 10.0);
    rkm := 1.0 + (abs(hashtext(a.geo_salt::text || 'r')::bigint) % 1000) / 500.0;
    accuracy := 'approximate';
    lat := a.lat + (rkm * cos(ang)) / 111.32;
    lng := a.lng + (rkm * sin(ang)) / (111.32 * cos(radians(a.lat)));
    address := null;
  elsif p.id is not null then
    accuracy := 'city'; lat := p.lat; lng := p.lng; address := null;
  else
    return;
  end if;
  return next;
end $$;

create or replace function public.auction_geo(p_auction uuid)
returns table (accuracy text, lat double precision, lng double precision, city text, department text, address text)
language sql stable security definer set search_path = public as $$
  select g.* from public.auctions a cross join lateral public.asset_geo(a.asset_id) g
  where a.id = p_auction and a.asset_id is not null and a.status <> 'removed';
$$;

-- ───────────── Búsqueda para el mapa: cercanía, ciudad, departamento, categoría ─────────────
create or replace function public.map_auctions(
  p_lat double precision default null, p_lng double precision default null, p_radius_km double precision default null,
  p_department text default null, p_city text default null, p_category text default null, p_q text default null, p_limit int default 200)
returns table (id uuid, title text, image text, price numeric, bids int, starts_at timestamptz, ends_at timestamptz, status text,
               category text, city text, department text, accuracy text, lat double precision, lng double precision, distance_km double precision)
language sql stable security definer set search_path = public as $$
  select * from (
    select a.id, a.title, a.images[1], a.current_price, a.bid_count::int, a.starts_at, a.ends_at, a.status, a.category,
           g.city, g.department, g.accuracy, g.lat, g.lng,
           case when p_lat is not null and p_lng is not null then
             2 * 6371 * asin(least(1, sqrt(
               power(sin(radians(g.lat - p_lat) / 2), 2) +
               cos(radians(p_lat)) * cos(radians(g.lat)) * power(sin(radians(g.lng - p_lng) / 2), 2)))) end as dist
    from public.auctions a cross join lateral public.asset_geo(a.asset_id) g
    where a.status in ('active', 'scheduled') and a.ends_at > now() and a.asset_id is not null
      and (p_category is null or p_category = '' or a.category = p_category)
      and (p_department is null or p_department = '' or public.norm_txt(g.department) = public.norm_txt(p_department))
      and (p_city is null or p_city = '' or public.norm_txt(g.city) = public.norm_txt(p_city))
      and (p_q is null or btrim(p_q) = '' or a.title ilike '%' || replace(replace(btrim(p_q), '%', ''), '_', '') || '%')
  ) x
  where p_radius_km is null or p_lat is null or x.dist <= p_radius_km
  order by x.dist nulls last, x.ends_at
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;

-- ───────────── El vendedor registra o actualiza la ubicación (también con el activo aprobado) ─────────────
create or replace function public.set_asset_location(
  p_asset uuid, p_place_id int, p_lat double precision, p_lng double precision, p_privacy text, p_detail text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a public.assets; pl public.co_places;
begin
  if uid is null then raise exception 'Inicia sesión'; end if;
  select * into a from public.assets where id = p_asset and owner_id = uid;
  if not found then raise exception 'Activo no encontrado'; end if;
  if p_privacy not in ('exact', 'approximate', 'city') then raise exception 'Elige cómo mostrar la ubicación'; end if;
  select * into pl from public.co_places where id = p_place_id;
  if not found then raise exception 'Elige la ciudad del activo'; end if;
  if (p_lat is null) <> (p_lng is null) then raise exception 'Indica latitud y longitud, o ninguna'; end if;
  if p_lat is not null and not (p_lat between -4.3 and 13.5 and p_lng between -82.0 and -66.8) then
    raise exception 'Las coordenadas deben estar en Colombia'; end if;
  if p_privacy in ('exact', 'approximate') and p_lat is null then
    raise exception 'Para mostrar la ubicación exacta o aproximada marca el punto en el mapa'; end if;
  if char_length(coalesce(p_detail, '')) > 200 then raise exception 'La dirección es demasiado larga'; end if;

  update public.assets set place_id = pl.id, department = pl.department, location_city = pl.city,
    lat = p_lat, lng = p_lng, location_privacy = p_privacy, location_detail = nullif(btrim(p_detail), '')
  where id = a.id;
  update public.auctions set location_city = pl.city where asset_id = a.id and status in ('scheduled', 'active');
  -- Nunca se guarda la coordenada exacta en la auditoría pública: solo qué cambió y con qué nivel de privacidad.
  perform public.audit('asset.location_updated', 'asset', a.id::text,
    jsonb_build_object('city', pl.city, 'department', pl.department, 'privacy', p_privacy, 'has_point', p_lat is not null));
end $$;

revoke execute on function public.asset_geo(uuid), public.auction_geo(uuid),
  public.map_auctions(double precision, double precision, double precision, text, text, text, text, int),
  public.set_asset_location(uuid, int, double precision, double precision, text, text) from public, anon, authenticated;
grant execute on function public.asset_geo(uuid), public.auction_geo(uuid),
  public.map_auctions(double precision, double precision, double precision, text, text, text, text, int) to anon, authenticated;
grant execute on function public.set_asset_location(uuid, int, double precision, double precision, text, text) to authenticated;

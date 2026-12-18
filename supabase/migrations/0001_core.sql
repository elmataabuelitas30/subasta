-- Ingeserve S.A.S · esquema principal (portable: corre en Supabase o en cualquier Postgres con schema "auth").
-- Toda la lógica crítica (pujas, cierre, permisos) vive aquí, no en el frontend.

-- ───────────────────────── Tablas ─────────────────────────
create type auction_status as enum ('scheduled', 'active', 'ended', 'cancelled', 'removed');

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 2 and 80),
  phone       text check (phone is null or char_length(phone) <= 30),
  city        text check (city is null or char_length(city) <= 80),
  avatar_url  text,
  role        text not null default 'user' check (role in ('user', 'admin')),
  suspended   boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.categories (
  slug  text primary key,
  name  text not null,
  sort  int not null default 0
);

create table public.auctions (
  id             uuid primary key default gen_random_uuid(),
  seller_id      uuid not null references public.profiles(id) on delete cascade,
  title          text not null check (char_length(title) between 4 and 120),
  description    text not null check (char_length(description) between 10 and 5000),
  category       text not null references public.categories(slug),
  images         text[] not null default '{}' check (cardinality(images) <= 8),
  start_price    numeric(12,2) not null check (start_price > 0),
  reserve_price  numeric(12,2) check (reserve_price is null or reserve_price >= start_price),
  min_increment  numeric(12,2) not null default 1 check (min_increment > 0),
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  status         auction_status not null default 'scheduled',
  current_price  numeric(12,2) not null,
  bid_count      int not null default 0,
  leader_id      uuid references public.profiles(id),
  winner_id      uuid references public.profiles(id),
  views          int not null default 0,
  reported_count int not null default 0,
  created_at     timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index auctions_status_ends_idx on public.auctions (status, ends_at);
create index auctions_category_idx on public.auctions (category);
create index auctions_seller_idx on public.auctions (seller_id);

create table public.bids (
  id          uuid primary key default gen_random_uuid(),
  auction_id  uuid not null references public.auctions(id) on delete cascade,
  bidder_id   uuid not null references public.profiles(id) on delete cascade,
  amount      numeric(12,2) not null check (amount > 0),
  created_at  timestamptz not null default now()
);
create index bids_auction_idx on public.bids (auction_id, amount desc);
create index bids_bidder_idx on public.bids (bidder_id, created_at desc);

create table public.follows (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  auction_id  uuid not null references public.auctions(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, auction_id)
);

create table public.user_interests (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  category   text not null references public.categories(slug),
  weight     int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, category)
);

-- emailed_at = null significa "pendiente de enviar por correo" (bandeja de salida).
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text not null default '',
  auction_id  uuid references public.auctions(id) on delete cascade,
  read        boolean not null default false,
  emailed_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create unique index notifications_once_idx on public.notifications (user_id, auction_id, type)
  where type in ('ending_soon', 'won', 'lost', 'sold', 'unsold', 'removed');

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  auction_id   uuid not null references public.auctions(id) on delete cascade,
  reporter_id  uuid not null references public.profiles(id) on delete cascade,
  reason       text not null check (char_length(reason) between 5 and 500),
  status       text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at   timestamptz not null default now(),
  unique (auction_id, reporter_id)
);

-- ───────────────────────── Utilidades ─────────────────────────
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and not suspended);
$$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not suspended);
$$;

create or replace function public.notify(p_user uuid, p_type text, p_title text, p_body text, p_auction uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, type, title, body, auction_id)
  values (p_user, p_type, p_title, p_body, p_auction)
  on conflict do nothing;
end $$;

create or replace function public.bump_interest(p_user uuid, p_category text, p_weight int)
returns void language sql security definer set search_path = public as $$
  insert into public.user_interests (user_id, category, weight)
  values (p_user, p_category, p_weight)
  on conflict (user_id, category)
  do update set weight = public.user_interests.weight + excluded.weight, updated_at = now();
$$;

-- Nota: los triggers de "guard" NO son security definer a propósito: así current_user
-- es el rol real de la sesión (authenticated/anon) y las funciones internas los saltan.

-- ───────────────────────── Perfiles ─────────────────────────
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  nm := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1));
  if char_length(nm) < 2 then nm := 'Usuario'; end if;
  insert into public.profiles (id, full_name, phone, city)
  values (new.id, left(nm, 80), nullif(left(new.raw_user_meta_data->>'phone', 30), ''), nullif(left(new.raw_user_meta_data->>'city', 80), ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.guard_profile_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if new.role <> old.role or new.suspended <> old.suspended or new.id <> old.id then
      raise exception 'No tienes permiso para cambiar ese campo';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ───────────────────────── Subastas: reglas ─────────────────────────
create or replace function public.auctions_before_insert() returns trigger
language plpgsql set search_path = public as $$
declare recent int;
begin
  if current_user in ('authenticated', 'anon') then
    if new.ends_at <= now() + interval '5 minutes' then
      raise exception 'La subasta debe durar al menos 5 minutos desde ahora';
    end if;
    if new.ends_at > greatest(new.starts_at, now()) + interval '30 days' then
      raise exception 'La duración máxima de una subasta es de 30 días';
    end if;
    select count(*) into recent from public.auctions
      where seller_id = new.seller_id and created_at > now() - interval '1 hour';
    if recent >= 10 then
      raise exception 'Has publicado demasiadas subastas en la última hora';
    end if;
  end if;
  new.current_price := new.start_price;
  new.bid_count := 0;
  new.leader_id := null;
  new.winner_id := null;
  new.views := 0;
  new.reported_count := 0;
  new.status := case when new.starts_at <= now() then 'active' else 'scheduled' end;
  return new;
end $$;
create trigger auctions_bi before insert on public.auctions
  for each row execute function public.auctions_before_insert();

create or replace function public.guard_auction_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if new.id <> old.id or new.seller_id <> old.seller_id or new.category <> old.category
       or new.start_price <> old.start_price or new.reserve_price is distinct from old.reserve_price
       or new.min_increment <> old.min_increment or new.starts_at <> old.starts_at or new.ends_at <> old.ends_at
       or new.current_price <> old.current_price or new.bid_count <> old.bid_count
       or new.leader_id is distinct from old.leader_id or new.winner_id is distinct from old.winner_id
       or new.views <> old.views or new.reported_count <> old.reported_count then
      raise exception 'No puedes modificar ese campo de la subasta';
    end if;
    if old.bid_count > 0 and (new.title <> old.title or new.description <> old.description or new.images <> old.images) then
      raise exception 'No puedes editar una subasta que ya tiene pujas';
    end if;
    if new.status <> old.status and not (new.status = 'cancelled' and old.bid_count = 0 and old.status in ('scheduled', 'active')) then
      raise exception 'No puedes cambiar el estado de la subasta';
    end if;
  end if;
  return new;
end $$;
create trigger auctions_guard before update on public.auctions
  for each row execute function public.guard_auction_update();

create or replace function public.auction_removed_notice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'removed' and old.status <> 'removed' then
    perform public.notify(new.seller_id, 'removed', 'Tu publicación fue retirada',
      'Un moderador retiró "' || new.title || '" por incumplir las normas.', new.id);
  end if;
  return new;
end $$;
create trigger auctions_removed_notice after update on public.auctions
  for each row execute function public.auction_removed_notice();

-- ───────────────────────── Pujar ─────────────────────────
create or replace function public.place_bid(p_auction uuid, p_amount numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prof public.profiles;
  a public.auctions;
  min_ok numeric;
  prev uuid;
  recent int;
begin
  if uid is null then raise exception 'Inicia sesión para pujar'; end if;
  select * into prof from public.profiles where id = uid;
  if not found or prof.suspended then raise exception 'Tu cuenta está suspendida'; end if;

  select * into a from public.auctions where id = p_auction for update;
  if not found or a.status = 'removed' then raise exception 'La subasta no existe'; end if;
  if a.status not in ('scheduled', 'active') then raise exception 'Esta subasta ya no está disponible'; end if;
  if a.seller_id = uid then raise exception 'No puedes pujar en tu propia subasta'; end if;
  if now() < a.starts_at then raise exception 'La subasta aún no ha comenzado'; end if;
  if now() >= a.ends_at then raise exception 'La subasta ya terminó'; end if;
  if a.leader_id = uid then raise exception 'Ya eres el mejor postor de esta subasta'; end if;

  select count(*) into recent from public.bids where bidder_id = uid and created_at > now() - interval '1 minute';
  if recent >= 10 then raise exception 'Demasiadas pujas seguidas. Espera un momento'; end if;

  min_ok := case when a.bid_count = 0 then a.start_price else a.current_price + a.min_increment end;
  if p_amount is null or p_amount < min_ok then
    raise exception 'La puja mínima es %', min_ok;
  end if;
  if p_amount > greatest(a.current_price, a.start_price) * 10 then
    raise exception 'El monto es demasiado alto. Verifica tu puja';
  end if;

  prev := a.leader_id;
  insert into public.bids (auction_id, bidder_id, amount) values (a.id, uid, round(p_amount, 2));

  update public.auctions set
    current_price = round(p_amount, 2),
    bid_count = bid_count + 1,
    leader_id = uid,
    status = 'active',
    ends_at = case when ends_at - now() < interval '2 minutes' then now() + interval '2 minutes' else ends_at end
  where id = a.id returning * into a;

  perform public.bump_interest(uid, a.category, 5);
  if prev is not null and prev <> uid then
    perform public.notify(prev, 'outbid', 'Superaron tu puja',
      'Alguien ofertó ' || a.current_price || ' en "' || a.title || '".', a.id);
  end if;
  perform public.notify(a.seller_id, 'new_bid', 'Nueva oferta en tu producto',
    'Ofertaron ' || a.current_price || ' por "' || a.title || '".', a.id);

  return jsonb_build_object('current_price', a.current_price, 'bid_count', a.bid_count, 'ends_at', a.ends_at);
end $$;

-- ───────────────────────── Cierre automático ─────────────────────────
create or replace function public.tick_auctions() returns int
language plpgsql security definer set search_path = public as $$
declare
  a public.auctions;
  won boolean;
  closed int := 0;
  r record;
begin
  update public.auctions set status = 'active'
    where status = 'scheduled' and starts_at <= now() and ends_at > now();

  for a in select * from public.auctions
           where status in ('scheduled', 'active') and ends_at <= now()
           for update skip locked
  loop
    won := a.bid_count > 0 and (a.reserve_price is null or a.current_price >= a.reserve_price);
    update public.auctions set status = 'ended', winner_id = case when won then a.leader_id end where id = a.id;
    closed := closed + 1;

    if won then
      perform public.notify(a.leader_id, 'won', '¡Ganaste la subasta!',
        'Ganaste "' || a.title || '" por ' || a.current_price || '.', a.id);
      perform public.notify(a.seller_id, 'sold', 'Tu producto se vendió',
        '"' || a.title || '" se vendió por ' || a.current_price || '.', a.id);
    else
      perform public.notify(a.seller_id, 'unsold', 'Tu subasta terminó sin venta',
        case when a.bid_count = 0 then '"' || a.title || '" no recibió ofertas.'
             else '"' || a.title || '" no alcanzó el precio de reserva.' end, a.id);
    end if;
    for r in select distinct bidder_id from public.bids
             where auction_id = a.id and bidder_id is distinct from (case when won then a.leader_id end) loop
      perform public.notify(r.bidder_id, 'lost', 'La subasta terminó',
        'No ganaste "' || a.title || '".', a.id);
    end loop;
  end loop;

  -- Aviso de "por terminar" (1 hora) a quienes pujaron o siguen la subasta.
  for r in
    select x.uid, a2.id as aid, a2.title from public.auctions a2
    cross join lateral (
      select bidder_id as uid from public.bids where auction_id = a2.id
      union select user_id from public.follows where auction_id = a2.id
    ) x
    where a2.status = 'active' and a2.ends_at > now() and a2.ends_at <= now() + interval '1 hour'
  loop
    perform public.notify(r.uid, 'ending_soon', 'Una subasta está por terminar',
      '"' || r.title || '" cierra en menos de una hora.', r.aid);
  end loop;

  return closed;
end $$;

-- ───────────────────────── Visitas, seguimiento, reportes ─────────────────────────
create or replace function public.record_view(p_auction uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cat text;
begin
  update public.auctions set views = views + 1 where id = p_auction and status <> 'removed' returning category into cat;
  if cat is not null and auth.uid() is not null then
    perform public.bump_interest(auth.uid(), cat, 1);
  end if;
end $$;

create or replace function public.follow_bump() returns trigger
language plpgsql security definer set search_path = public as $$
declare cat text;
begin
  select category into cat from public.auctions where id = new.auction_id;
  if cat is not null then perform public.bump_interest(new.user_id, cat, 3); end if;
  return new;
end $$;
create trigger follows_bump after insert on public.follows
  for each row execute function public.follow_bump();

create or replace function public.report_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.auctions set reported_count = reported_count + 1 where id = new.auction_id;
  return new;
end $$;
create trigger reports_count after insert on public.reports
  for each row execute function public.report_count();

-- ───────────────────────── Recomendaciones ─────────────────────────
create or replace function public.recommended_auctions(p_limit int default 8)
returns setof public.auctions language sql stable set search_path = public as $$
  select a.* from public.auctions a
  left join public.user_interests ui on ui.user_id = auth.uid() and ui.category = a.category
  where a.status = 'active' and a.ends_at > now() and a.seller_id is distinct from auth.uid()
  order by (coalesce(ui.weight, 0) * 10 + a.bid_count * 2 + a.views * 0.1
            + case when a.ends_at < now() + interval '6 hours' then 5 else 0 end
            + case when a.created_at > now() - interval '2 days' then 3 else 0 end) desc,
           a.ends_at asc
  limit greatest(1, least(p_limit, 50));
$$;

-- ───────────────────────── Vistas públicas ─────────────────────────
create view public.bid_history with (security_invoker = false) as
  select b.id, b.auction_id, b.amount, b.created_at,
         'Postor ' || upper(substr(md5(b.bidder_id::text || b.auction_id::text), 1, 4)) as bidder_alias,
         (b.bidder_id = auth.uid()) as is_mine
  from public.bids b join public.auctions a on a.id = b.auction_id
  where a.status <> 'removed';

create view public.public_profiles with (security_invoker = false) as
  select id, full_name, avatar_url from public.profiles;

-- ───────────────────────── Estadísticas de admin ─────────────────────────
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'suspended', (select count(*) from public.profiles where suspended),
    'active_auctions', (select count(*) from public.auctions where status = 'active'),
    'ended_auctions', (select count(*) from public.auctions where status = 'ended'),
    'removed_auctions', (select count(*) from public.auctions where status = 'removed'),
    'bids', (select count(*) from public.bids),
    'volume', (select coalesce(sum(current_price), 0) from public.auctions where status = 'ended' and winner_id is not null),
    'open_reports', (select count(*) from public.reports where status = 'open')
  );
end $$;

-- ───────────────────────── RLS ─────────────────────────
alter table public.profiles       enable row level security;
alter table public.categories     enable row level security;
alter table public.auctions       enable row level security;
alter table public.bids           enable row level security;
alter table public.follows        enable row level security;
alter table public.user_interests enable row level security;
alter table public.notifications  enable row level security;
alter table public.reports        enable row level security;

create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

create policy categories_select on public.categories for select using (true);

create policy auctions_select on public.auctions for select
  using (status <> 'removed' or seller_id = auth.uid() or public.is_admin());
create policy auctions_insert on public.auctions for insert
  with check (seller_id = auth.uid() and public.is_active_user());
create policy auctions_update on public.auctions for update
  using (seller_id = auth.uid() or public.is_admin())
  with check (seller_id = auth.uid() or public.is_admin());
create policy auctions_delete on public.auctions for delete using (public.is_admin());

-- Las pujas solo se crean con place_bid(); aquí únicamente se lee.
create policy bids_select on public.bids for select using (bidder_id = auth.uid() or public.is_admin());

create policy follows_all on public.follows for all
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_active_user());

create policy interests_select on public.user_interests for select using (user_id = auth.uid());

create policy notifications_select on public.notifications for select using (user_id = auth.uid());
create policy notifications_update on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy reports_insert on public.reports for insert
  with check (reporter_id = auth.uid() and public.is_active_user());
create policy reports_select on public.reports for select using (reporter_id = auth.uid() or public.is_admin());
create policy reports_update on public.reports for update using (public.is_admin()) with check (public.is_admin());

-- ───────────────────────── Permisos ─────────────────────────
grant usage on schema public to anon, authenticated, service_role;
grant select on public.categories, public.auctions, public.bid_history, public.public_profiles to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant insert, update, delete on public.auctions to authenticated;
grant select on public.bids to authenticated;
grant select, insert, delete on public.follows to authenticated;
grant select on public.user_interests to anon, authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert, update on public.reports to authenticated;
grant all on all tables in schema public to service_role;

revoke execute on all functions in schema public from public;
grant execute on function public.is_admin(), public.is_active_user() to anon, authenticated;
grant execute on function public.place_bid(uuid, numeric), public.admin_stats(), public.record_view(uuid) to authenticated;
grant execute on function public.record_view(uuid), public.tick_auctions(), public.recommended_auctions(int) to anon, authenticated;
grant execute on function public.tick_auctions() to service_role;

-- ───────────────────────── Categorías ─────────────────────────
insert into public.categories (slug, name, sort) values
  ('tecnologia',     'Tecnología y celulares',        1),
  ('computadores',   'Computadores y accesorios',     2),
  ('consolas',       'Consolas y videojuegos',        3),
  ('vehiculos',      'Vehículos y motocicletas',      4),
  ('coleccionables', 'Coleccionables',                5),
  ('ropa',           'Ropa y accesorios',             6),
  ('hogar',          'Hogar y decoración',            7),
  ('herramientas',   'Herramientas y maquinaria',     8),
  ('deportes',       'Deportes',                      9),
  ('arte',           'Arte y antigüedades',          10),
  ('otros',          'Otros productos',              11);

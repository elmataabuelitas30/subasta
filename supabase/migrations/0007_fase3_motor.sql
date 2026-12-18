-- Ingeserve S.A.S · Fase 3: motor de subastas ampliado.
--   · Pujas automáticas (proxy): el usuario fija un máximo y el sistema puja por él lo mínimo necesario.
--   · Extensión anti-francotirador configurable por subasta (con tope de extensiones).
--   · Adjudicación condicionada: si no se alcanza el precio mínimo de venta, el vendedor decide (plazo de 48 h).
--   · Trazabilidad: cierre y adjudicación quedan en la auditoría inmutable.
-- Se apoya en 0001, 0003 y 0005.

alter type auction_status add value if not exists 'pending_award';

alter table public.auctions
  add column extension_seconds int  not null default 120 check (extension_seconds between 30 and 1800),
  add column extensions_count  int  not null default 0,
  add column award_mode        text not null default 'automatic' check (award_mode in ('automatic', 'conditional')),
  add column award_deadline    timestamptz;

alter table public.bids add column is_auto boolean not null default false;

create table public.auto_bids (
  auction_id  uuid not null references public.auctions(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  max_amount  numeric(12,2) not null check (max_amount > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (auction_id, user_id)
);
create index auto_bids_top_idx on public.auto_bids (auction_id, max_amount desc, created_at);
alter table public.auto_bids enable row level security;
-- Cada quien ve solo su propio máximo; nadie ve el de los demás. Se escribe solo con set_auto_bid().
create policy auto_bids_select on public.auto_bids for select using (user_id = auth.uid());
grant select on public.auto_bids to authenticated;
grant all on public.auto_bids to service_role;

-- La vista pública del historial indica si una puja fue automática (sin revelar máximos).
create or replace view public.bid_history with (security_invoker = false) as
  select b.id, b.auction_id, b.amount, b.created_at,
         'Postor ' || upper(substr(md5(b.bidder_id::text || b.auction_id::text), 1, 4)) as bidder_alias,
         (b.bidder_id = auth.uid()) as is_mine,
         b.is_auto
  from public.bids b join public.auctions a on a.id = b.auction_id
  where a.status <> 'removed';

-- ───────────────────────── Reglas al crear / editar ─────────────────────────
create or replace function public.auctions_engine_bi() returns trigger
language plpgsql set search_path = public as $$
begin
  new.extensions_count := 0;
  new.award_deadline := null;
  return new;
end $$;
create trigger auctions_engine_bi_t before insert on public.auctions
  for each row execute function public.auctions_engine_bi();

create or replace function public.guard_auction_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin() then
    if new.id <> old.id or new.seller_id <> old.seller_id or new.category <> old.category
       or new.start_price <> old.start_price or new.reserve_price is distinct from old.reserve_price
       or new.min_increment <> old.min_increment or new.starts_at <> old.starts_at or new.ends_at <> old.ends_at
       or new.current_price <> old.current_price or new.bid_count <> old.bid_count
       or new.leader_id is distinct from old.leader_id or new.winner_id is distinct from old.winner_id
       or new.views <> old.views or new.reported_count <> old.reported_count
       or new.extensions_count <> old.extensions_count or new.award_deadline is distinct from old.award_deadline
       or new.asset_id is distinct from old.asset_id then
      raise exception 'No puedes modificar ese campo de la subasta';
    end if;
    if old.bid_count > 0 and (new.title <> old.title or new.description <> old.description or new.images <> old.images
       or new.extension_seconds <> old.extension_seconds or new.award_mode <> old.award_mode) then
      raise exception 'No puedes editar una subasta que ya tiene pujas';
    end if;
    if new.status <> old.status and not (new.status = 'cancelled' and old.bid_count = 0 and old.status in ('scheduled', 'active')) then
      raise exception 'No puedes cambiar el estado de la subasta';
    end if;
  end if;
  return new;
end $$;

-- ───────────────────────── Núcleo: registrar una puja ─────────────────────────
create or replace function public._record_bid(a public.auctions, p_uid uuid, p_amount numeric, p_auto boolean)
returns public.auctions language plpgsql security definer set search_path = public as $$
declare r public.auctions; extend boolean;
begin
  insert into public.bids (auction_id, bidder_id, amount, is_auto) values (a.id, p_uid, round(p_amount, 2), p_auto);
  extend := a.ends_at - now() < make_interval(secs => a.extension_seconds) and a.extensions_count < 50;
  update public.auctions set
    current_price = round(p_amount, 2),
    bid_count = bid_count + 1,
    leader_id = p_uid,
    status = 'active',
    ends_at = case when extend then now() + make_interval(secs => extension_seconds) else ends_at end,
    extensions_count = extensions_count + case when extend then 1 else 0 end
  where id = a.id returning * into r;
  perform public.bump_interest(p_uid, r.category, case when p_auto then 2 else 5 end);
  return r;
end $$;

-- Resuelve las pujas automáticas de una subasta hasta que nadie más pueda superar el precio.
create or replace function public.resolve_auto_bids(p_auction uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.auctions; cand record; lead_max numeric; min_bid numeric; amt numeric;
  i int := 0; placed int := 0; seen uuid[] := '{}'; u uuid;
begin
  select * into a from public.auctions where id = p_auction for update;
  if not found or a.status not in ('scheduled', 'active') or now() < a.starts_at or now() >= a.ends_at then return; end if;
  loop
    i := i + 1; exit when i > 60;
    min_bid := case when a.bid_count = 0 then a.start_price else a.current_price + a.min_increment end;
    select * into cand from public.auto_bids
      where auction_id = a.id and user_id is distinct from a.leader_id and max_amount >= min_bid
      order by max_amount desc, created_at asc limit 1;
    exit when not found;
    select max_amount into lead_max from public.auto_bids where auction_id = a.id and user_id = a.leader_id;
    if lead_max is not null and lead_max >= cand.max_amount then
      -- el líder se defiende: sube solo lo necesario para quedar por encima del retador
      amt := least(lead_max, cand.max_amount + a.min_increment);
      exit when amt <= a.current_price;
      a := public._record_bid(a, a.leader_id, amt, true);
    else
      amt := case when lead_max is null then min_bid
                  else greatest(least(cand.max_amount, lead_max + a.min_increment), min_bid) end;
      if a.leader_id is not null then seen := array_append(seen, a.leader_id); end if;
      a := public._record_bid(a, cand.user_id, amt, true);
    end if;
    placed := placed + 1;
  end loop;

  if placed > 0 then
    foreach u in array seen loop
      if u is distinct from a.leader_id then
        perform public.notify(u, 'outbid', 'Superaron tu puja', 'Se superó tu oferta en "' || a.title || '". Precio actual: ' || a.current_price || '.', a.id);
      end if;
    end loop;
    perform public.notify(a.seller_id, 'new_bid', 'Nueva oferta en tu producto', 'El precio subió a ' || a.current_price || ' en "' || a.title || '".', a.id);
  end if;
end $$;

-- ───────────────────────── Pujar (manual) ─────────────────────────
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

  select count(*) into recent from public.bids where bidder_id = uid and not is_auto and created_at > now() - interval '1 minute';
  if recent >= 10 then raise exception 'Demasiadas pujas seguidas. Espera un momento'; end if;

  min_ok := case when a.bid_count = 0 then a.start_price else a.current_price + a.min_increment end;
  if p_amount is null or p_amount < min_ok then
    raise exception 'La puja mínima es %', min_ok;
  end if;
  if p_amount > greatest(a.current_price, a.start_price) * 10 then
    raise exception 'El monto es demasiado alto. Verifica tu puja';
  end if;

  prev := a.leader_id;
  a := public._record_bid(a, uid, p_amount, false);
  if prev is not null and prev <> uid then
    perform public.notify(prev, 'outbid', 'Superaron tu puja', 'Alguien ofertó ' || a.current_price || ' en "' || a.title || '".', a.id);
  end if;
  perform public.notify(a.seller_id, 'new_bid', 'Nueva oferta en tu producto', 'Ofertaron ' || a.current_price || ' por "' || a.title || '".', a.id);

  perform public.resolve_auto_bids(a.id);
  select * into a from public.auctions where id = a.id;
  return jsonb_build_object('current_price', a.current_price, 'bid_count', a.bid_count, 'ends_at', a.ends_at, 'you_lead', a.leader_id = uid);
end $$;

-- ───────────────────────── Puja automática ─────────────────────────
create or replace function public.set_auto_bid(p_auction uuid, p_max numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); prof public.profiles; a public.auctions; min_ok numeric; prev uuid;
begin
  if uid is null then raise exception 'Inicia sesión para pujar'; end if;
  select * into prof from public.profiles where id = uid;
  if not found or prof.suspended then raise exception 'Tu cuenta está suspendida'; end if;
  select * into a from public.auctions where id = p_auction for update;
  if not found or a.status not in ('scheduled', 'active') then raise exception 'Esta subasta ya no está disponible'; end if;
  if a.seller_id = uid then raise exception 'No puedes pujar en tu propia subasta'; end if;
  if now() < a.starts_at then raise exception 'La subasta aún no ha comenzado'; end if;
  if now() >= a.ends_at then raise exception 'La subasta ya terminó'; end if;
  min_ok := case when a.bid_count = 0 then a.start_price else a.current_price + a.min_increment end;
  if p_max is null or p_max < min_ok then raise exception 'Tu máximo debe ser al menos %', min_ok; end if;
  if p_max > greatest(a.current_price, a.start_price) * 50 then raise exception 'El monto es demasiado alto. Verifica tu máximo'; end if;

  insert into public.auto_bids (auction_id, user_id, max_amount) values (a.id, uid, round(p_max, 2))
  on conflict (auction_id, user_id) do update set max_amount = excluded.max_amount, updated_at = now();
  perform public.audit('autobid.set', 'auction', a.id::text, jsonb_build_object('bidder', uid));

  -- Si nadie lidera, o el líder es otro, el sistema puja de inmediato lo mínimo por quien fijó el máximo.
  prev := a.leader_id;
  if a.leader_id is distinct from uid then
    a := public._record_bid(a, uid, min_ok, true);
  end if;
  perform public.resolve_auto_bids(a.id);
  select * into a from public.auctions where id = a.id;
  if prev is not null and prev <> uid and a.leader_id is distinct from prev then
    perform public.notify(prev, 'outbid', 'Superaron tu puja', 'Se superó tu oferta en "' || a.title || '". Precio actual: ' || a.current_price || '.', a.id);
  end if;
  return jsonb_build_object('current_price', a.current_price, 'you_lead', a.leader_id = uid, 'ends_at', a.ends_at);
end $$;

create or replace function public.cancel_auto_bid(p_auction uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  delete from public.auto_bids where auction_id = p_auction and user_id = auth.uid();
end $$;

-- ───────────────────────── Cierre: avisos y trazabilidad ─────────────────────────
create or replace function public._close_notify(a public.auctions, won boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform public.audit(case when won then 'auction.won' else 'auction.unsold' end, 'auction', a.id::text,
    jsonb_build_object('price', a.current_price, 'bids', a.bid_count, 'winner', case when won then a.leader_id end));
  if won then
    perform public.notify(a.leader_id, 'won', '¡Ganaste la subasta!', 'Ganaste "' || a.title || '" por ' || a.current_price || '.', a.id);
    perform public.notify(a.seller_id, 'sold', 'Tu producto se vendió', '"' || a.title || '" se vendió por ' || a.current_price || '.', a.id);
  else
    perform public.notify(a.seller_id, 'unsold', 'Tu subasta terminó sin venta',
      case when a.bid_count = 0 then '"' || a.title || '" no recibió ofertas.'
           else '"' || a.title || '" no se vendió (no se alcanzó el precio mínimo o no se aprobó la oferta).' end, a.id);
  end if;
  for r in select distinct bidder_id from public.bids
           where auction_id = a.id and bidder_id is distinct from (case when won then a.leader_id end) loop
    perform public.notify(r.bidder_id, 'lost', 'La subasta terminó', 'No ganaste "' || a.title || '".', a.id);
  end loop;
end $$;

create or replace function public.tick_auctions() returns int
language plpgsql security definer set search_path = public as $$
declare
  a public.auctions; won boolean; closed int := 0; r record;
begin
  update public.auctions set status = 'active'
    where status = 'scheduled' and starts_at <= now() and ends_at > now();

  for a in select * from public.auctions
           where status in ('scheduled', 'active') and ends_at <= now()
           for update skip locked
  loop
    won := a.bid_count > 0 and (a.reserve_price is null or a.current_price >= a.reserve_price);
    closed := closed + 1;
    if won then
      update public.auctions set status = 'ended', winner_id = a.leader_id where id = a.id returning * into a;
      perform public._close_notify(a, true);
    elsif a.bid_count > 0 and a.award_mode = 'conditional' then
      -- No llegó al precio mínimo: el vendedor decide en 48 horas.
      update public.auctions set status = 'pending_award', award_deadline = now() + interval '48 hours' where id = a.id returning * into a;
      perform public.audit('auction.pending_award', 'auction', a.id::text, jsonb_build_object('price', a.current_price, 'deadline', a.award_deadline));
      perform public.notify(a.seller_id, 'award_pending', 'Debes decidir sobre la mejor oferta',
        'La mejor oferta por "' || a.title || '" es ' || a.current_price || ' y no alcanzó tu precio mínimo. Tienes 48 horas para aceptarla o rechazarla.', a.id);
      perform public.notify(a.leader_id, 'award_pending', 'Tu oferta espera la decisión del vendedor',
        'Tu oferta de ' || a.current_price || ' por "' || a.title || '" quedó pendiente de aprobación del vendedor.', a.id);
    else
      update public.auctions set status = 'ended', winner_id = null where id = a.id returning * into a;
      perform public._close_notify(a, false);
    end if;
  end loop;

  -- Adjudicaciones condicionadas cuyo plazo venció sin respuesta: sin venta.
  for a in select * from public.auctions where status = 'pending_award' and award_deadline <= now() for update skip locked loop
    update public.auctions set status = 'ended', winner_id = null where id = a.id returning * into a;
    perform public._close_notify(a, false);
    closed := closed + 1;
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

-- ───────────────────────── El vendedor decide la adjudicación condicionada ─────────────────────────
create or replace function public.award_decide(p_auction uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare a public.auctions;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  select * into a from public.auctions where id = p_auction for update;
  if not found or a.seller_id <> auth.uid() then raise exception 'Solo el vendedor puede decidir'; end if;
  if a.status <> 'pending_award' then raise exception 'Esta subasta no está pendiente de adjudicación'; end if;
  if now() >= a.award_deadline then raise exception 'El plazo para decidir venció'; end if;
  update public.auctions set status = 'ended', winner_id = case when p_accept then a.leader_id end where id = a.id returning * into a;
  perform public.audit(case when p_accept then 'auction.award_accepted' else 'auction.award_rejected' end, 'auction', a.id::text,
    jsonb_build_object('price', a.current_price, 'leader', a.leader_id));
  perform public._close_notify(a, p_accept);
end $$;

-- ───────────────────────── Permisos ─────────────────────────
revoke execute on function public._record_bid(public.auctions, uuid, numeric, boolean) from public;
revoke execute on function public.resolve_auto_bids(uuid) from public;
revoke execute on function public._close_notify(public.auctions, boolean) from public;
revoke execute on function public.set_auto_bid(uuid, numeric), public.cancel_auto_bid(uuid), public.award_decide(uuid, boolean) from public;
revoke execute on function public.place_bid(uuid, numeric) from public;
grant execute on function public.place_bid(uuid, numeric), public.set_auto_bid(uuid, numeric),
  public.cancel_auto_bid(uuid), public.award_decide(uuid, boolean) to authenticated;
grant execute on function public.tick_auctions() to anon, authenticated, service_role;

-- Ingeserve S.A.S · Comparador, calendario, perfil público de vendedor, visitas, consultas, similares, referencias de precio y costos.
-- Todo sale de datos reales. Las escrituras pasan por funciones que validan permisos; ninguna tabla se escribe directo desde el cliente.

-- ───────────── Subastas similares (misma categoría, marca o precio cercano) ─────────────
create or replace function public.similar_auctions(p_id uuid, p_limit int default 4) returns table (auction_id uuid, reason text)
language sql stable security definer set search_path = public as $$
  with base as (
    select a.id, a.category, a.current_price, a.location_city, lower(s.brand) brand
    from public.auctions a left join public.assets s on s.id = a.asset_id where a.id = p_id and a.status <> 'removed')
  select o.id,
    concat_ws(' · ',
      case when os.brand is not null and os.brand = b.brand then 'Misma marca' end,
      case when o.current_price between b.current_price * 0.5 and greatest(b.current_price, 1) * 1.5 then 'Precio cercano' end,
      case when o.location_city is not null and o.location_city = b.location_city then 'Misma ciudad' end,
      'Misma categoría')
  from base b
  join public.auctions o on o.category = b.category and o.id <> b.id and o.status = 'active' and o.ends_at > now()
  left join (select id, lower(brand) brand from public.assets) os on os.id = o.asset_id
  order by (case when os.brand is not null and os.brand = b.brand then 3 else 0 end)
         + (case when o.current_price between b.current_price * 0.5 and greatest(b.current_price, 1) * 1.5 then 2 else 0 end)
         + (case when o.location_city = b.location_city then 1 else 0 end) desc, o.ends_at asc
  limit greatest(1, least(p_limit, 12));
$$;

-- ───────────── Referencia de mercado: subastas ya cerradas de la categoría (datos reales de la plataforma) ─────────────
create or replace function public.category_price_stats(p_category text) returns table (n int, min_price numeric, avg_price numeric, max_price numeric)
language sql stable security definer set search_path = public as $$
  select count(*)::int, min(current_price), round(avg(current_price), 0), max(current_price)
  from public.auctions where category = p_category and status = 'ended' and bid_count > 0;
$$;

-- ───────────── Costos que informa la plataforma (comisión configurada por el administrador; nunca datos bancarios) ─────────────
create or replace function public.public_costs() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('commission_percent', commission_percent, 'commission_payer', commission_payer, 'tax_note', tax_note)
  from public.platform_settings where id = 1;
$$;

-- ───────────── Perfil público de vendedor ─────────────
create or replace function public.seller_public_profile(p_seller uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.full_name, 'avatar', p.avatar_url,
    'verified', p.verification_status = 'approved',
    'since', p.created_at,
    'active_auctions', (select count(*) from public.auctions a where a.seller_id = p.id and a.status = 'active' and a.ends_at > now()),
    'ended_auctions', (select count(*) from public.auctions a where a.seller_id = p.id and a.status in ('ended', 'pending_award')),
    'completed_orders', (select count(*) from public.orders o where o.seller_id = p.id and o.status = 'completed'))
  from public.profiles p
  where p.id = p_seller and exists (select 1 from public.auctions a where a.seller_id = p.id and a.status <> 'removed');
$$;

-- ───────────── Visitas de inspección ─────────────
create table public.visit_requests (
  id            uuid primary key default gen_random_uuid(),
  auction_id    uuid not null references public.auctions(id) on delete cascade,
  requester_id  uuid not null references public.profiles(id) on delete cascade,
  seller_id     uuid not null references public.profiles(id) on delete cascade,
  proposed_at   timestamptz not null,
  note          text check (note is null or char_length(note) <= 500),
  status        text not null default 'requested' check (status in ('requested', 'confirmed', 'declined', 'cancelled')),
  response_note text check (response_note is null or char_length(response_note) <= 500),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz
);
create index visit_requests_requester_idx on public.visit_requests (requester_id, created_at desc);
create index visit_requests_seller_idx on public.visit_requests (seller_id, status, created_at desc);

create or replace function public.request_visit(p_auction uuid, p_at timestamptz, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a public.auctions; vid uuid;
begin
  if uid is null then raise exception 'Inicia sesión'; end if;
  if not public.is_active_user() then raise exception 'Tu cuenta no está habilitada'; end if;
  select * into a from public.auctions where id = p_auction and status = 'active' and ends_at > now();
  if not found then raise exception 'La subasta no está activa'; end if;
  if a.seller_id = uid then raise exception 'No puedes agendar una visita a tu propia subasta'; end if;
  if p_at is null or p_at < now() + interval '1 hour' or p_at > now() + interval '60 days' then raise exception 'Elige una fecha entre mañana y los próximos 60 días'; end if;
  if (select count(*) from public.visit_requests where requester_id = uid and auction_id = p_auction and status in ('requested', 'confirmed')) >= 2 then
    raise exception 'Ya tienes solicitudes de visita vigentes para esta subasta'; end if;
  insert into public.visit_requests (auction_id, requester_id, seller_id, proposed_at, note)
    values (p_auction, uid, a.seller_id, p_at, nullif(trim(left(p_note, 500)), '')) returning id into vid;
  perform public.notify(a.seller_id, 'visit', 'Solicitud de visita de inspección', 'Un interesado propone visitar «' || left(a.title, 80) || '». Respóndele desde «Solicitudes».', a.id);
  perform public.audit('visit.requested', 'auction', a.id::text, jsonb_build_object('visit', vid));
  return vid;
end $$;

create or replace function public.respond_visit(p_id uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.visit_requests; t text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if p_status not in ('confirmed', 'declined') then raise exception 'Respuesta inválida'; end if;
  select * into v from public.visit_requests where id = p_id and seller_id = auth.uid() and status = 'requested' for update;
  if not found then raise exception 'Solicitud no encontrada o ya respondida'; end if;
  update public.visit_requests set status = p_status, response_note = nullif(trim(left(p_note, 500)), ''), responded_at = now() where id = p_id;
  select title into t from public.auctions where id = v.auction_id;
  perform public.notify(v.requester_id, 'visit', case when p_status = 'confirmed' then 'Visita confirmada' else 'Visita no disponible' end,
    '«' || left(coalesce(t, ''), 80) || '»: ' || case when p_status = 'confirmed' then 'el vendedor confirmó tu visita.' else 'el vendedor no puede en esa fecha.' end, v.auction_id);
  perform public.audit('visit.' || p_status, 'auction', v.auction_id::text, jsonb_build_object('visit', p_id));
end $$;

create or replace function public.cancel_visit(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v public.visit_requests;
begin
  select * into v from public.visit_requests where id = p_id and requester_id = auth.uid() and status in ('requested', 'confirmed') for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  update public.visit_requests set status = 'cancelled', responded_at = now() where id = p_id;
  perform public.notify(v.seller_id, 'visit', 'Visita cancelada', 'El interesado canceló su solicitud de visita.', v.auction_id);
end $$;

-- ───────────── Consultas al vendedor (intermediadas por la plataforma: no se comparten datos de contacto) ─────────────
create table public.seller_inquiries (
  id          uuid primary key default gen_random_uuid(),
  auction_id  uuid not null references public.auctions(id) on delete cascade,
  asker_id    uuid not null references public.profiles(id) on delete cascade,
  seller_id   uuid not null references public.profiles(id) on delete cascade,
  message     text not null check (char_length(message) between 5 and 1000),
  reply       text check (reply is null or char_length(reply) <= 1000),
  replied_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index seller_inquiries_asker_idx on public.seller_inquiries (asker_id, created_at desc);
create index seller_inquiries_seller_idx on public.seller_inquiries (seller_id, created_at desc);

create or replace function public.ask_seller(p_auction uuid, p_message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); a public.auctions; qid uuid; m text := trim(coalesce(p_message, ''));
begin
  if uid is null then raise exception 'Inicia sesión'; end if;
  if not public.is_active_user() then raise exception 'Tu cuenta no está habilitada'; end if;
  if char_length(m) < 5 or char_length(m) > 1000 then raise exception 'El mensaje debe tener entre 5 y 1000 caracteres'; end if;
  select * into a from public.auctions where id = p_auction and status in ('active', 'scheduled');
  if not found then raise exception 'La subasta no admite consultas'; end if;
  if a.seller_id = uid then raise exception 'No puedes consultar tu propia subasta'; end if;
  if (select count(*) from public.seller_inquiries where asker_id = uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Alcanzaste el límite de consultas de hoy'; end if;
  insert into public.seller_inquiries (auction_id, asker_id, seller_id, message) values (p_auction, uid, a.seller_id, m) returning id into qid;
  perform public.notify(a.seller_id, 'inquiry', 'Nueva consulta sobre tu publicación', 'Sobre «' || left(a.title, 80) || '». Respóndela desde «Solicitudes».', a.id);
  return qid;
end $$;

create or replace function public.reply_inquiry(p_id uuid, p_reply text) returns void
language plpgsql security definer set search_path = public as $$
declare q public.seller_inquiries; t text; r text := trim(coalesce(p_reply, ''));
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if char_length(r) < 2 or char_length(r) > 1000 then raise exception 'La respuesta debe tener entre 2 y 1000 caracteres'; end if;
  select * into q from public.seller_inquiries where id = p_id and seller_id = auth.uid() and reply is null for update;
  if not found then raise exception 'Consulta no encontrada o ya respondida'; end if;
  update public.seller_inquiries set reply = r, replied_at = now() where id = p_id;
  select title into t from public.auctions where id = q.auction_id;
  perform public.notify(q.asker_id, 'inquiry', 'El vendedor respondió tu consulta', 'Sobre «' || left(coalesce(t, ''), 80) || '».', q.auction_id);
end $$;

alter table public.visit_requests enable row level security;
alter table public.seller_inquiries enable row level security;
create policy visit_requests_select on public.visit_requests for select using (requester_id = auth.uid() or seller_id = auth.uid() or public.is_admin());
create policy seller_inquiries_select on public.seller_inquiries for select using (asker_id = auth.uid() or seller_id = auth.uid() or public.is_admin());
revoke all on public.visit_requests, public.seller_inquiries from anon, authenticated;
grant select on public.visit_requests, public.seller_inquiries to authenticated;
grant all on public.visit_requests, public.seller_inquiries to service_role;

revoke execute on function public.similar_auctions(uuid, int), public.category_price_stats(text), public.public_costs(), public.seller_public_profile(uuid),
  public.request_visit(uuid, timestamptz, text), public.respond_visit(uuid, text, text), public.cancel_visit(uuid),
  public.ask_seller(uuid, text), public.reply_inquiry(uuid, text) from public;
grant execute on function public.similar_auctions(uuid, int), public.category_price_stats(text), public.public_costs(), public.seller_public_profile(uuid) to anon, authenticated;
grant execute on function public.request_visit(uuid, timestamptz, text), public.respond_visit(uuid, text, text), public.cancel_visit(uuid),
  public.ask_seller(uuid, text), public.reply_inquiry(uuid, text) to authenticated;

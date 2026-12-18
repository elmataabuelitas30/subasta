-- Ingeserve S.A.S · Fases 4 y 5: expediente contractual de cada compra.
--  · Cada subasta adjudicada abre una operación (order) con el documento «Compromiso formal de compraventa».
--  · El documento se guarda por versiones inmutables (instantánea de los datos + hash).
--  · El comprador acepta (casilla + botón); luego el vendedor. Las aceptaciones son inmutables y guardan el hash SHA-256 del PDF.
--  · Si cambian las condiciones esenciales se crea una versión nueva y se vuelve a pedir la aceptación.
--  · Ningún administrador puede aceptar en nombre de una parte.
--  · El registro en Blockchain NO está simulado: chain_status queda en 'pending' hasta la Fase 6.
-- Plantilla contractual: borrador sujeto a revisión de un abogado colombiano.

alter table public.platform_settings
  add column commission_percent numeric(5,2) check (commission_percent is null or commission_percent between 0 and 100),
  add column commission_payer   text check (commission_payer is null or commission_payer in ('buyer', 'seller')),
  add column tax_note           text,
  add column payment_terms      text,
  add column delivery_terms     text,
  add column dispute_terms      text,
  add column default_terms      text;

-- ───────────────────────── Tablas ─────────────────────────
create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  auction_id       uuid not null unique references public.auctions(id),
  buyer_id         uuid not null references public.profiles(id),
  seller_id        uuid not null references public.profiles(id),
  status           text not null default 'pending_acceptance' check (status in (
    'pending_acceptance', 'buyer_accepted', 'pending_seller_acceptance', 'bilateral_confirmed', 'payment_pending',
    'payment_confirmed', 'delivery_pending', 'delivered', 'completed', 'disputed', 'defaulted')),
  price            numeric(14,2) not null,
  current_version  int not null default 1,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (buyer_id <> seller_id)
);
create index orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index orders_seller_idx on public.orders (seller_id, created_at desc);

create table public.order_documents (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders(id),
  version        int not null,
  snapshot       jsonb not null,
  snapshot_hash  text not null check (snapshot_hash ~ '^[0-9a-f]{64}$'),
  created_at     timestamptz not null default now(),
  unique (order_id, version)
);

create table public.order_acceptances (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null references public.orders(id),
  document_id          uuid not null references public.order_documents(id),
  role                 text not null check (role in ('buyer', 'seller')),
  user_id              uuid not null references public.profiles(id),
  accepted_at          timestamptz not null default now(),
  declaration_checked  boolean not null check (declaration_checked),
  pdf_path             text not null,
  pdf_sha256           text not null check (pdf_sha256 ~ '^[0-9a-f]{64}$'),
  ip                   text,
  user_agent           text,
  chain_status         text not null default 'pending' check (chain_status in ('pending', 'recorded', 'failed')),
  chain_tx             text,
  unique (document_id, role)
);
create index order_acceptances_order_idx on public.order_acceptances (order_id);

create table public.order_events (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders(id),
  from_status text,
  to_status   text not null,
  actor_id    uuid,
  note        text,
  created_at  timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, id);

-- ───────────────────────── Inmutabilidad ─────────────────────────
create or replace function public.order_immutable() returns trigger
language plpgsql as $$
begin raise exception 'Este registro es inmutable'; end $$;
create trigger order_documents_no_change before update or delete on public.order_documents
  for each row execute function public.order_immutable();
create trigger order_events_no_change before update or delete on public.order_events
  for each row execute function public.order_immutable();
create trigger order_acceptances_no_delete before delete on public.order_acceptances
  for each row execute function public.order_immutable();

-- De una aceptación solo pueden completarse los campos del registro en Blockchain (Fase 6).
create or replace function public.order_acceptance_guard() returns trigger
language plpgsql as $$
begin
  if (to_jsonb(new) - 'chain_status' - 'chain_tx') is distinct from (to_jsonb(old) - 'chain_status' - 'chain_tx') then
    raise exception 'Este registro es inmutable';
  end if;
  return new;
end $$;
create trigger order_acceptances_guard before update on public.order_acceptances
  for each row execute function public.order_acceptance_guard();

-- ───────────────────────── Ayudantes ─────────────────────────
create or replace function public.can_view_order(p_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders o where o.id = p_order and (
    o.buyer_id = auth.uid() or o.seller_id = auth.uid()
    or public.is_admin() or public.has_role('auditor') or public.has_role('operations')));
$$;
create or replace function public.is_order_party(p_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.orders o where o.id = p_order and (o.buyer_id = auth.uid() or o.seller_id = auth.uid()));
$$;

create or replace function public.party_json(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', p.full_name, 'person_type', p.person_type, 'document_type', p.document_type,
    'document_number', p.document_number, 'address', p.address, 'city', p.city,
    'company', (select jsonb_build_object('legal_name', c.legal_name, 'nit', c.nit, 'legal_rep_name', c.legal_rep_name)
                from public.companies c where c.owner_id = p.id))
  from public.profiles p where p.id = p_user;
$$;

-- Instantánea de todos los datos reales de la operación (es lo que queda firmado).
create or replace function public.order_snapshot(p_auction uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a public.auctions; s public.platform_settings; ast public.assets; insp record;
  pct numeric; amount numeric; total numeric;
begin
  select * into a from public.auctions where id = p_auction;
  select * into s from public.platform_settings where id = 1;
  if a.asset_id is not null then select * into ast from public.assets where id = a.asset_id; end if;
  select i.result, i.report_sha256, i.completed_at into insp from public.inspections i
    where i.asset_id = a.asset_id and i.status = 'completed' order by i.completed_at desc nulls last limit 1;
  pct := s.commission_percent;
  amount := case when pct is null then null else round(a.current_price * pct / 100, 2) end;
  total := a.current_price + case when s.commission_payer = 'buyer' then coalesce(amount, 0) else 0 end;
  return jsonb_build_object(
    'template', '1',
    'auction', jsonb_build_object('id', a.id, 'title', a.title, 'ended_at', a.ends_at),
    'price', a.current_price,
    'commission', jsonb_build_object('percent', pct, 'amount', amount, 'payer', s.commission_payer),
    'total_buyer', total,
    'tax_note', s.tax_note,
    'terms', jsonb_build_object('payment', s.payment_terms, 'delivery', s.delivery_terms, 'dispute', s.dispute_terms, 'default', s.default_terms),
    'company', jsonb_build_object('legal_name', s.legal_name, 'nit', s.nit, 'address', s.address, 'city', s.city,
                                  'legal_representative', s.legal_representative, 'bank_entity', s.bank_entity,
                                  'bank_account_type', s.bank_account_type, 'bank_account_number', s.bank_account_number,
                                  'bank_holder', s.bank_holder, 'bank_holder_nit', s.bank_holder_nit),
    'buyer', public.party_json(a.winner_id),
    'seller', public.party_json(a.seller_id),
    'asset', jsonb_build_object(
      'title', coalesce(ast.title, a.title), 'description', coalesce(ast.description, a.description),
      'brand', ast.brand, 'model', ast.model, 'year', ast.year, 'serial_number', ast.serial_number,
      'condition', ast.condition, 'location_city', coalesce(ast.location_city, a.location_city), 'location_detail', ast.location_detail,
      'images', to_jsonb(coalesce(ast.images, a.images)), 'specs', coalesce(ast.specs, '{}'::jsonb)),
    'inspection', case when insp.result is null then null
                       else jsonb_build_object('result', insp.result, 'report_sha256', insp.report_sha256) end);
end $$;

create or replace function public._snapshot_hash(p jsonb) returns text
language sql immutable as $$ select encode(sha256(convert_to(p::text, 'UTF8')), 'hex') $$;

create or replace function public._order_event(p_order uuid, p_from text, p_to text, p_note text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.order_events (order_id, from_status, to_status, actor_id, note) values (p_order, p_from, p_to, auth.uid(), p_note);
$$;

-- ───────────────────────── Apertura de la operación ─────────────────────────
create or replace function public._create_order(a public.auctions) returns uuid
language plpgsql security definer set search_path = public as $$
declare oid uuid; snap jsonb; did uuid; buyer uuid := coalesce(a.winner_id, a.leader_id);
begin
  if buyer is null or buyer = a.seller_id then return null; end if;
  insert into public.orders (auction_id, buyer_id, seller_id, price) values (a.id, buyer, a.seller_id, a.current_price)
    on conflict (auction_id) do nothing returning id into oid;
  if oid is null then return (select id from public.orders where auction_id = a.id); end if;
  snap := public.order_snapshot(a.id);
  insert into public.order_documents (order_id, version, snapshot, snapshot_hash)
    values (oid, 1, snap, public._snapshot_hash(snap)) returning id into did;
  perform public._order_event(oid, null, 'pending_acceptance', 'Operación creada al adjudicarse la subasta');
  perform public.audit('order.created', 'order', oid::text,
    jsonb_build_object('auction', a.id, 'buyer', buyer, 'seller', a.seller_id, 'price', a.current_price, 'document', did));
  perform public.notify(buyer, 'order', 'Firma tu compromiso de compra',
    'Lee y acepta el Compromiso formal de compraventa de "' || a.title || '" para continuar con la operación.', a.id);
  perform public.notify(a.seller_id, 'order', 'Compromiso de compraventa generado',
    'Se generó el compromiso de "' || a.title || '". Te pediremos tu aceptación cuando el comprador acepte.', a.id);
  return oid;
end $$;

-- _close_notify de la Fase 3, ahora abre también la operación.
create or replace function public._close_notify(a public.auctions, won boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform public.audit(case when won then 'auction.won' else 'auction.unsold' end, 'auction', a.id::text,
    jsonb_build_object('price', a.current_price, 'bids', a.bid_count, 'winner', case when won then a.leader_id end));
  if won then
    perform public.notify(a.leader_id, 'won', '¡Ganaste la subasta!', 'Ganaste "' || a.title || '" por ' || a.current_price || '.', a.id);
    perform public.notify(a.seller_id, 'sold', 'Tu producto se vendió', '"' || a.title || '" se vendió por ' || a.current_price || '.', a.id);
    perform public._create_order(a);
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

-- Para subastas adjudicadas antes de esta fase.
create or replace function public.ensure_order(p_auction uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare a public.auctions;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  select * into a from public.auctions where id = p_auction;
  if not found or a.status <> 'ended' or a.winner_id is null then raise exception 'Esta subasta no tiene un ganador adjudicado'; end if;
  if auth.uid() not in (a.winner_id, a.seller_id) and not public.is_admin() then raise exception 'Sin permiso'; end if;
  return public._create_order(a);
end $$;

-- ───────────────────────── Nueva versión si cambian las condiciones ─────────────────────────
create or replace function public.order_refresh(p_order uuid) returns int
language plpgsql security definer set search_path = public as $$
declare o public.orders; snap jsonb; cur text; v int;
begin
  if not public.is_admin() then raise exception 'Sin permiso'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Operación no encontrada'; end if;
  if o.status not in ('pending_acceptance', 'buyer_accepted', 'pending_seller_acceptance') then
    raise exception 'Con el compromiso bilateral confirmado ya no se puede cambiar el documento';
  end if;
  snap := public.order_snapshot(o.auction_id);
  select snapshot_hash into cur from public.order_documents where order_id = o.id and version = o.current_version;
  if public._snapshot_hash(snap) = cur then raise exception 'Las condiciones no han cambiado'; end if;
  v := o.current_version + 1;
  insert into public.order_documents (order_id, version, snapshot, snapshot_hash) values (o.id, v, snap, public._snapshot_hash(snap));
  update public.orders set current_version = v, status = 'pending_acceptance', updated_at = now() where id = o.id;
  perform public._order_event(o.id, o.status, 'pending_acceptance', 'Nueva versión ' || v || ': cambiaron las condiciones');
  perform public.audit('order.new_version', 'order', o.id::text, jsonb_build_object('version', v));
  perform public.notify(o.buyer_id, 'order', 'Compromiso actualizado', 'Cambiaron las condiciones: debes leer y aceptar de nuevo la versión ' || v || '.', (select auction_id from public.orders where id = o.id));
  perform public.notify(o.seller_id, 'order', 'Compromiso actualizado', 'Se generó la versión ' || v || ' del compromiso; se pedirá de nuevo la aceptación.', (select auction_id from public.orders where id = o.id));
  return v;
end $$;

-- ───────────────────────── Aceptación (comprador y vendedor) ─────────────────────────
create or replace function public.accept_commitment(p_order uuid, p_document uuid, p_role text, p_checked boolean,
  p_sha256 text, p_path text, p_ip text, p_ua text, p_at timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders; d public.order_documents; t timestamptz := p_at; auc uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if not public.is_active_user() then raise exception 'Tu cuenta no está habilitada'; end if;
  if not coalesce(p_checked, false) then raise exception 'Debes marcar la casilla de aceptación'; end if;
  if p_role not in ('buyer', 'seller') then raise exception 'Rol inválido'; end if;
  -- la hora impresa en el PDF debe ser la del servidor (tolerancia de 2 minutos)
  if p_at is null or abs(extract(epoch from (now() - p_at))) > 120 then raise exception 'Hora de aceptación inválida'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Operación no encontrada'; end if;
  select * into d from public.order_documents where id = p_document and order_id = o.id;
  if not found or d.version <> o.current_version then raise exception 'El documento cambió: léelo de nuevo antes de aceptar'; end if;
  if p_sha256 !~ '^[0-9a-f]{64}$' or p_path not like (o.id::text || '/%') then raise exception 'Datos del PDF inválidos'; end if;
  auc := o.auction_id;

  if p_role = 'buyer' then
    if auth.uid() <> o.buyer_id then raise exception 'Solo el comprador puede aceptar como comprador'; end if;
    if o.status <> 'pending_acceptance' then raise exception 'El compromiso no está pendiente de tu aceptación'; end if;
    insert into public.order_acceptances (order_id, document_id, role, user_id, accepted_at, declaration_checked, pdf_path, pdf_sha256, ip, user_agent)
      values (o.id, d.id, 'buyer', auth.uid(), t, true, p_path, p_sha256, left(p_ip, 80), left(p_ua, 300));
    update public.orders set status = 'pending_seller_acceptance', updated_at = t where id = o.id;
    perform public._order_event(o.id, o.status, 'buyer_accepted', 'Compromiso aceptado por el comprador (versión ' || d.version || ')');
    perform public._order_event(o.id, 'buyer_accepted', 'pending_seller_acceptance', 'A la espera de la aceptación del vendedor');
    perform public.audit('order.buyer_accepted', 'order', o.id::text, jsonb_build_object('version', d.version, 'pdf_sha256', p_sha256, 'document', d.id));
    perform public.notify(o.seller_id, 'order', 'El comprador aceptó el compromiso', 'Revisa y acepta el compromiso para confirmarlo.', auc);
    perform public.notify(o.buyer_id, 'order', 'Compromiso aceptado', 'Quedó registrado tu compromiso. Puedes descargar el PDF desde la operación.', auc);
  else
    if auth.uid() <> o.seller_id then raise exception 'Solo el vendedor puede aceptar como vendedor'; end if;
    if o.status <> 'pending_seller_acceptance' then raise exception 'El compromiso no está pendiente de tu aceptación'; end if;
    if not exists (select 1 from public.order_acceptances where document_id = d.id and role = 'buyer') then
      raise exception 'El comprador aún no ha aceptado esta versión';
    end if;
    insert into public.order_acceptances (order_id, document_id, role, user_id, accepted_at, declaration_checked, pdf_path, pdf_sha256, ip, user_agent)
      values (o.id, d.id, 'seller', auth.uid(), t, true, p_path, p_sha256, left(p_ip, 80), left(p_ua, 300));
    update public.orders set status = 'bilateral_confirmed', updated_at = t where id = o.id;
    perform public._order_event(o.id, o.status, 'bilateral_confirmed', 'Compromiso bilateral confirmado');
    perform public.audit('order.seller_accepted', 'order', o.id::text, jsonb_build_object('version', d.version, 'pdf_sha256', p_sha256, 'document', d.id));
    perform public.notify(o.buyer_id, 'order', 'Compromiso bilateral confirmado', 'El vendedor aceptó. La operación sigue con el pago.', auc);
    perform public.notify(o.seller_id, 'order', 'Compromiso bilateral confirmado', 'Quedó registrada tu aceptación.', auc);
  end if;
end $$;

-- ───────────────────────── Avance de la operación ─────────────────────────
create or replace function public.order_transition(p_order uuid, p_to text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders; ops boolean; byer boolean; sell boolean; allowed boolean; live text[] :=
  array['bilateral_confirmed', 'payment_pending', 'payment_confirmed', 'delivery_pending', 'delivered'];
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Operación no encontrada'; end if;
  ops := public.is_admin() or public.has_role('operations');
  byer := auth.uid() = o.buyer_id; sell := auth.uid() = o.seller_id;
  allowed := case
    when p_to = 'payment_pending'   and o.status = 'bilateral_confirmed' then ops
    when p_to = 'payment_confirmed' and o.status = 'payment_pending'     then ops
    when p_to = 'delivery_pending'  and o.status = 'payment_confirmed'   then ops
    when p_to = 'delivered'         and o.status = 'delivery_pending'    then ops or byer
    when p_to = 'completed'         and o.status = 'delivered'           then ops or byer
    when p_to = 'disputed'          and o.status = any (live)            then ops or byer or sell
    when p_to = 'defaulted'         and (o.status = any (live) or o.status = 'disputed') then public.is_admin()
    when o.status = 'disputed' and p_to in ('payment_pending', 'payment_confirmed', 'delivery_pending', 'delivered', 'completed') then public.is_admin()
    else false end;
  if not allowed then raise exception 'Cambio de estado no permitido'; end if;
  if (p_to in ('disputed', 'defaulted') or o.status = 'disputed') and char_length(coalesce(trim(p_note), '')) < 5 then
    raise exception 'Describe el motivo (mínimo 5 caracteres)';
  end if;
  update public.orders set status = p_to, updated_at = now() where id = o.id;
  perform public._order_event(o.id, o.status, p_to, left(p_note, 500));
  perform public.audit('order.status', 'order', o.id::text, jsonb_build_object('from', o.status, 'to', p_to));
  perform public.notify(case when auth.uid() = o.buyer_id then o.seller_id else o.buyer_id end, 'order', 'Cambió el estado de la operación',
    'La operación pasó a un nuevo estado. Revisa el detalle.', o.auction_id);
end $$;

-- ───────────────────────── Permisos ─────────────────────────
alter table public.orders enable row level security;
alter table public.order_documents enable row level security;
alter table public.order_acceptances enable row level security;
alter table public.order_events enable row level security;
create policy orders_select on public.orders for select using (public.can_view_order(id));
create policy order_documents_select on public.order_documents for select using (public.can_view_order(order_id));
create policy order_acceptances_select on public.order_acceptances for select using (public.can_view_order(order_id));
create policy order_events_select on public.order_events for select using (public.can_view_order(order_id));

revoke all on public.orders, public.order_documents, public.order_acceptances, public.order_events from anon, authenticated;
grant select on public.orders, public.order_documents, public.order_acceptances, public.order_events to authenticated;
grant all on public.orders, public.order_documents, public.order_acceptances, public.order_events to service_role;

revoke execute on function public.order_snapshot(uuid), public.party_json(uuid), public._create_order(public.auctions),
  public._order_event(uuid, text, text, text), public._close_notify(public.auctions, boolean) from public;
revoke execute on function public.ensure_order(uuid), public.order_refresh(uuid), public.accept_commitment(uuid, uuid, text, boolean, text, text, text, text, timestamptz),
  public.order_transition(uuid, text, text), public.can_view_order(uuid), public.is_order_party(uuid) from public;
grant execute on function public.ensure_order(uuid), public.order_refresh(uuid), public.accept_commitment(uuid, uuid, text, boolean, text, text, text, text, timestamptz),
  public.order_transition(uuid, text, text), public.can_view_order(uuid), public.is_order_party(uuid) to authenticated;

-- Ingeserve S.A.S · Fase 1 legal: datos de empresa ampliados, ficha jurídica de cada subasta y capacidad para contratar.
-- Esta ficha NO regula pagos, cobros ni datos bancarios (fuera de esta fase).
-- Los valores jurídicos NO se inventan: quedan vacíos («pendiente») hasta que un administrador los defina.
-- Borrador sujeto a revisión de un abogado colombiano.

-- ───────────────────────── Datos de la empresa ─────────────────────────
alter table public.platform_settings
  add column website          text,
  add column data_email       text,   -- correo para solicitudes de protección de datos
  add column judicial_address text;   -- dirección de notificaciones judiciales

create or replace view public.company_public as
  select legal_name, nit, address, city, email, phone, website, data_email, judicial_address
  from public.platform_settings where id = 1;

-- ───────────────────────── Ficha jurídica por subasta ─────────────────────────
-- Quién es quién en cada publicación. Visible para todos (información al consumidor), editable solo por administradores.
create table public.auction_legal (
  auction_id       uuid primary key references public.auctions(id) on delete cascade,
  sale_model       text check (sale_model in ('own', 'third_party', 'contact_portal')),
  owner_kind       text check (owner_kind in ('seller', 'ingeserve', 'other')),
  publication_by   text check (publication_by in ('seller', 'ingeserve')),
  delivery_by      text check (delivery_by in ('seller', 'ingeserve', 'buyer_pickup')),
  warranty_by      text check (warranty_by in ('none', 'seller', 'ingeserve', 'manufacturer')),
  warranty_note    text check (warranty_note is null or char_length(warranty_note) <= 500),
  invoicing_by     text check (invoicing_by in ('seller', 'ingeserve')),
  updated_by       uuid,
  updated_at       timestamptz not null default now(),
  check (sale_model is distinct from 'own' or owner_kind = 'ingeserve')
);

-- Nombre del propietario cuando es un tercero distinto del vendedor: solo lo ven administradores, el vendedor y el ganador.
create table public.auction_legal_private (
  auction_id uuid primary key references public.auctions(id) on delete cascade,
  owner_name text check (owner_name is null or char_length(owner_name) between 2 and 160)
);

alter table public.auction_legal enable row level security;
alter table public.auction_legal_private enable row level security;
create policy auction_legal_read on public.auction_legal for select using (true);
create or replace function public.is_auction_party(p_auction uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.auctions a where a.id = p_auction and (a.seller_id = auth.uid() or a.winner_id = auth.uid()));
$$;
create policy auction_legal_private_read on public.auction_legal_private for select using (
  public.is_admin() or public.is_auction_party(auction_id));
revoke all on public.auction_legal, public.auction_legal_private from anon, authenticated;
grant select on public.auction_legal to anon, authenticated;
grant select on public.auction_legal_private to authenticated;

create or replace function public.set_auction_legal(p_auction uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare nz text;
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede definir la ficha jurídica'; end if;
  if not exists (select 1 from public.auctions where id = p_auction) then raise exception 'La subasta no existe'; end if;
  insert into public.auction_legal (auction_id, sale_model, owner_kind, publication_by, delivery_by, warranty_by, warranty_note,
                                    invoicing_by, updated_by, updated_at)
  values (p_auction, nullif(p->>'sale_model', ''), nullif(p->>'owner_kind', ''), nullif(p->>'publication_by', ''),
          nullif(p->>'delivery_by', ''), nullif(p->>'warranty_by', ''), nullif(trim(p->>'warranty_note'), ''),
          nullif(p->>'invoicing_by', ''), auth.uid(), now())
  on conflict (auction_id) do update set
    sale_model = excluded.sale_model, owner_kind = excluded.owner_kind, publication_by = excluded.publication_by,
    delivery_by = excluded.delivery_by, warranty_by = excluded.warranty_by, warranty_note = excluded.warranty_note,
    invoicing_by = excluded.invoicing_by,
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  nz := nullif(trim(p->>'owner_name'), '');
  if nz is not null and coalesce(p->>'owner_kind', '') = 'other' then
    insert into public.auction_legal_private (auction_id, owner_name) values (p_auction, nz)
    on conflict (auction_id) do update set owner_name = excluded.owner_name;
  else
    delete from public.auction_legal_private where auction_id = p_auction;
  end if;
  perform public.audit('auction.legal_profile', 'auction', p_auction::text, p - 'owner_name');
end $$;
revoke execute on function public.set_auction_legal(uuid, jsonb) from public, anon;
grant execute on function public.set_auction_legal(uuid, jsonb) to authenticated;

-- Ficha para el documento contractual (incluye el nombre del propietario si es un tercero).
create or replace function public.auction_legal_json(p_auction uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select to_jsonb(l) - 'auction_id' - 'updated_by' - 'updated_at'
                          || jsonb_build_object('owner_name', (select owner_name from public.auction_legal_private where auction_id = p_auction))
                   from public.auction_legal l where l.auction_id = p_auction), '{}'::jsonb);
$$;

-- La instantánea del compromiso ahora incluye la ficha jurídica (las operaciones anteriores conservan su instantánea original).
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
    'legal', public.auction_legal_json(a.id),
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

-- ───────────────────────── Capacidad para contratar ─────────────────────────
alter table public.consents drop constraint if exists consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in
  ('terminos', 'privacidad', 'autorizacion_datos', 'comunicaciones_comerciales', 'publicidad', 'personalizacion_ia', 'mayoria_edad'));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nm text; ptype text;
begin
  ptype := case when m->>'person_type' = 'juridica' then 'juridica' else 'natural' end;
  nm := coalesce(nullif(trim(m->>'full_name'), ''), split_part(new.email, '@', 1));
  if char_length(nm) < 2 then nm := 'Usuario'; end if;

  insert into public.profiles (id, full_name, phone, city, person_type, document_type, document_number, address, wants_to_sell)
  values (new.id, left(nm, 80), nullif(left(m->>'phone', 30), ''), nullif(left(m->>'city', 80), ''), ptype,
          nullif(m->>'document_type', ''), nullif(trim(m->>'document_number'), ''), nullif(left(m->>'address', 200), ''),
          coalesce((m->>'wants_to_sell')::boolean, false));

  insert into public.user_roles (user_id, role) values (new.id, 'buyer');

  if ptype = 'juridica' then
    insert into public.companies (owner_id, legal_name, nit, legal_rep_name, legal_rep_document_type, legal_rep_document, email, phone, address, city)
    values (new.id, left(m->>'company_name', 160), regexp_replace(coalesce(m->>'nit', ''), '\s', '', 'g'), left(nm, 80),
            nullif(m->>'document_type', ''), nullif(m->>'document_number', ''), nullif(left(new.email, 160), ''),
            nullif(left(m->>'phone', 30), ''), nullif(left(m->>'address', 200), ''), nullif(left(m->>'city', 80), ''));
  end if;

  -- Declaración de mayoría de edad y capacidad legal (evidencia con IP y navegador).
  if coalesce((m->>'adult_declaration')::boolean, false) then
    insert into public.consents (user_id, kind, version, ip, user_agent)
    values (new.id, 'mayoria_edad', coalesce(m->>'adult_version', 'borrador-1'), left(m->>'consent_ip', 64), left(m->>'consent_ua', 300));
  end if;

  if m ? 'terms_version' then
    insert into public.consents (user_id, kind, version, ip, user_agent) values
      (new.id, 'terminos',   m->>'terms_version',   left(m->>'consent_ip', 64), left(m->>'consent_ua', 300)),
      (new.id, 'privacidad', m->>'privacy_version', left(m->>'consent_ip', 64), left(m->>'consent_ua', 300));
    if m ? 'data_auth_version' then
      insert into public.consents (user_id, kind, version, ip, user_agent)
      values (new.id, 'autorizacion_datos', m->>'data_auth_version', left(m->>'consent_ip', 64), left(m->>'consent_ua', 300));
    end if;
    if coalesce((m->>'marketing_comms')::boolean, false) then
      insert into public.consents (user_id, kind, version, ip, user_agent)
      values (new.id, 'comunicaciones_comerciales', coalesce(m->>'data_auth_version', m->>'privacy_version'), left(m->>'consent_ip', 64), left(m->>'consent_ua', 300));
    end if;
    if coalesce((m->>'marketing_ads')::boolean, false) then
      insert into public.consents (user_id, kind, version, ip, user_agent)
      values (new.id, 'publicidad', coalesce(m->>'data_auth_version', m->>'privacy_version'), left(m->>'consent_ip', 64), left(m->>'consent_ua', 300));
    end if;
  end if;
  perform public.audit('user.registered', 'profile', new.id::text, jsonb_build_object('person_type', ptype));
  return new;
end $$;

create or replace function public.has_adult_declaration(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.consents where user_id = p_user and kind = 'mayoria_edad' and granted);
$$;
grant execute on function public.has_adult_declaration(uuid) to authenticated;

-- Cuentas anteriores a esta migración: declaran desde su perfil (sin declaración no pueden pujar).
create or replace function public.declare_adult(p_ip text, p_ua text, p_version text default 'borrador-1') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if public.has_adult_declaration(auth.uid()) then return; end if;
  insert into public.consents (user_id, kind, version, ip, user_agent)
  values (auth.uid(), 'mayoria_edad', left(p_version, 40), left(nullif(trim(p_ip), ''), 64), left(p_ua, 300));
  perform public.audit('user.adult_declaration', 'profile', auth.uid()::text, '{}'::jsonb);
end $$;
revoke execute on function public.declare_adult(text, text, text) from public, anon;
grant execute on function public.declare_adult(text, text, text) to authenticated;

-- Nadie puja ni deja una puja automática sin haber declarado mayoría de edad y capacidad legal.
create or replace function public.require_adult_bid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_adult_declaration(new.bidder_id) then
    raise exception 'Debes declarar que eres mayor de edad y tienes capacidad legal para contratar (en tu perfil) antes de pujar';
  end if;
  return new;
end $$;
create or replace function public.require_adult_autobid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_adult_declaration(new.user_id) then
    raise exception 'Debes declarar que eres mayor de edad y tienes capacidad legal para contratar (en tu perfil) antes de pujar';
  end if;
  return new;
end $$;
create trigger bids_adult_bi before insert on public.bids for each row execute function public.require_adult_bid();
create trigger auto_bids_adult_bi before insert on public.auto_bids for each row execute function public.require_adult_autobid();

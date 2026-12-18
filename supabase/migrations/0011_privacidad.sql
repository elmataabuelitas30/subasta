-- Ingeserve S.A.S · Privacidad y datos personales (Ley 1581 de 2012 y normas que la reglamentan).
--  · Consentimiento de cookies con historial (anónimo o ligado al usuario), por categorías y versiones.
--  · Autorización de datos (obligatoria) separada de la aceptación de términos y de las autorizaciones OPCIONALES
--    (comunicaciones comerciales, publicidad), que nunca vienen premarcadas y se pueden retirar.
--  · Solicitudes del titular (consulta, actualización, corrección, supresión, revocatoria) con respuesta trazable.
--  · Copia de los datos del usuario (export_my_data).
-- Los textos legales son BORRADORES sujetos a revisión de un abogado colombiano.

-- ───────────────────────── Cookies ─────────────────────────
create table public.cookie_consents (
  id              uuid primary key default gen_random_uuid(),
  subject_id      uuid not null,                                  -- identificador aleatorio del navegador (cookie necesaria)
  user_id         uuid references public.profiles(id) on delete set null,
  necessary       boolean not null default true check (necessary),
  preferences     boolean not null default false,
  analytics       boolean not null default false,
  marketing       boolean not null default false,
  action          text not null check (action in ('accept_all', 'reject_optional', 'custom', 'withdraw')),
  cookie_version  text not null,
  privacy_version text not null,
  created_at      timestamptz not null default now()
);
create index cookie_consents_subject_idx on public.cookie_consents (subject_id, created_at desc);
create index cookie_consents_user_idx on public.cookie_consents (user_id, created_at desc);

-- Registro de evidencia: no se modifica ni se borra; solo puede asociarse a un usuario una vez (al iniciar sesión).
create or replace function public.cookie_consents_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'Este registro es inmutable'; end if;
  -- solo puede completarse user_id (null → usuario) o anularse al eliminar la cuenta (usuario → null)
  if (to_jsonb(new) - 'user_id') is distinct from (to_jsonb(old) - 'user_id')
     or (old.user_id is not null and new.user_id is not null) then
    raise exception 'Este registro es inmutable';
  end if;
  return new;
end $$;
create trigger cookie_consents_no_change before update or delete on public.cookie_consents
  for each row execute function public.cookie_consents_guard();

create or replace function public.record_cookie_consent(p_subject uuid, p_preferences boolean, p_analytics boolean, p_marketing boolean,
  p_action text, p_cookie_version text, p_privacy_version text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_subject is null then raise exception 'Identificador inválido'; end if;
  if p_action not in ('accept_all', 'reject_optional', 'custom', 'withdraw') then raise exception 'Acción inválida'; end if;
  -- coherencia: aceptar todas / rechazar opcionales no admiten mezclas
  if p_action = 'accept_all' and not (p_preferences and p_analytics and p_marketing) then raise exception 'Selección incoherente'; end if;
  if p_action = 'reject_optional' and (p_preferences or p_analytics or p_marketing) then raise exception 'Selección incoherente'; end if;
  insert into public.cookie_consents (subject_id, user_id, preferences, analytics, marketing, action, cookie_version, privacy_version)
  values (p_subject, auth.uid(), p_preferences, p_analytics, p_marketing, p_action, left(p_cookie_version, 40), left(p_privacy_version, 40));
end $$;

-- Al iniciar sesión, el historial anónimo del navegador pasa a ser del usuario.
create or replace function public.link_cookie_consents(p_subject uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  update public.cookie_consents set user_id = auth.uid() where subject_id = p_subject and user_id is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- ───────────────────────── Autorizaciones (consents) ─────────────────────────
alter table public.consents drop constraint if exists consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in
  ('terminos', 'privacidad', 'autorizacion_datos', 'comunicaciones_comerciales', 'publicidad'));
alter table public.consents add column granted boolean not null default true;
-- Historial: cada cambio es una fila nueva (otorgada o retirada); el estado vigente es la última.
create or replace function public.consents_immutable() returns trigger
language plpgsql as $$
begin raise exception 'Este registro es inmutable'; end $$;
create trigger consents_no_change before update on public.consents
  for each row execute function public.consents_immutable();

-- Retiro / otorgamiento de autorizaciones OPCIONALES (las obligatorias solo se revocan con una solicitud de supresión).
create or replace function public.set_optional_consent(p_kind text, p_granted boolean, p_version text) returns void
language plpgsql security definer set search_path = public as $$
declare last_state boolean;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if p_kind not in ('comunicaciones_comerciales', 'publicidad') then raise exception 'Esta autorización no es opcional'; end if;
  select granted into last_state from public.consents where user_id = auth.uid() and kind = p_kind order by accepted_at desc, id desc limit 1;
  if coalesce(last_state, false) = p_granted then return; end if;
  insert into public.consents (user_id, kind, version, granted) values (auth.uid(), p_kind, left(p_version, 40), p_granted);
  perform public.audit(case when p_granted then 'consent.granted' else 'consent.withdrawn' end, 'profile', auth.uid()::text, jsonb_build_object('kind', p_kind));
end $$;

-- Registro: añade la autorización de datos (obligatoria, separada) y las opcionales (solo si el usuario las marcó).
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

-- ───────────────────────── Solicitudes del titular ─────────────────────────
create table public.data_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('consulta', 'actualizacion', 'correccion', 'supresion', 'revocatoria')),
  details     text not null check (char_length(details) between 5 and 2000),
  status      text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'rejected')),
  response    text,
  handled_by  uuid,
  handled_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index data_requests_user_idx on public.data_requests (user_id, created_at desc);
create index data_requests_status_idx on public.data_requests (status, created_at);

create or replace function public.create_data_request(p_kind text, p_details text) returns uuid
language plpgsql security definer set search_path = public as $$
declare id uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if (select count(*) from public.data_requests where user_id = auth.uid() and status in ('open', 'in_progress')) >= 5 then
    raise exception 'Ya tienes varias solicitudes en trámite; espera su respuesta';
  end if;
  insert into public.data_requests (user_id, kind, details) values (auth.uid(), p_kind, trim(p_details)) returning data_requests.id into id;
  perform public.audit('privacy.request', 'data_request', id::text, jsonb_build_object('kind', p_kind));
  return id;
end $$;

create or replace function public.resolve_data_request(p_id uuid, p_status text, p_response text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.data_requests;
begin
  if not public.is_admin() then raise exception 'Sin permiso'; end if;
  if p_status not in ('in_progress', 'resolved', 'rejected') then raise exception 'Estado inválido'; end if;
  if p_status in ('resolved', 'rejected') and char_length(coalesce(trim(p_response), '')) < 5 then
    raise exception 'Escribe la respuesta para el titular';
  end if;
  update public.data_requests set status = p_status, response = nullif(trim(p_response), ''), handled_by = auth.uid(), handled_at = now()
    where id = p_id returning * into r;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  perform public.audit('privacy.request_' || p_status, 'data_request', p_id::text, jsonb_build_object('kind', r.kind));
  perform public.notify(r.user_id, 'privacy', 'Respuesta a tu solicitud de datos', 'Tu solicitud de ' || r.kind || ' cambió a: ' || p_status || '.', null);
end $$;

-- ───────────────────────── Copia de los datos del titular ─────────────────────────
create or replace function public.export_my_data() returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); out jsonb;
begin
  if u is null then raise exception 'Inicia sesión'; end if;
  select jsonb_build_object(
    'generado_en', now(),
    'aviso', 'Copia de los datos personales asociados a tu cuenta. Los documentos de verificación se listan por nombre; los archivos están en almacenamiento privado.',
    'perfil', (select to_jsonb(p) - 'suspended' from public.profiles p where p.id = u),
    'empresa', (select to_jsonb(c) from public.companies c where c.owner_id = u),
    'roles', (select coalesce(jsonb_agg(role), '[]') from public.user_roles where user_id = u),
    'autorizaciones', (select coalesce(jsonb_agg(jsonb_build_object('tipo', kind, 'version', version, 'otorgada', granted, 'fecha', accepted_at) order by accepted_at), '[]') from public.consents where user_id = u),
    'cookies', (select coalesce(jsonb_agg(jsonb_build_object('accion', action, 'preferencias', preferences, 'analiticas', analytics, 'marketing', marketing,
                'version_cookies', cookie_version, 'version_privacidad', privacy_version, 'fecha', created_at) order by created_at), '[]') from public.cookie_consents where user_id = u),
    'solicitudes', (select coalesce(jsonb_agg(jsonb_build_object('tipo', kind, 'detalle', details, 'estado', status, 'respuesta', response, 'fecha', created_at) order by created_at), '[]') from public.data_requests where user_id = u),
    'documentos_verificacion', (select coalesce(jsonb_agg(jsonb_build_object('tipo', kind, 'archivo', file_name, 'estado', status, 'fecha', created_at)), '[]') from public.user_documents where user_id = u),
    'pujas', (select coalesce(jsonb_agg(jsonb_build_object('subasta', auction_id, 'valor', amount, 'fecha', created_at) order by created_at), '[]') from public.bids where bidder_id = u),
    'subastas_publicadas', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'titulo', title, 'estado', status, 'fecha', created_at)), '[]') from public.auctions where seller_id = u),
    'operaciones', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'estado', status, 'valor', price, 'fecha', created_at)), '[]') from public.orders where buyer_id = u or seller_id = u)
  ) into out;
  perform public.audit('privacy.export', 'profile', u::text, '{}'::jsonb);
  return out;
end $$;

-- ───────────────────────── Permisos (RLS) ─────────────────────────
alter table public.cookie_consents enable row level security;
alter table public.data_requests enable row level security;
create policy cookie_consents_select on public.cookie_consents for select using (user_id = auth.uid() or public.is_admin() or public.has_role('auditor'));
create policy data_requests_select on public.data_requests for select using (user_id = auth.uid() or public.is_admin());

revoke all on public.cookie_consents, public.data_requests from anon, authenticated;
grant select on public.cookie_consents, public.data_requests to authenticated;
grant all on public.cookie_consents, public.data_requests to service_role;

revoke execute on function public.record_cookie_consent(uuid, boolean, boolean, boolean, text, text, text), public.link_cookie_consents(uuid),
  public.set_optional_consent(text, boolean, text), public.create_data_request(text, text), public.resolve_data_request(uuid, text, text),
  public.export_my_data() from public;
grant execute on function public.record_cookie_consent(uuid, boolean, boolean, boolean, text, text, text) to anon, authenticated;
grant execute on function public.link_cookie_consents(uuid), public.set_optional_consent(text, boolean, text),
  public.create_data_request(text, text), public.resolve_data_request(uuid, text, text), public.export_my_data() to authenticated;

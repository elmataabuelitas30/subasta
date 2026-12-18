-- Ingeserve S.A.S · Fase 1: identidad, roles, verificación (KYC), datos de empresa, consentimientos y auditoría.
-- Se apoya en 0001_core.sql. No borra nada de lo existente.

-- ───────────────────────── Perfiles: datos de identificación ─────────────────────────
alter table public.profiles
  add column person_type          text not null default 'natural' check (person_type in ('natural', 'juridica')),
  add column document_type        text check (document_type is null or document_type in ('CC', 'CE', 'PA', 'PPT', 'NIT')),
  add column document_number      text check (document_number is null or char_length(document_number) between 4 and 20),
  add column address              text check (address is null or char_length(address) <= 200),
  add column wants_to_sell        boolean not null default false,
  add column verification_status  text not null default 'unverified' check (verification_status in ('unverified', 'pending', 'approved', 'rejected')),
  add column verification_notes   text;
create unique index profiles_document_uidx on public.profiles (document_type, document_number) where document_number is not null;

-- Persona jurídica: datos de la empresa (el perfil guarda al representante legal).
create table public.companies (
  id                       uuid primary key default gen_random_uuid(),
  owner_id                 uuid not null unique references public.profiles(id) on delete cascade,
  legal_name               text not null check (char_length(legal_name) between 2 and 160),
  nit                      text not null check (char_length(nit) between 5 and 20),
  legal_rep_name           text not null,
  legal_rep_document_type  text,
  legal_rep_document       text,
  email                    text,
  phone                    text,
  address                  text,
  city                     text,
  created_at               timestamptz not null default now()
);
create unique index companies_nit_uidx on public.companies (nit);

-- ───────────────────────── Roles ─────────────────────────
create table public.user_roles (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role        text not null check (role in ('admin_general', 'admin_comercial', 'seller', 'buyer', 'inspector', 'auditor', 'operations')),
  granted_by  uuid,
  created_at  timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.has_role(p_role text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
    where ur.user_id = auth.uid() and ur.role = p_role and not p.suspended);
$$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and not suspended)
      or public.has_role('admin_general');
$$;

-- "Admin" = administrador general o comercial (compatible con las políticas de la fase 0).
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or public.has_role('admin_comercial');
$$;

-- ───────────────────────── Documentos de verificación ─────────────────────────
create table public.user_documents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  kind         text not null check (kind in ('documento_identidad', 'rut', 'camara_comercio', 'certificacion_bancaria', 'documento_representante', 'otro')),
  storage_path text not null,
  file_name    text not null,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_notes text,
  reviewer_id  uuid,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index user_documents_user_idx on public.user_documents (user_id);

-- ───────────────────────── Consentimientos (Ley 1581 de 2012) ─────────────────────────
create table public.consents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  kind         text not null check (kind in ('terminos', 'privacidad')),
  version      text not null,
  accepted_at  timestamptz not null default now(),
  ip           text,
  user_agent   text
);
create index consents_user_idx on public.consents (user_id);

-- ───────────────────────── Datos de la empresa (editables solo por admin) ─────────────────────────
-- Ningún dato corporativo, bancario o tributario viene precargado: lo diligencia el administrador.
create table public.platform_settings (
  id                    int primary key default 1 check (id = 1),
  legal_name            text default 'INGESERVE S.A.S.',
  nit                   text,
  address               text,
  city                  text default 'Bogotá D.C.',
  email                 text,
  phone                 text,
  legal_representative  text,
  bank_entity           text,
  bank_account_type     text,
  bank_account_number   text,
  bank_holder           text default 'INGESERVE S.A.S.',
  bank_holder_nit       text,
  updated_at            timestamptz not null default now(),
  updated_by            uuid
);
insert into public.platform_settings (id) values (1);

create view public.company_public with (security_invoker = false) as
  select legal_name, nit, address, city, email, phone from public.platform_settings where id = 1;

-- ───────────────────────── Auditoría (inmutable y encadenada con hash) ─────────────────────────
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text not null,
  entity      text not null,
  entity_id   text,
  details     jsonb not null default '{}'::jsonb,
  prev_hash   text,
  row_hash    text not null,
  created_at  timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);

create or replace function public.audit_logs_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'El registro de auditoría es inmutable';
end $$;
create trigger audit_logs_no_change before update or delete on public.audit_logs
  for each row execute function public.audit_logs_immutable();

create or replace function public.audit_hash(p_prev text, p_action text, p_entity text, p_entity_id text,
                                             p_details jsonb, p_actor uuid, p_ts timestamptz) returns text
language sql immutable as $$
  select encode(sha256(convert_to(
    coalesce(p_prev, '') || '|' || p_action || '|' || p_entity || '|' || coalesce(p_entity_id, '') || '|' ||
    p_details::text || '|' || coalesce(p_actor::text, '') || '|' ||
    to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), 'UTF8')), 'hex');
$$;

create or replace function public.audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare prev text; ts timestamptz := clock_timestamp(); actor uuid := auth.uid();
begin
  perform pg_advisory_xact_lock(7001);
  select row_hash into prev from public.audit_logs order by id desc limit 1;
  insert into public.audit_logs (actor_id, action, entity, entity_id, details, prev_hash, row_hash, created_at)
  values (actor, p_action, p_entity, p_entity_id, p_details, prev,
          public.audit_hash(prev, p_action, p_entity, p_entity_id, p_details, actor, ts), ts);
end $$;

-- Devuelve el id del primer registro alterado, o null si la cadena es íntegra.
create or replace function public.verify_audit_chain() returns bigint
language plpgsql stable security definer set search_path = public as $$
declare r record; prev text := null;
begin
  if not (public.is_super_admin() or public.has_role('auditor')) then raise exception 'Sin permiso'; end if;
  for r in select * from public.audit_logs order by id loop
    if r.prev_hash is distinct from prev
       or r.row_hash <> public.audit_hash(r.prev_hash, r.action, r.entity, r.entity_id, r.details, r.actor_id, r.created_at) then
      return r.id;
    end if;
    prev := r.row_hash;
  end loop;
  return null;
end $$;

-- ───────────────────────── Registro: perfil, rol y empresa ─────────────────────────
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
  end if;
  perform public.audit('user.registered', 'profile', new.id::text, jsonb_build_object('person_type', ptype));
  return new;
end $$;

-- ───────────────────────── Guardas de perfil ─────────────────────────
create or replace function public.guard_profile_update() returns trigger
language plpgsql set search_path = public as $$
declare needed text[]; have text[];
begin
  if current_user in ('authenticated', 'anon') then
    if new.id <> old.id then raise exception 'No tienes permiso para cambiar ese campo'; end if;
    if new.role <> old.role and not public.is_super_admin() then raise exception 'No tienes permiso para cambiar ese campo'; end if;
    if new.suspended <> old.suspended and not public.is_admin() then raise exception 'No tienes permiso para cambiar ese campo'; end if;
    if new.verification_notes is distinct from old.verification_notes and not public.is_admin() then
      raise exception 'No tienes permiso para cambiar ese campo';
    end if;
    if not public.is_admin() then
      if old.verification_status in ('pending', 'approved')
         and (new.document_type is distinct from old.document_type or new.document_number is distinct from old.document_number
              or new.person_type <> old.person_type) then
        raise exception 'No puedes cambiar tu identificación una vez enviada a verificación';
      end if;
      if new.verification_status <> old.verification_status then
        if not (new.verification_status = 'pending' and old.verification_status in ('unverified', 'rejected')) then
          raise exception 'Solo un administrador puede cambiar el estado de verificación';
        end if;
        needed := case when new.person_type = 'juridica'
          then array['rut', 'camara_comercio', 'certificacion_bancaria', 'documento_representante']
          else array['documento_identidad'] end;
        select coalesce(array_agg(distinct kind), '{}') into have from public.user_documents where user_id = new.id and status <> 'rejected';
        if not (needed <@ have) then
          raise exception 'Faltan documentos obligatorios para la verificación';
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;

create or replace function public.profile_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.verification_status <> old.verification_status then
    perform public.audit('verification.' || new.verification_status, 'profile', new.id::text,
      jsonb_build_object('from', old.verification_status, 'notes', new.verification_notes));
    if new.verification_status = 'approved' and new.wants_to_sell then
      insert into public.user_roles (user_id, role, granted_by) values (new.id, 'seller', auth.uid()) on conflict do nothing;
    end if;
  end if;
  if new.role <> old.role then
    perform public.audit('profile.role_changed', 'profile', new.id::text, jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  if new.suspended <> old.suspended then
    perform public.audit(case when new.suspended then 'user.suspended' else 'user.reactivated' end, 'profile', new.id::text, '{}');
  end if;
  return new;
end $$;
create trigger profiles_after_update after update on public.profiles
  for each row execute function public.profile_after_update();

-- ───────────────────────── Triggers de documentos, roles y ajustes ─────────────────────────
create or replace function public.user_documents_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' and current_user in ('authenticated', 'anon') then
    new.status := 'pending'; new.reviewer_id := null; new.reviewed_at := null; new.review_notes := null;
    if new.storage_path not like new.user_id::text || '/%' then raise exception 'Ruta de archivo no válida'; end if;
  end if;
  if tg_op = 'UPDATE' and new.status <> old.status then
    new.reviewer_id := auth.uid(); new.reviewed_at := now();
  end if;
  return new;
end $$;
create trigger user_documents_bi before insert or update on public.user_documents
  for each row execute function public.user_documents_guard();

create or replace function public.user_documents_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.audit('document.uploaded', 'user_document', new.id::text, jsonb_build_object('kind', new.kind, 'user', new.user_id));
  elsif new.status <> old.status then
    perform public.audit('document.' || new.status, 'user_document', new.id::text, jsonb_build_object('kind', new.kind, 'user', new.user_id));
  end if;
  return new;
end $$;
create trigger user_documents_ai after insert or update on public.user_documents
  for each row execute function public.user_documents_audit();

create or replace function public.user_roles_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.audit('role.granted', 'user_role', new.user_id::text, jsonb_build_object('role', new.role));
    return new;
  end if;
  perform public.audit('role.revoked', 'user_role', old.user_id::text, jsonb_build_object('role', old.role));
  return old;
end $$;
create trigger user_roles_audit_t after insert or delete on public.user_roles
  for each row execute function public.user_roles_audit();

create or replace function public.platform_settings_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare changed text[];
begin
  select coalesce(array_agg(n.key), '{}') into changed
  from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value and n.key not in ('updated_at', 'updated_by');
  new.updated_at := now(); new.updated_by := auth.uid();
  perform public.audit('settings.updated', 'platform_settings', '1', jsonb_build_object('fields', changed));
  return new;
end $$;
create trigger platform_settings_bu before update on public.platform_settings
  for each row execute function public.platform_settings_audit();

-- ───────────────────────── Publicar requiere rol de vendedor verificado ─────────────────────────
drop policy auctions_insert on public.auctions;
create policy auctions_insert on public.auctions for insert
  with check (seller_id = auth.uid() and public.is_active_user() and (public.has_role('seller') or public.is_admin()));

-- ───────────────────────── RLS de las tablas nuevas ─────────────────────────
alter table public.companies         enable row level security;
alter table public.user_roles        enable row level security;
alter table public.user_documents    enable row level security;
alter table public.consents          enable row level security;
alter table public.platform_settings enable row level security;
alter table public.audit_logs        enable row level security;

create policy companies_select on public.companies for select using (owner_id = auth.uid() or public.is_admin());
create policy companies_update on public.companies for update using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

create policy roles_select on public.user_roles for select using (user_id = auth.uid() or public.is_admin());
create policy roles_insert on public.user_roles for insert with check (public.is_super_admin());
create policy roles_delete on public.user_roles for delete using (public.is_super_admin());

create policy docs_select on public.user_documents for select using (user_id = auth.uid() or public.is_admin());
create policy docs_insert on public.user_documents for insert with check (user_id = auth.uid() and public.is_active_user());
create policy docs_update on public.user_documents for update using (public.is_admin()) with check (public.is_admin());
create policy docs_delete on public.user_documents for delete using (user_id = auth.uid() and status = 'pending');

create policy consents_select on public.consents for select using (user_id = auth.uid() or public.is_admin());

create policy settings_select on public.platform_settings for select using (public.is_admin());
create policy settings_update on public.platform_settings for update using (public.is_super_admin()) with check (public.is_super_admin());

create policy audit_select on public.audit_logs for select using (public.is_super_admin() or public.has_role('auditor'));

-- ───────────────────────── Permisos ─────────────────────────
grant select, update on public.companies to authenticated;
grant select, insert, delete on public.user_roles to authenticated;
grant select, insert, update, delete on public.user_documents to authenticated;
grant select on public.consents to authenticated;
grant select, update on public.platform_settings to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.company_public to anon, authenticated;
grant all on public.companies, public.user_roles, public.user_documents, public.consents, public.platform_settings, public.audit_logs to service_role;
grant execute on function public.has_role(text), public.is_super_admin() to anon, authenticated;
grant execute on function public.verify_audit_chain() to authenticated;

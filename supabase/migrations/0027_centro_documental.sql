-- Ingeserve S.A.S · Fase 2 legal: centro documental editable, versiones inmutables y aceptaciones con huella SHA-256.
--  · Un documento (legal_documents) tiene versiones (legal_document_versions): borrador → publicada → retirada.
--  · Una versión publicada NO se puede modificar: para cambiar algo se crea una versión nueva.
--  · Cada aceptación (legal_acceptances) guarda la versión exacta, la huella del contenido, la fecha, la IP y el navegador.
--  · Método de aceptación: solo «clic» se acepta hoy. «Firma electrónica» y «firma digital certificada» existen como valores
--    para el futuro, pero el sistema NO las asigna (un clic no equivale a una firma digital certificada).
--  · Solo administradores generales editan y publican. Esta fase no regula pagos ni datos bancarios.
-- Los textos son borradores sujetos a revisión de un abogado colombiano.

create table public.legal_documents (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  title               text not null check (char_length(title) between 3 and 160),
  kind                text not null default 'otro' check (kind in (
    'terminos', 'privacidad', 'autorizacion_datos', 'cookies', 'ia', 'seguridad', 'subastas', 'compraventa',
    'vendedor', 'comprador', 'propiedad_intelectual', 'pagos', 'otro')),
  audience            text not null default 'all' check (audience in ('all', 'buyer', 'seller')),
  requires_acceptance boolean not null default false,
  current_version_id  uuid,
  created_by          uuid,
  created_at          timestamptz not null default now()
);

create table public.legal_document_versions (
  id              uuid primary key default gen_random_uuid(),
  document_id     uuid not null references public.legal_documents(id) on delete cascade,
  version         int not null,
  label           text not null default 'borrador' check (char_length(label) between 1 and 40),
  title           text not null check (char_length(title) between 3 and 160),
  body            jsonb not null default '[]'::jsonb,       -- bloques: {t:'heading'|'p'|'bullets', text|items}
  status          text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  body_sha256     text check (body_sha256 is null or body_sha256 ~ '^[0-9a-f]{64}$'),
  reviewed_by     text check (reviewed_by is null or char_length(reviewed_by) between 3 and 160),  -- quién declara la revisión jurídica
  reviewed_on     date,
  created_by      uuid,
  created_at      timestamptz not null default now(),
  published_by    uuid,
  published_at    timestamptz,
  retired_at      timestamptz,
  unique (document_id, version)
);
create index legal_versions_doc_idx on public.legal_document_versions (document_id, version desc);
alter table public.legal_documents add constraint legal_documents_current_fk
  foreign key (current_version_id) references public.legal_document_versions(id) on delete set null;

create table public.legal_acceptances (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  document_id   uuid not null references public.legal_documents(id),
  version_id    uuid not null references public.legal_document_versions(id),
  method        text not null default 'click' check (method in ('click', 'electronic_signature', 'certified_digital_signature')),
  auth_method   text not null default 'sesion_autenticada',
  body_sha256   text not null check (body_sha256 ~ '^[0-9a-f]{64}$'),
  related_entity text,                                     -- p. ej. 'auction', 'order' (operación a la que se asocia)
  related_id    text,
  accepted_at   timestamptz not null default now(),
  ip            text,
  user_agent    text
);
create unique index legal_acceptances_uidx on public.legal_acceptances (user_id, version_id, coalesce(related_entity, ''), coalesce(related_id, ''));
create index legal_acceptances_doc_idx on public.legal_acceptances (document_id, accepted_at desc);

-- ───────────────────────── Huella e integridad ─────────────────────────
create or replace function public._legal_body_hash(p_title text, p_label text, p_body jsonb) returns text
language sql immutable as $$
  select encode(sha256(convert_to(jsonb_build_object('title', p_title, 'label', p_label, 'body', p_body)::text, 'UTF8')), 'hex')
$$;

-- Contenido válido: lista de bloques conocidos y de tamaño razonable.
create or replace function public._legal_body_valid(p jsonb) returns boolean
language plpgsql immutable as $$
declare b jsonb;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 400 then return false; end if;
  for b in select * from jsonb_array_elements(p) loop
    if b->>'t' in ('heading', 'p') then
      if jsonb_typeof(b->'text') <> 'string' or char_length(b->>'text') > 6000 then return false; end if;
    elsif b->>'t' = 'bullets' then
      if jsonb_typeof(b->'items') <> 'array' or jsonb_array_length(b->'items') > 60 then return false; end if;
    else return false; end if;
  end loop;
  return true;
end $$;

-- Una versión publicada o retirada no se modifica nunca; solo puede pasar de publicada a retirada.
create or replace function public.legal_versions_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'Una versión publicada no se puede borrar'; end if;
    return old;
  end if;
  if old.status <> 'draft' then
    if new.status = 'retired' and old.status = 'published'
       and (to_jsonb(new) - 'status' - 'retired_at') = (to_jsonb(old) - 'status' - 'retired_at') then
      return new;
    end if;
    raise exception 'Una versión publicada no se puede modificar: crea una versión nueva';
  end if;
  return new;
end $$;
create trigger legal_versions_guard_t before update or delete on public.legal_document_versions
  for each row execute function public.legal_versions_guard();

create or replace function public.legal_acceptances_immutable() returns trigger
language plpgsql as $$
begin raise exception 'Las aceptaciones son inmutables'; end $$;
create trigger legal_acceptances_no_change before update or delete on public.legal_acceptances
  for each row execute function public.legal_acceptances_immutable();

-- ───────────────────────── Permisos (RLS) ─────────────────────────
alter table public.legal_documents enable row level security;
alter table public.legal_document_versions enable row level security;
alter table public.legal_acceptances enable row level security;

create policy legal_docs_read on public.legal_documents for select using (true);
create policy legal_versions_read on public.legal_document_versions for select
  using (status in ('published', 'retired') or public.is_super_admin());
create policy legal_acceptances_read on public.legal_acceptances for select
  using (user_id = auth.uid() or public.is_super_admin() or public.has_role('auditor'));

revoke all on public.legal_documents, public.legal_document_versions, public.legal_acceptances from anon, authenticated;
grant select on public.legal_documents to anon, authenticated;
grant select on public.legal_document_versions to anon, authenticated;
grant select on public.legal_acceptances to authenticated;

-- ───────────────────────── Operaciones (solo por funciones) ─────────────────────────
create or replace function public.legal_create_document(p_slug text, p_title text, p_kind text, p_audience text, p_requires boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare d uuid;
begin
  if not public.is_super_admin() then raise exception 'Solo un administrador general puede gestionar documentos legales'; end if;
  insert into public.legal_documents (slug, title, kind, audience, requires_acceptance, created_by)
  values (lower(trim(p_slug)), trim(p_title), p_kind, p_audience, coalesce(p_requires, false), auth.uid()) returning id into d;
  perform public.audit('legal.document_created', 'legal_document', d::text, jsonb_build_object('slug', p_slug, 'kind', p_kind));
  return d;
end $$;

-- Crea el borrador siguiente o actualiza el borrador abierto (solo uno a la vez por documento).
create or replace function public.legal_save_draft(p_doc uuid, p_title text, p_label text, p_body jsonb, p_reviewed_by text, p_reviewed_on date) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; n int;
begin
  if not public.is_super_admin() then raise exception 'Solo un administrador general puede gestionar documentos legales'; end if;
  if not exists (select 1 from public.legal_documents where id = p_doc) then raise exception 'El documento no existe'; end if;
  if not public._legal_body_valid(p_body) then raise exception 'El contenido del documento no es válido'; end if;
  select id into v from public.legal_document_versions where document_id = p_doc and status = 'draft';
  if v is null then
    select coalesce(max(version), 0) + 1 into n from public.legal_document_versions where document_id = p_doc;
    insert into public.legal_document_versions (document_id, version, label, title, body, reviewed_by, reviewed_on, created_by)
    values (p_doc, n, coalesce(nullif(trim(p_label), ''), 'borrador'), trim(p_title), p_body, nullif(trim(p_reviewed_by), ''), p_reviewed_on, auth.uid())
    returning id into v;
  else
    update public.legal_document_versions set label = coalesce(nullif(trim(p_label), ''), 'borrador'), title = trim(p_title), body = p_body,
      reviewed_by = nullif(trim(p_reviewed_by), ''), reviewed_on = p_reviewed_on where id = v;
  end if;
  return v;
end $$;

-- Publica el borrador: calcula la huella, retira la versión anterior y deja esta como vigente. No hay vuelta atrás.
create or replace function public.legal_publish(p_version uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ver public.legal_document_versions;
begin
  if not public.is_super_admin() then raise exception 'Solo un administrador general puede gestionar documentos legales'; end if;
  select * into ver from public.legal_document_versions where id = p_version for update;
  if ver.id is null then raise exception 'La versión no existe'; end if;
  if ver.status <> 'draft' then raise exception 'Solo se puede publicar un borrador'; end if;
  if jsonb_array_length(ver.body) = 0 then raise exception 'El documento no tiene contenido'; end if;
  update public.legal_document_versions set status = 'retired', retired_at = now()
    where document_id = ver.document_id and status = 'published';
  update public.legal_document_versions set status = 'published', published_at = now(), published_by = auth.uid(),
    body_sha256 = public._legal_body_hash(ver.title, ver.label, ver.body) where id = p_version;
  update public.legal_documents set current_version_id = p_version, title = ver.title where id = ver.document_id;
  perform public.audit('legal.version_published', 'legal_document', ver.document_id::text,
    jsonb_build_object('version', ver.version, 'label', ver.label, 'reviewed_by', ver.reviewed_by));
end $$;

create or replace function public.legal_discard_draft(p_version uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'Solo un administrador general puede gestionar documentos legales'; end if;
  delete from public.legal_document_versions where id = p_version and status = 'draft';
end $$;

create or replace function public.legal_verify_version(p_version uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select body_sha256 is not null and body_sha256 = public._legal_body_hash(title, label, body)
  from public.legal_document_versions where id = p_version and status in ('published', 'retired');
$$;

-- Aceptación del usuario autenticado. Solo versiones publicadas y vigentes. Solo «clic» (ver cabecera).
create or replace function public.accept_legal_document(p_version uuid, p_ip text, p_ua text, p_entity text default null, p_ref text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare ver public.legal_document_versions; acc uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  select * into ver from public.legal_document_versions where id = p_version;
  if ver.id is null or ver.status <> 'published' then raise exception 'Esa versión del documento no está vigente'; end if;
  if ver.body_sha256 is distinct from public._legal_body_hash(ver.title, ver.label, ver.body) then
    raise exception 'La integridad del documento no se pudo verificar';
  end if;
  insert into public.legal_acceptances (user_id, document_id, version_id, method, body_sha256, related_entity, related_id, ip, user_agent)
  values (auth.uid(), ver.document_id, ver.id, 'click', ver.body_sha256, left(p_entity, 40), left(p_ref, 80),
          left(nullif(trim(p_ip), ''), 64), left(p_ua, 300))
  on conflict do nothing returning legal_acceptances.id into acc;
  if acc is not null then
    perform public.audit('legal.accepted', 'legal_document', ver.document_id::text, jsonb_build_object('version', ver.version, 'method', 'click'));
  end if;
  return acc;
end $$;

revoke execute on function public.legal_create_document(text, text, text, text, boolean), public.legal_save_draft(uuid, text, text, jsonb, text, date),
  public.legal_publish(uuid), public.legal_discard_draft(uuid), public.accept_legal_document(uuid, text, text, text, text) from public, anon;
grant execute on function public.legal_create_document(text, text, text, text, boolean), public.legal_save_draft(uuid, text, text, jsonb, text, date),
  public.legal_publish(uuid), public.legal_discard_draft(uuid), public.accept_legal_document(uuid, text, text, text, text) to authenticated;
grant execute on function public.legal_verify_version(uuid) to anon, authenticated;

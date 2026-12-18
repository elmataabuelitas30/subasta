-- Ingeserve S.A.S · Fase 2: categorías industriales, activos con ficha técnica, documentos de propiedad e inspecciones.
-- Se apoya en 0001 y 0003. Nada de lo que ya funcionaba se borra.

-- ───────────────────────── Categorías industriales ─────────────────────────
alter table public.categories
  add column active boolean not null default true,
  add column specs  jsonb   not null default '[]'::jsonb check (jsonb_typeof(specs) = 'array');

-- Las categorías genéricas de la demo quedan inactivas (no se borran: pueden tener subastas).
update public.categories set active = false;

insert into public.categories (slug, name, sort, active, specs) values
  ('maquinaria-pesada', 'Maquinaria pesada (excavadoras, cargadores, retroexcavadoras)', 1, true, '[
     {"key":"hours","label":"Horas de uso","type":"number","unit":"h"},
     {"key":"weight","label":"Peso operativo","type":"number","unit":"kg"},
     {"key":"power","label":"Potencia del motor","type":"number","unit":"hp"},
     {"key":"fuel","label":"Combustible","type":"text"}]'),
  ('vehiculos-carga', 'Vehículos de carga y transporte', 2, true, '[
     {"key":"plate","label":"Placa","type":"text"},
     {"key":"km","label":"Kilometraje","type":"number","unit":"km"},
     {"key":"capacity","label":"Capacidad de carga","type":"number","unit":"t"},
     {"key":"fuel","label":"Combustible","type":"text"}]'),
  ('generacion-energia', 'Generadores y equipos de energía', 3, true, '[
     {"key":"kva","label":"Potencia","type":"number","unit":"kVA"},
     {"key":"hours","label":"Horas de uso","type":"number","unit":"h"},
     {"key":"voltage","label":"Voltaje","type":"text"},
     {"key":"fuel","label":"Combustible","type":"text"}]'),
  ('equipos-industriales', 'Equipos y maquinaria industrial', 4, true, '[
     {"key":"power","label":"Potencia","type":"number","unit":"kW"},
     {"key":"hours","label":"Horas de uso","type":"number","unit":"h"},
     {"key":"voltage","label":"Voltaje","type":"text"},
     {"key":"capacity","label":"Capacidad","type":"text"}]'),
  ('equipos-construccion', 'Equipos de construcción (compactadores, mezcladoras, andamios)', 5, true, '[
     {"key":"hours","label":"Horas de uso","type":"number","unit":"h"},
     {"key":"weight","label":"Peso","type":"number","unit":"kg"},
     {"key":"power","label":"Potencia","type":"text"}]'),
  ('herramientas-taller', 'Herramientas y equipos de taller', 6, true, '[
     {"key":"type","label":"Tipo de equipo","type":"text"},
     {"key":"power","label":"Potencia","type":"text"}]'),
  ('otros-activos', 'Otros activos', 99, true, '[]')
on conflict (slug) do update set name = excluded.name, sort = excluded.sort, active = true, specs = excluded.specs;

-- ───────────────────────── Ajuste de plataforma ─────────────────────────
-- Si está activo, solo se puede subastar un activo aprobado (con evidencia). Por defecto: sí.
alter table public.platform_settings add column require_asset_for_auction boolean not null default true;

-- ───────────────────────── Activos ─────────────────────────
create table public.assets (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references public.profiles(id) on delete cascade,
  category            text not null references public.categories(slug),
  title               text not null check (char_length(title) between 4 and 120),
  description         text not null check (char_length(description) between 10 and 5000),
  brand               text check (brand is null or char_length(brand) <= 80),
  model               text check (model is null or char_length(model) <= 80),
  year                int  check (year is null or year between 1950 and 2100),
  serial_number       text check (serial_number is null or char_length(serial_number) between 2 and 80),
  condition           text not null check (condition in ('nuevo', 'usado_excelente', 'usado_bueno', 'usado_regular', 'para_repuestos')),
  location_city       text not null check (char_length(location_city) between 2 and 80),
  location_detail     text check (location_detail is null or char_length(location_detail) <= 200),
  specs               jsonb not null default '{}'::jsonb check (jsonb_typeof(specs) = 'object'),
  images              text[] not null default '{}' check (cardinality(images) <= 10),
  status              text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected')),
  inspection_required boolean not null default false,
  review_notes        text,
  reviewer_id         uuid,
  reviewed_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index assets_owner_idx on public.assets (owner_id, created_at desc);
create index assets_status_idx on public.assets (status);
-- Un mismo equipo (número de serie) no puede estar en revisión/aprobado dos veces: antifraude.
create unique index assets_serial_uidx on public.assets (lower(serial_number))
  where serial_number is not null and status in ('submitted', 'approved');

create table public.asset_documents (
  id           uuid primary key default gen_random_uuid(),
  asset_id     uuid not null references public.assets(id) on delete cascade,
  kind         text not null check (kind in ('propiedad', 'factura', 'manual', 'certificado', 'otro')),
  storage_path text not null,
  file_name    text not null,
  created_at   timestamptz not null default now()
);
create index asset_documents_asset_idx on public.asset_documents (asset_id);

create table public.inspections (
  id            uuid primary key default gen_random_uuid(),
  asset_id      uuid not null references public.assets(id) on delete cascade,
  inspector_id  uuid references public.profiles(id),
  requested_by  uuid references public.profiles(id),
  status        text not null default 'requested' check (status in ('requested', 'assigned', 'completed', 'cancelled')),
  scheduled_at  timestamptz,
  completed_at  timestamptz,
  result        text check (result in ('apto', 'apto_con_observaciones', 'no_apto')),
  checklist     jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  observations  text check (observations is null or char_length(observations) <= 5000),
  report_path   text,
  report_sha256 text check (report_sha256 is null or report_sha256 ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now()
);
create index inspections_asset_idx on public.inspections (asset_id);
create index inspections_inspector_idx on public.inspections (inspector_id, status);
create unique index inspections_one_open_uidx on public.inspections (asset_id) where status in ('requested', 'assigned');

alter table public.auctions add column asset_id uuid references public.assets(id);
create index auctions_asset_idx on public.auctions (asset_id);

-- ───────────────────────── Reglas de activos ─────────────────────────
create or replace function public.assets_guard() returns trigger
language plpgsql set search_path = public as $$
declare
  as_admin boolean;
  docs int;
  review_cols text[] := array['status', 'review_notes', 'reviewer_id', 'reviewed_at', 'inspection_required', 'updated_at'];
begin
  if tg_op = 'INSERT' then
    if current_user in ('authenticated', 'anon') then
      new.status := 'draft'; new.review_notes := null; new.reviewer_id := null;
      new.reviewed_at := null; new.inspection_required := false;
    end if;
    return new;
  end if;

  new.updated_at := now();
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if new.id <> old.id or new.owner_id <> old.owner_id then raise exception 'No puedes cambiar el propietario del activo'; end if;
  as_admin := public.is_admin() and old.owner_id <> auth.uid();

  if as_admin then
    if (to_jsonb(new) - review_cols) is distinct from (to_jsonb(old) - review_cols) then
      raise exception 'Los administradores solo pueden revisar el activo, no editarlo';
    end if;
    if new.inspection_required <> old.inspection_required and old.status <> 'submitted' then
      raise exception 'Solo puedes exigir inspección mientras el activo está en revisión';
    end if;
    if new.status <> old.status then
      if old.status <> 'submitted' or new.status not in ('approved', 'rejected') then
        raise exception 'Solo se puede aprobar o rechazar un activo enviado a revisión';
      end if;
      if new.status = 'rejected' and char_length(coalesce(trim(new.review_notes), '')) < 5 then
        raise exception 'Indica el motivo del rechazo';
      end if;
      if new.status = 'approved' and new.inspection_required and not exists (
        select 1 from public.inspections i where i.asset_id = new.id and i.status = 'completed'
          and i.result in ('apto', 'apto_con_observaciones')) then
        raise exception 'Este activo exige una inspección aprobada antes de aprobarlo';
      end if;
      new.reviewer_id := auth.uid(); new.reviewed_at := now();
    end if;
    return new;
  end if;

  -- Propietario
  if old.status in ('submitted', 'approved') then
    raise exception 'No puedes modificar un activo que está en revisión o ya fue aprobado';
  end if;
  if new.review_notes is distinct from old.review_notes or new.reviewer_id is distinct from old.reviewer_id
     or new.reviewed_at is distinct from old.reviewed_at or new.inspection_required <> old.inspection_required then
    raise exception 'No puedes modificar los campos de revisión';
  end if;
  if new.status <> old.status then
    if new.status <> 'submitted' then raise exception 'Estado no permitido'; end if;
    select count(*) into docs from public.asset_documents where asset_id = new.id and kind = 'propiedad';
    if docs = 0 then raise exception 'Sube al menos un documento que acredite la propiedad'; end if;
    if cardinality(new.images) = 0 then raise exception 'Agrega al menos una fotografía'; end if;
  end if;
  return new;
end $$;
create trigger assets_guard_t before insert or update on public.assets
  for each row execute function public.assets_guard();

create or replace function public.assets_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.audit('asset.created', 'asset', new.id::text, jsonb_build_object('owner', new.owner_id, 'category', new.category));
  elsif new.status <> old.status then
    perform public.audit('asset.' || new.status, 'asset', new.id::text, jsonb_build_object('owner', new.owner_id));
    perform public.notify(new.owner_id,
      'asset_' || new.status,
      case new.status when 'approved' then 'Tu activo fue aprobado' when 'rejected' then 'Tu activo fue rechazado' else 'Activo enviado a revisión' end,
      '"' || new.title || '"' || case when new.review_notes is not null and new.status = 'rejected' then ': ' || new.review_notes else '' end,
      null);
  end if;
  return new;
end $$;
create trigger assets_audit_t after insert or update on public.assets
  for each row execute function public.assets_audit();

create or replace function public.asset_documents_guard() returns trigger
language plpgsql set search_path = public as $$
declare a public.assets;
begin
  select * into a from public.assets where id = new.asset_id;
  if not found then raise exception 'Activo no encontrado'; end if;
  if current_user in ('authenticated', 'anon') then
    if a.owner_id <> auth.uid() then raise exception 'Solo el propietario puede subir documentos'; end if;
    if a.status in ('submitted', 'approved') then raise exception 'El activo está en revisión o aprobado'; end if;
    if new.storage_path not like a.owner_id::text || '/' || a.id::text || '/%' then raise exception 'Ruta de archivo no válida'; end if;
  end if;
  return new;
end $$;
create trigger asset_documents_bi before insert on public.asset_documents
  for each row execute function public.asset_documents_guard();

create or replace function public.asset_documents_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.audit('asset_document.uploaded', 'asset', new.asset_id::text, jsonb_build_object('kind', new.kind, 'file', new.file_name));
  return new;
end $$;
create trigger asset_documents_ai after insert on public.asset_documents
  for each row execute function public.asset_documents_audit();

-- ───────────────────────── Reglas de inspecciones ─────────────────────────
create or replace function public.inspections_guard() returns trigger
language plpgsql set search_path = public as $$
declare a public.assets; is_insp boolean;
begin
  select * into a from public.assets where id = new.asset_id;
  if tg_op = 'INSERT' then
    if a.status not in ('submitted', 'approved') then raise exception 'Solo se inspeccionan activos enviados a revisión o aprobados'; end if;
    if current_user in ('authenticated', 'anon') then
      new.status := case when new.inspector_id is null then 'requested' else 'assigned' end;
      new.requested_by := auth.uid(); new.result := null; new.completed_at := null;
      new.report_path := null; new.report_sha256 := null; new.checklist := '[]'::jsonb; new.observations := null;
    end if;
    if new.inspector_id is not null then
      if a.owner_id = new.inspector_id then raise exception 'El inspector no puede inspeccionar su propio activo'; end if;
      if not exists (select 1 from public.user_roles where user_id = new.inspector_id and role = 'inspector') then
        raise exception 'El usuario elegido no tiene el rol de inspector';
      end if;
    end if;
    return new;
  end if;

  -- La evidencia no se reescribe: una inspección cerrada o cancelada es inmutable.
  if old.status in ('completed', 'cancelled') then raise exception 'La inspección ya está cerrada y no se puede modificar'; end if;
  if new.id <> old.id or new.asset_id <> old.asset_id then raise exception 'No puedes cambiar el activo de la inspección'; end if;
  if current_user not in ('authenticated', 'anon') then return new; end if;

  is_insp := old.inspector_id is not distinct from auth.uid() and public.has_role('inspector');
  if is_insp and not public.is_admin() then
    if new.inspector_id is distinct from old.inspector_id or new.requested_by is distinct from old.requested_by
       or new.scheduled_at is distinct from old.scheduled_at then
      raise exception 'No puedes cambiar la asignación';
    end if;
    if old.status <> 'assigned' then raise exception 'La inspección aún no está asignada'; end if;
    if new.status = 'completed' then
      if new.result is null then raise exception 'Indica el resultado de la inspección'; end if;
      if jsonb_array_length(new.checklist) = 0 then raise exception 'Completa la lista de verificación'; end if;
      if new.report_sha256 is null or new.report_path is null then raise exception 'Falta el informe en PDF'; end if;
      new.completed_at := now();
    elsif new.status <> 'assigned' then
      raise exception 'Estado no permitido';
    end if;
    return new;
  end if;

  if not public.is_admin() then raise exception 'No tienes permiso para modificar esta inspección'; end if;
  if new.result is distinct from old.result or new.checklist is distinct from old.checklist
     or new.observations is distinct from old.observations or new.report_path is distinct from old.report_path
     or new.report_sha256 is distinct from old.report_sha256 or new.completed_at is distinct from old.completed_at then
    raise exception 'Solo el inspector asignado puede registrar el resultado';
  end if;
  if new.inspector_id is distinct from old.inspector_id and new.inspector_id is not null then
    if a.owner_id = new.inspector_id then raise exception 'El inspector no puede inspeccionar su propio activo'; end if;
    if not exists (select 1 from public.user_roles where user_id = new.inspector_id and role = 'inspector') then
      raise exception 'El usuario elegido no tiene el rol de inspector';
    end if;
  end if;
  if new.status = 'completed' then raise exception 'Solo el inspector asignado puede cerrar la inspección'; end if;
  if new.status = 'assigned' and new.inspector_id is null then raise exception 'Asigna un inspector'; end if;
  if new.status = 'requested' and new.inspector_id is not null then new.status := 'assigned'; end if;
  return new;
end $$;
create trigger inspections_guard_t before insert or update on public.inspections
  for each row execute function public.inspections_guard();

create or replace function public.inspections_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare a public.assets;
begin
  select * into a from public.assets where id = new.asset_id;
  if tg_op = 'INSERT' then
    perform public.audit('inspection.requested', 'inspection', new.id::text, jsonb_build_object('asset', new.asset_id));
  elsif new.status <> old.status then
    perform public.audit('inspection.' || new.status, 'inspection', new.id::text,
      jsonb_build_object('asset', new.asset_id, 'result', new.result, 'report_sha256', new.report_sha256));
    if new.status = 'completed' then
      perform public.notify(a.owner_id, 'inspection_done', 'Inspección completada',
        'Resultado de "' || a.title || '": ' || replace(new.result, '_', ' ') || '.', null);
    end if;
  end if;
  if new.inspector_id is not null and (tg_op = 'INSERT' or new.inspector_id is distinct from old.inspector_id) then
    perform public.notify(new.inspector_id, 'inspection_assigned', 'Se te asignó una inspección', '"' || a.title || '"', null);
  end if;
  return new;
end $$;
create trigger inspections_audit_t after insert or update on public.inspections
  for each row execute function public.inspections_audit();

-- ───────────────────────── Subastas ligadas a un activo aprobado ─────────────────────────
create or replace function public.auctions_asset_check() returns trigger
language plpgsql set search_path = public as $$
declare a public.assets; need boolean;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  need := public.require_asset_for_auction();
  if new.asset_id is null then
    if need then raise exception 'Solo puedes subastar un activo aprobado: registra tu activo primero'; end if;
    return new;
  end if;
  select * into a from public.assets where id = new.asset_id;
  if not found or a.owner_id <> new.seller_id then raise exception 'El activo no te pertenece'; end if;
  if a.status <> 'approved' then raise exception 'El activo aún no está aprobado'; end if;
  if new.category <> a.category then raise exception 'La categoría debe coincidir con la del activo'; end if;
  if exists (select 1 from public.auctions x where x.asset_id = a.id and x.status in ('scheduled', 'active')) then
    raise exception 'Este activo ya tiene una subasta vigente';
  end if;
  return new;
end $$;
create trigger auctions_asset_bi before insert on public.auctions
  for each row execute function public.auctions_asset_check();

-- ───────────────────────── Vista pública de activos aprobados ─────────────────────────
-- No expone número de serie, documentos ni al propietario.
create view public.asset_public with (security_invoker = false) as
  select a.id, a.category, a.title, a.description, a.brand, a.model, a.year, a.condition,
         a.location_city, a.specs, a.images,
         (select i.result from public.inspections i where i.asset_id = a.id and i.status = 'completed'
           order by i.completed_at desc limit 1) as inspection_result
  from public.assets a where a.status = 'approved';

-- Funciones auxiliares con security definer: evitan recursión entre las políticas de assets e inspections
-- y permiten leer el ajuste de plataforma sin exponer los datos bancarios.
create or replace function public.is_asset_owner(p_asset uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.assets where id = p_asset and owner_id = auth.uid());
$$;
create or replace function public.is_asset_inspector(p_asset uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.inspections where asset_id = p_asset and inspector_id = auth.uid());
$$;
create or replace function public.require_asset_for_auction() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select require_asset_for_auction from public.platform_settings where id = 1), true);
$$;
grant execute on function public.is_asset_owner(uuid), public.is_asset_inspector(uuid) to authenticated;

-- ───────────────────────── RLS ─────────────────────────
alter table public.assets          enable row level security;
alter table public.asset_documents enable row level security;
alter table public.inspections     enable row level security;

create policy assets_select on public.assets for select using (
  owner_id = auth.uid() or public.is_admin() or public.is_asset_inspector(id));
create policy assets_insert on public.assets for insert
  with check (owner_id = auth.uid() and public.is_active_user() and (public.has_role('seller') or public.is_admin()));
create policy assets_update on public.assets for update
  using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());
create policy assets_delete on public.assets for delete using (owner_id = auth.uid() and status = 'draft');

create policy adocs_select on public.asset_documents for select using (
  public.is_admin() or public.is_asset_owner(asset_id) or public.is_asset_inspector(asset_id));
create policy adocs_insert on public.asset_documents for insert with check (public.is_asset_owner(asset_id));
create policy adocs_delete on public.asset_documents for delete using (
  exists (select 1 from public.assets a where a.id = asset_id and a.owner_id = auth.uid() and a.status in ('draft', 'rejected')));

create policy insp_select on public.inspections for select using (
  public.is_admin() or inspector_id = auth.uid() or public.is_asset_owner(asset_id));
create policy insp_insert on public.inspections for insert with check (public.is_admin());
create policy insp_update on public.inspections for update
  using (public.is_admin() or (inspector_id = auth.uid() and public.has_role('inspector')))
  with check (public.is_admin() or (inspector_id = auth.uid() and public.has_role('inspector')));

-- ───────────────────────── Permisos ─────────────────────────
grant select, insert, update, delete on public.assets to authenticated;
grant select, insert, delete on public.asset_documents to authenticated;
grant select, insert, update on public.inspections to authenticated;
grant select on public.asset_public to anon, authenticated;
grant all on public.assets, public.asset_documents, public.inspections to service_role;

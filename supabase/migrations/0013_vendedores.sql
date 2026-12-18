-- Ingeserve S.A.S · Roles y solicitud de cuenta de vendedor.
-- REGLA: todo usuario nuevo es COMPRADOR. Nadie publica activos ni crea subastas hasta que un administrador apruebe expresamente
-- su solicitud. Antes, el rol de vendedor se concedía solo al aprobar la verificación de identidad si el usuario marcaba «quiero vender»:
-- eso se elimina. Ahora se concede únicamente con review_seller('approve') (o por el administrador general).
-- Las restricciones viven en PostgreSQL (RLS y funciones), no solo en la interfaz.

create table public.seller_applications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  status        text not null default 'pending' check (status in ('pending', 'needs_info', 'approved', 'rejected', 'suspended', 'revoked')),
  legal_name    text not null check (char_length(legal_name) between 2 and 160),
  doc_type      text not null check (char_length(doc_type) between 1 and 20),
  doc_number    text not null check (char_length(doc_number) between 3 and 30),
  contact_phone text not null check (char_length(contact_phone) between 5 and 30),
  contact_email text not null check (char_length(contact_email) between 5 and 160),
  company_info  text check (char_length(company_info) <= 2000),
  assets_info   text not null check (char_length(assets_info) between 10 and 3000),
  message       text check (char_length(message) <= 2000),
  admin_note    text check (char_length(admin_note) <= 2000),
  reviewed_by   uuid references public.profiles(id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
-- Una sola solicitud vigente por usuario; tras rechazo o revocación puede volver a solicitar.
create unique index seller_applications_open_idx on public.seller_applications (user_id) where status in ('pending', 'needs_info', 'approved', 'suspended');
create index seller_applications_status_idx on public.seller_applications (status, created_at desc);

-- ¿Puede publicar? Rol de vendedor y sin suspensión de publicación (los administradores siempre).
create or replace function public.can_publish() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active_user() and (
    public.is_admin()
    or (public.has_role('seller') and not exists (select 1 from public.seller_applications where user_id = auth.uid() and status = 'suspended')));
$$;

drop policy auctions_insert on public.auctions;
create policy auctions_insert on public.auctions for insert with check (seller_id = auth.uid() and public.can_publish());
drop policy auctions_update on public.auctions;
create policy auctions_update on public.auctions for update
  using ((seller_id = auth.uid() and public.can_publish()) or public.is_admin())
  with check ((seller_id = auth.uid() and public.can_publish()) or public.is_admin());
drop policy assets_insert on public.assets;
create policy assets_insert on public.assets for insert with check (owner_id = auth.uid() and public.can_publish());
drop policy assets_update on public.assets;
create policy assets_update on public.assets for update
  using ((owner_id = auth.uid() and public.can_publish()) or public.is_admin())
  with check ((owner_id = auth.uid() and public.can_publish()) or public.is_admin());

-- Se elimina la concesión automática del rol al aprobar la verificación.
create or replace function public.profile_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.verification_status <> old.verification_status then
    perform public.audit('verification.' || new.verification_status, 'profile', new.id::text,
      jsonb_build_object('from', old.verification_status, 'notes', new.verification_notes));
  end if;
  if new.role <> old.role then
    perform public.audit('profile.role_changed', 'profile', new.id::text, jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  if new.suspended <> old.suspended then
    perform public.audit(case when new.suspended then 'user.suspended' else 'user.reactivated' end, 'profile', new.id::text, '{}');
  end if;
  return new;
end $$;

-- Avisa a todos los administradores.
create or replace function public._notify_admins(p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select distinct p.id from public.profiles p
           left join public.user_roles ur on ur.user_id = p.id and ur.role in ('admin_general', 'admin_comercial')
           where not p.suspended and (p.role = 'admin' or ur.user_id is not null) loop
    perform public.notify(r.id, 'seller_request', p_title, p_body, null);
  end loop;
end $$;

-- El usuario solicita la cuenta de vendedor.
create or replace function public.request_seller(p_legal_name text, p_doc_type text, p_doc_number text, p_phone text, p_email text,
  p_company_info text, p_assets_info text, p_message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v text; sid uuid;
begin
  if uid is null then raise exception 'Inicia sesión'; end if;
  if not public.is_active_user() then raise exception 'Tu cuenta no está activa'; end if;
  if public.has_role('seller') then raise exception 'Ya eres vendedor autorizado'; end if;
  select verification_status into v from public.profiles where id = uid;
  if v not in ('pending', 'approved') then raise exception 'Primero envía tus documentos de verificación'; end if;
  begin
    insert into public.seller_applications (user_id, legal_name, doc_type, doc_number, contact_phone, contact_email, company_info, assets_info, message)
    values (uid, trim(p_legal_name), trim(p_doc_type), trim(p_doc_number), trim(p_phone), trim(p_email), nullif(trim(p_company_info), ''), trim(p_assets_info), nullif(trim(p_message), ''))
    returning id into sid;
  exception when unique_violation then raise exception 'Ya tienes una solicitud vigente';
            when check_violation then raise exception 'Revisa los datos: hay campos incompletos o demasiado largos';
  end;
  perform public.audit('seller.requested', 'seller_application', sid::text, '{}');
  perform public._notify_admins('Nueva solicitud de vendedor', trim(p_legal_name) || ' pidió habilitar su cuenta de vendedor.');
  return sid;
end $$;

-- El usuario responde a una solicitud de información adicional.
create or replace function public.update_seller_request(p_id uuid, p_company_info text, p_assets_info text, p_message text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.seller_applications;
begin
  select * into a from public.seller_applications where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  if a.status <> 'needs_info' then raise exception 'Esta solicitud no está esperando información'; end if;
  update public.seller_applications set company_info = nullif(trim(p_company_info), ''), assets_info = trim(p_assets_info), message = nullif(trim(p_message), ''),
    status = 'pending', updated_at = now() where id = p_id;
  perform public.audit('seller.updated', 'seller_application', p_id::text, '{}');
  perform public._notify_admins('Solicitud de vendedor actualizada', a.legal_name || ' envió la información adicional.');
end $$;

-- Decisión administrativa: approve | reject | needs_info | suspend | reactivate | revoke.
create or replace function public.review_seller(p_id uuid, p_decision text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare a public.seller_applications; v text; note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then raise exception 'Sin permiso'; end if;
  select * into a from public.seller_applications where id = p_id for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  if a.user_id = auth.uid() then raise exception 'No puedes resolver tu propia solicitud'; end if;

  if p_decision = 'approve' then
    if a.status not in ('pending', 'needs_info') then raise exception 'La solicitud no está pendiente'; end if;
    select verification_status into v from public.profiles where id = a.user_id;
    if v <> 'approved' then raise exception 'Aprueba primero la verificación de identidad del usuario'; end if;
    insert into public.user_roles (user_id, role, granted_by) values (a.user_id, 'seller', auth.uid()) on conflict do nothing;
    update public.seller_applications set status = 'approved' where id = p_id;
  elsif p_decision = 'reject' then
    if a.status not in ('pending', 'needs_info') then raise exception 'La solicitud no está pendiente'; end if;
    if note is null then raise exception 'Indica el motivo del rechazo'; end if;
    update public.seller_applications set status = 'rejected' where id = p_id;
  elsif p_decision = 'needs_info' then
    if a.status <> 'pending' then raise exception 'La solicitud no está pendiente'; end if;
    if note is null then raise exception 'Indica qué información falta'; end if;
    update public.seller_applications set status = 'needs_info' where id = p_id;
  elsif p_decision = 'suspend' then
    if a.status <> 'approved' then raise exception 'Solo se suspende a un vendedor autorizado'; end if;
    if note is null then raise exception 'Indica el motivo de la suspensión'; end if;
    update public.seller_applications set status = 'suspended' where id = p_id;
  elsif p_decision = 'reactivate' then
    if a.status <> 'suspended' then raise exception 'El vendedor no está suspendido'; end if;
    update public.seller_applications set status = 'approved' where id = p_id;
  elsif p_decision = 'revoke' then
    if a.status not in ('approved', 'suspended') then raise exception 'Solo se revoca a un vendedor autorizado'; end if;
    if note is null then raise exception 'Indica el motivo de la revocación'; end if;
    delete from public.user_roles where user_id = a.user_id and role = 'seller';
    update public.seller_applications set status = 'revoked' where id = p_id;
  else
    raise exception 'Decisión no válida';
  end if;

  update public.seller_applications set admin_note = note, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now() where id = p_id;
  perform public.audit('seller.' || p_decision, 'seller_application', p_id::text, jsonb_build_object('user', a.user_id, 'note', note));
  perform public.notify(a.user_id, 'seller_' || p_decision, case p_decision
      when 'approve' then 'Tu cuenta de vendedor fue aprobada'
      when 'reject' then 'Tu solicitud de vendedor fue rechazada'
      when 'needs_info' then 'Necesitamos más información para tu solicitud de vendedor'
      when 'suspend' then 'Tus permisos de publicación fueron suspendidos'
      when 'reactivate' then 'Tus permisos de publicación fueron reactivados'
      else 'Tu rol de vendedor fue revocado' end,
    case p_decision when 'approve' then 'Ya puedes registrar activos y crear subastas desde tu panel.' else coalesce(note, 'Revisa el estado en tu panel.') end, null);
end $$;

-- Quien ya tenía el rol de vendedor por el mecanismo anterior conserva el acceso y queda registrado como aprobado.
insert into public.seller_applications (user_id, status, legal_name, doc_type, doc_number, contact_phone, contact_email, assets_info, admin_note, reviewed_at)
select p.id, 'approved', p.full_name, coalesce(p.document_type, 'CC'), coalesce(p.document_number, 'sin dato'), coalesce(p.phone, 'sin dato'),
       coalesce(u.email, 'sin dato'), 'Registro migrado: rol concedido antes del flujo de solicitud.', 'Migrado automáticamente', now()
from public.user_roles ur join public.profiles p on p.id = ur.user_id left join auth.users u on u.id = p.id
where ur.role = 'seller' on conflict do nothing;

alter table public.seller_applications enable row level security;
create policy seller_applications_select on public.seller_applications for select using (user_id = auth.uid() or public.is_admin());
revoke all on public.seller_applications from anon, authenticated;
grant select on public.seller_applications to authenticated;
grant all on public.seller_applications to service_role;

revoke execute on function public.can_publish(), public._notify_admins(text, text), public.request_seller(text, text, text, text, text, text, text, text),
  public.update_seller_request(uuid, text, text, text), public.review_seller(uuid, text, text) from public;
grant execute on function public.can_publish(), public.request_seller(text, text, text, text, text, text, text, text),
  public.update_seller_request(uuid, text, text, text), public.review_seller(uuid, text, text) to authenticated;

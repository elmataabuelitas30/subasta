-- Ingeserve S.A.S · Documentos: verificación pública de aceptaciones (QR) y registro de descargas.
--  · El identificador de la aceptación lo fija el servidor ANTES de generar el PDF, para poder imprimirlo en el código QR.
--  · verify_acceptance() permite verificar una aceptación sin exponer datos personales.
--  · document_downloads guarda cada descarga/consulta de un documento (inmutable).

drop function if exists public.accept_commitment(uuid, uuid, text, boolean, text, text, text, text, timestamptz);
create or replace function public.accept_commitment(p_order uuid, p_document uuid, p_role text, p_checked boolean,
  p_sha256 text, p_path text, p_ip text, p_ua text, p_at timestamptz, p_acceptance uuid) returns void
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
    insert into public.order_acceptances (id, order_id, document_id, role, user_id, accepted_at, declaration_checked, pdf_path, pdf_sha256, ip, user_agent)
      values (coalesce(p_acceptance, gen_random_uuid()), o.id, d.id, 'buyer', auth.uid(), t, true, p_path, p_sha256, left(p_ip, 80), left(p_ua, 300));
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
    insert into public.order_acceptances (id, order_id, document_id, role, user_id, accepted_at, declaration_checked, pdf_path, pdf_sha256, ip, user_agent)
      values (coalesce(p_acceptance, gen_random_uuid()), o.id, d.id, 'seller', auth.uid(), t, true, p_path, p_sha256, left(p_ip, 80), left(p_ua, 300));
    update public.orders set status = 'bilateral_confirmed', updated_at = t where id = o.id;
    perform public._order_event(o.id, o.status, 'bilateral_confirmed', 'Compromiso bilateral confirmado');
    perform public.audit('order.seller_accepted', 'order', o.id::text, jsonb_build_object('version', d.version, 'pdf_sha256', p_sha256, 'document', d.id));
    perform public.notify(o.buyer_id, 'order', 'Compromiso bilateral confirmado', 'El vendedor aceptó. La operación sigue con el pago.', auc);
    perform public.notify(o.seller_id, 'order', 'Compromiso bilateral confirmado', 'Quedó registrada tu aceptación.', auc);
  end if;
end $$;

create or replace function public.verify_acceptance(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'role', a.role, 'accepted_at', a.accepted_at, 'version', d.version, 'order_id', a.order_id,
    'pdf_sha256', a.pdf_sha256, 'snapshot_hash', d.snapshot_hash, 'chain_status', a.chain_status, 'chain_tx', a.chain_tx)
  from public.order_acceptances a join public.order_documents d on d.id = a.document_id where a.id = p_id;
$$;

create table public.document_downloads (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles(id) on delete set null,
  kind       text not null check (char_length(kind) between 2 and 40),
  ref        text not null check (char_length(ref) <= 120),
  version    text,
  action     text not null default 'download' check (action in ('download', 'view')),
  created_at timestamptz not null default now()
);
create index document_downloads_user_idx on public.document_downloads (user_id, created_at desc);
create or replace function public.document_downloads_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and old.user_id is not null and new.user_id is null
     and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then return new; end if; -- anulación al eliminar la cuenta
  raise exception 'Este registro es inmutable';
end $$;
create trigger document_downloads_no_change before update or delete on public.document_downloads
  for each row execute function public.document_downloads_guard();

create or replace function public.log_document_download(p_kind text, p_ref text, p_version text, p_action text default 'download') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;   -- solo se registra a usuarios con sesión
  insert into public.document_downloads (user_id, kind, ref, version, action) values (auth.uid(), left(p_kind, 40), left(p_ref, 120), left(p_version, 40),
    case when p_action = 'view' then 'view' else 'download' end);
end $$;

alter table public.document_downloads enable row level security;
create policy document_downloads_select on public.document_downloads for select using (user_id = auth.uid() or public.is_admin() or public.has_role('auditor'));
revoke all on public.document_downloads from anon, authenticated;
grant select on public.document_downloads to authenticated;
grant all on public.document_downloads to service_role;

revoke execute on function public.accept_commitment(uuid, uuid, text, boolean, text, text, text, text, timestamptz, uuid), public.verify_acceptance(uuid),
  public.log_document_download(text, text, text, text) from public;
grant execute on function public.accept_commitment(uuid, uuid, text, boolean, text, text, text, text, timestamptz, uuid), public.log_document_download(text, text, text, text) to authenticated;
grant execute on function public.verify_acceptance(uuid) to anon, authenticated;

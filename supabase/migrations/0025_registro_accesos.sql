-- Ingeserve S.A.S · Registro de accesos: IP y navegador en eventos sensibles (seguridad y trazabilidad).
-- Solo lo ven los administradores generales y auditores; nadie puede editarlo ni borrarlo desde la aplicación.
-- La IP es dato personal: se informa en la política de privacidad (borrador) y debe tener un plazo de conservación definido por el abogado.
create table public.access_log (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  event      text not null check (event in ('login', 'logout', 'bid', 'auto_bid', 'asset_submit', 'auction_create')),
  ip         text,
  user_agent text,
  ref        text,
  created_at timestamptz not null default now()
);
create index access_log_user_idx on public.access_log (user_id, created_at desc);
create index access_log_ip_idx on public.access_log (ip);

alter table public.access_log enable row level security;
create policy access_log_read on public.access_log for select
  using (public.is_super_admin() or public.has_role('auditor'));
revoke all on public.access_log from anon, authenticated;
grant select on public.access_log to authenticated; -- la política RLS limita la lectura a administradores y auditores

create or replace function public.access_log_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'El registro de accesos es inmutable';
end $$;
create trigger access_log_no_change before update or delete on public.access_log
  for each row execute function public.access_log_immutable();

-- Cada usuario solo registra eventos propios; se limita a 120 por hora para que nadie inunde la tabla.
create or replace function public.log_access(p_event text, p_ip text, p_ua text, p_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return; end if;
  if (select count(*) from public.access_log where user_id = uid and created_at > now() - interval '1 hour') >= 120 then return; end if;
  insert into public.access_log (user_id, event, ip, user_agent, ref)
  values (uid, p_event, left(nullif(trim(p_ip), ''), 64), left(p_ua, 300), left(p_ref, 80));
end $$;
revoke execute on function public.log_access(text, text, text, text) from public, anon;
grant execute on function public.log_access(text, text, text, text) to authenticated;

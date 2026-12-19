-- Ingeserve S.A.S · Corrección de 0023: el aviso de «activo por revisar» debe llegar también a quienes son
-- administradores por la tabla de roles (admin_general / admin_comercial), no solo a profiles.role = 'admin'.
create or replace function public.assets_notify_admins() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if new.status = 'submitted' and old.status is distinct from 'submitted' then
    for a in select distinct p.id from public.profiles p
             left join public.user_roles ur on ur.user_id = p.id and ur.role in ('admin_general', 'admin_comercial')
             where not p.suspended and p.id <> new.owner_id and (p.role = 'admin' or ur.user_id is not null) loop
      perform public.notify(a.id, 'asset_review_pending', 'Hay un activo por revisar',
        '"' || new.title || '" está esperando revisión. Entra a Administración → Activos.', null);
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.assets_notify_admins() from public, anon, authenticated;

-- Ingeserve S.A.S · Aviso a los administradores cuando un activo llega a revisión.
-- Crea una notificación para cada administrador activo (campana «Avisos»). El proceso /api/cron/tick ya envía por correo
-- las notificaciones pendientes cuando Resend está configurado, así que el aviso llega también al correo de su cuenta.
create or replace function public.assets_notify_admins() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  if new.status = 'submitted' and old.status is distinct from 'submitted' then
    for a in select id from public.profiles where role = 'admin' and not suspended and id <> new.owner_id loop
      perform public.notify(a.id, 'asset_review_pending', 'Hay un activo por revisar',
        '"' || new.title || '" está esperando revisión. Entra a Administración → Activos.', null);
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.assets_notify_admins() from public, anon, authenticated;

create trigger assets_notify_admins_t after update on public.assets
  for each row execute function public.assets_notify_admins();

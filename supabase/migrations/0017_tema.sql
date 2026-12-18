-- Ingeserve S.A.S · Apariencia: preferencia de tema (claro / oscuro / automático) por usuario.
-- Es una preferencia de interfaz, no un dato sensible. Si es null, se usa la del dispositivo.
alter table public.profiles add column theme text check (theme is null or theme in ('light', 'dark', 'system'));

create or replace function public.set_theme(p_theme text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  if p_theme not in ('light', 'dark', 'system') then raise exception 'Tema inválido'; end if;
  update public.profiles set theme = p_theme where id = auth.uid();
end $$;
revoke execute on function public.set_theme(text) from public;
grant execute on function public.set_theme(text) to authenticated;

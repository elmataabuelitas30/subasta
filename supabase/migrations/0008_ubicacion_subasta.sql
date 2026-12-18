-- Ingeserve S.A.S · la tarjeta de la subasta muestra la ciudad del activo.
alter table public.auctions add column location_city text;

create or replace function public.asset_city(p_asset uuid) returns text
language sql stable security definer set search_path = public as $$
  select location_city from public.assets where id = p_asset;
$$;

update public.auctions set location_city = public.asset_city(asset_id) where asset_id is not null and location_city is null;

create or replace function public.auctions_location_bi() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.asset_id is not null then new.location_city := public.asset_city(new.asset_id); end if;
  return new;
end $$;
create trigger auctions_location_bi_t before insert on public.auctions
  for each row execute function public.auctions_location_bi();

-- Ingeserve S.A.S · Auditoría: el precio de reserva (mínimo secreto del vendedor) era legible por cualquiera.
-- Hasta ahora `anon` y `authenticated` tenían SELECT sobre toda la tabla auctions, de modo que una petición directa a la API
-- (/rest/v1/auctions?select=reserve_price) devolvía el mínimo del vendedor y permitía pujar justo hasta ese valor.
-- Corrección: SELECT por columna (todas menos reserve_price) + columna pública has_reserve (solo «sí/no»).
-- El vendedor dueño (y el administrador) consultan su reserva con my_reserve_price().
-- ATENCIÓN: si se agrega una columna nueva a auctions que deba ser pública, hay que otorgarle SELECT explícitamente.

alter table public.auctions add column has_reserve boolean generated always as (reserve_price is not null) stored;

revoke select on public.auctions from anon, authenticated;
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'auctions' and column_name <> 'reserve_price';
  execute 'grant select (' || cols || ') on public.auctions to anon, authenticated';
end $$;

-- Las recomendaciones devuelven filas completas: se ejecutan con permisos del propietario pero con la reserva anulada.
create or replace function public.recommended_auctions(p_limit int default 8)
returns setof public.auctions language plpgsql stable security definer set search_path = public as $$
declare r public.auctions;
begin
  for r in
    select a.* from public.auctions a
    left join public.user_interests ui on ui.user_id = auth.uid() and ui.category = a.category
    where a.status = 'active' and a.ends_at > now() and a.seller_id is distinct from auth.uid()
    order by (coalesce(ui.weight, 0) * 10 + a.bid_count * 2 + a.views * 0.1
              + case when a.ends_at < now() + interval '6 hours' then 5 else 0 end
              + case when a.created_at > now() - interval '2 days' then 3 else 0 end) desc,
             a.ends_at asc
    limit greatest(1, least(p_limit, 50))
  loop
    r.reserve_price := null;
    return next r;
  end loop;
end $$;
revoke execute on function public.recommended_auctions(int) from public;
grant execute on function public.recommended_auctions(int) to anon, authenticated;

-- Solo el vendedor de la subasta o un administrador pueden ver el valor de la reserva.
create or replace function public.my_reserve_price(p_auction uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select a.reserve_price from public.auctions a
  where a.id = p_auction and (a.seller_id = auth.uid() or public.is_admin());
$$;
revoke execute on function public.my_reserve_price(uuid) from public;
grant execute on function public.my_reserve_price(uuid) to authenticated;

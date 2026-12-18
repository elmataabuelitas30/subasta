-- Ingeserve S.A.S · Auditoría: (1) leader_id/winner_id eran públicos y permitían identificar a un postor (cruzando con public_profiles);
-- (2) el canal de tiempo real publicaba la fila completa de auctions (incluida reserve_price) a cualquier suscriptor: Realtime filtra por RLS, no por
-- permisos de columna. Corrección:
--   · auction_live: tabla pública SOLO con lo necesario para el contador y el precio (sin reserva, sin líder). Es la que se publica en Realtime.
--   · auctions deja de publicarse en Realtime.
--   · leader_id y winner_id dejan de ser legibles; cada usuario consulta únicamente su propio estado con funciones.

alter table public.auctions add column has_winner boolean generated always as (winner_id is not null) stored;
revoke select (leader_id, winner_id) on public.auctions from anon, authenticated;
grant select (has_winner) on public.auctions to anon, authenticated;

create table public.auction_live (
  auction_id     uuid primary key references public.auctions(id) on delete cascade,
  current_price  numeric not null,
  bid_count      integer not null,
  ends_at        timestamptz not null,
  status         text not null,
  award_deadline timestamptz,
  has_winner     boolean not null default false,
  updated_at     timestamptz not null default now()
);

create or replace function public.sync_auction_live() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.auction_live (auction_id, current_price, bid_count, ends_at, status, award_deadline, has_winner, updated_at)
  values (new.id, new.current_price, new.bid_count, new.ends_at, new.status, new.award_deadline, new.winner_id is not null, now())
  on conflict (auction_id) do update set current_price = excluded.current_price, bid_count = excluded.bid_count, ends_at = excluded.ends_at,
    status = excluded.status, award_deadline = excluded.award_deadline, has_winner = excluded.has_winner, updated_at = now();
  return new;
end $$;
create trigger auctions_sync_live after insert or update on public.auctions
  for each row execute function public.sync_auction_live();

insert into public.auction_live (auction_id, current_price, bid_count, ends_at, status, award_deadline, has_winner)
select id, current_price, bid_count, ends_at, status, award_deadline, winner_id is not null from public.auctions;

alter table public.auction_live enable row level security;
create policy auction_live_select on public.auction_live for select using (status <> 'removed');
revoke all on public.auction_live from anon, authenticated;
grant select on public.auction_live to anon, authenticated;
grant all on public.auction_live to service_role;

-- Tiempo real: publicar auction_live y dejar de publicar auctions (solo en Supabase; en otros entornos no existe la publicación).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'auctions') then
      alter publication supabase_realtime drop table public.auctions;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'auction_live') then
      alter publication supabase_realtime add table public.auction_live;
    end if;
  end if;
end $$;

-- Estado propio del usuario en una subasta (nadie más ve quién lidera o ganó).
create or replace function public.my_auction_state(p_auction uuid) returns table (i_lead boolean, i_won boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(a.leader_id = auth.uid() and a.status = 'active', false), coalesce(a.winner_id = auth.uid(), false)
  from public.auctions a where a.id = p_auction and auth.uid() is not null;
$$;
create or replace function public.my_won_auctions() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.auctions where auth.uid() is not null and winner_id = auth.uid();
$$;
create or replace function public.my_leading_auctions() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.auctions where auth.uid() is not null and leader_id = auth.uid() and status = 'active';
$$;
create or replace function public.my_sold_auctions() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.auctions where auth.uid() is not null and seller_id = auth.uid() and winner_id is not null;
$$;
revoke execute on function public.my_auction_state(uuid), public.my_won_auctions(), public.my_leading_auctions(), public.my_sold_auctions() from public;
grant execute on function public.my_auction_state(uuid), public.my_won_auctions(), public.my_leading_auctions(), public.my_sold_auctions() to authenticated;

-- Las recomendaciones devuelven filas completas: se anulan también líder y ganador.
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
    r.reserve_price := null; r.leader_id := null; r.winner_id := null;
    return next r;
  end loop;
end $$;
revoke execute on function public.recommended_auctions(int) from public;
grant execute on function public.recommended_auctions(int) to anon, authenticated;

-- public_profiles listaba nombre e id de TODOS los usuarios (enumeración de datos personales). Ahora solo muestra a quienes tienen una publicación visible
-- (el vendedor, cuyo nombre se muestra en su subasta).
create or replace view public.public_profiles with (security_invoker = false) as
  select p.id, p.full_name, p.avatar_url from public.profiles p
  where exists (select 1 from public.auctions a where a.seller_id = p.id and a.status <> 'removed');

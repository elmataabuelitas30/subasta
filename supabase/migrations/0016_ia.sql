-- Ingeserve S.A.S · IA personalizada (basada en datos reales y en el permiso del usuario).
-- Principios:
--  · Solo se aprende de la actividad de quien AUTORIZÓ la personalización (consentimiento «personalizacion_ia», voluntario, sin premarcar).
--  · Al retirar el permiso se borra el perfil aprendido (categorías, búsquedas).
--  · Nada se inventa: perfil y recomendaciones salen de pujas, seguimientos, vistas y búsquedas registradas.
--  · Nadie ve el perfil de otro usuario: todo se calcula con auth.uid().

alter table public.consents drop constraint consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind in
  ('terminos', 'privacidad', 'autorizacion_datos', 'comunicaciones_comerciales', 'publicidad', 'personalizacion_ia'));

create or replace function public.ai_enabled(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select granted from public.consents where user_id = p_user and kind = 'personalizacion_ia' order by accepted_at desc, id desc limit 1), false);
$$;

-- Lo aprendido hasta ahora se obtuvo sin este permiso: se descarta.
delete from public.user_interests;

-- El aprendizaje de intereses ahora exige el permiso.
create or replace function public.bump_interest(p_user uuid, p_category text, p_weight int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or not public.ai_enabled(p_user) then return; end if;
  insert into public.user_interests (user_id, category, weight) values (p_user, p_category, p_weight)
  on conflict (user_id, category) do update set weight = public.user_interests.weight + excluded.weight, updated_at = now();
end $$;

create table public.user_search_log (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  q          text not null check (char_length(q) between 2 and 100),
  category   text,
  created_at timestamptz not null default now()
);
create index user_search_log_idx on public.user_search_log (user_id, created_at desc);

create table public.notification_prefs (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  ai_alerts boolean not null default true,
  updated_at timestamptz not null default now()
);

create or replace function public.set_ai_personalization(p_granted boolean, p_version text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Inicia sesión'; end if;
  insert into public.consents (user_id, kind, version, granted) values (uid, 'personalizacion_ia', left(coalesce(p_version, 'borrador-1'), 40), p_granted);
  if not p_granted then
    delete from public.user_interests where user_id = uid;
    delete from public.user_search_log where user_id = uid;
  end if;
  perform public.audit(case when p_granted then 'consent.granted' else 'consent.withdrawn' end, 'consent', uid::text, jsonb_build_object('kind', 'personalizacion_ia'));
end $$;

create or replace function public.clear_ai_profile() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  delete from public.user_interests where user_id = auth.uid();
  delete from public.user_search_log where user_id = auth.uid();
  perform public.audit('ai.profile_cleared', 'profile', auth.uid()::text, '{}');
end $$;

create or replace function public.set_ai_alerts(p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  insert into public.notification_prefs (user_id, ai_alerts) values (auth.uid(), p_on)
  on conflict (user_id) do update set ai_alerts = excluded.ai_alerts, updated_at = now();
end $$;

create or replace function public.log_search(p_q text, p_category text) returns void
language plpgsql security definer set search_path = public as $$
declare q text := trim(regexp_replace(coalesce(p_q, ''), '[%_\\]', ' ', 'g'));
begin
  if auth.uid() is null or char_length(q) < 2 or not public.ai_enabled(auth.uid()) then return; end if;
  insert into public.user_search_log (user_id, q, category) values (auth.uid(), left(q, 100), nullif(p_category, ''));
  delete from public.user_search_log where user_id = auth.uid() and id not in
    (select id from public.user_search_log where user_id = auth.uid() order by created_at desc, id desc limit 50);
end $$;

-- Perfil de preferencias del propio usuario (solo con permiso).
create or replace function public.my_ai_profile() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); res jsonb;
begin
  if uid is null or not public.ai_enabled(uid) then return jsonb_build_object('enabled', false); end if;
  with touched as (
    select a.* from public.auctions a
    where a.id in (select auction_id from public.bids where bidder_id = uid union select auction_id from public.follows where user_id = uid))
  select jsonb_build_object(
    'enabled', true,
    'categories', coalesce((select jsonb_agg(jsonb_build_object('slug', ui.category, 'name', c.name, 'weight', ui.weight) order by ui.weight desc)
                            from (select * from public.user_interests where user_id = uid and weight > 0 order by weight desc limit 5) ui join public.categories c on c.slug = ui.category), '[]'::jsonb),
    'brands', coalesce((select jsonb_agg(b) from (select initcap(s.brand) b from touched t join public.assets s on s.id = t.asset_id where s.brand is not null group by 1 order by count(*) desc limit 5) x), '[]'::jsonb),
    'cities', coalesce((select jsonb_agg(c) from (select location_city c from touched where location_city is not null group by 1 order by count(*) desc limit 3) x), '[]'::jsonb),
    'price_min', (select min(current_price) from touched),
    'price_max', (select max(current_price) from touched),
    'searches', coalesce((select jsonb_agg(q) from (select q from public.user_search_log where user_id = uid order by created_at desc, id desc limit 5) x), '[]'::jsonb),
    'activity_30d', (select count(*) from public.bids where bidder_id = uid and created_at > now() - interval '30 days')
                  + (select count(*) from public.follows where user_id = uid and created_at > now() - interval '30 days')
                  + (select count(*) from public.user_search_log where user_id = uid and created_at > now() - interval '30 days')
  ) into res;
  return res;
end $$;

-- Recomendaciones: personalizadas con permiso; sin permiso (o anónimo) solo «popular / cierra pronto». Devuelve ids + motivo; nunca la reserva.
create or replace function public.ai_recommendations(p_limit int default 8) returns table (auction_id uuid, score numeric, reason text)
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); on_ boolean; brands text[] := '{}'; cities text[] := '{}'; lo numeric; hi numeric; terms text[] := '{}';
begin
  on_ := uid is not null and public.ai_enabled(uid);
  if on_ then
    select coalesce(array_agg(distinct lower(s.brand)), '{}') into brands from public.assets s
      where s.brand is not null and s.id in (select a.asset_id from public.auctions a where a.id in (select b.auction_id from public.bids b where b.bidder_id = uid union select f.auction_id from public.follows f where f.user_id = uid));
    select coalesce(array_agg(distinct a.location_city), '{}'), min(a.current_price), max(a.current_price) into cities, lo, hi from public.auctions a
      where a.id in (select b.auction_id from public.bids b where b.bidder_id = uid union select f.auction_id from public.follows f where f.user_id = uid) and a.location_city is not null;
    select coalesce(array_agg(lower(q)), '{}') into terms from (select q from public.user_search_log where user_id = uid order by created_at desc limit 8) x;
    select min(a.current_price), max(a.current_price) into lo, hi from public.auctions a
      where a.id in (select b.auction_id from public.bids b where b.bidder_id = uid union select f.auction_id from public.follows f where f.user_id = uid);
  end if;
  return query
  with cand as (
    select a.id, a.title, a.ends_at, a.created_at, a.current_price, a.location_city, a.bid_count, a.views, c.name cat_name,
           coalesce(ui.weight, 0) w,
           (a.asset_id is not null and exists (select 1 from public.assets s where s.id = a.asset_id and lower(s.brand) = any (brands))) brand_hit,
           (lo is not null and a.current_price between lo * 0.5 and hi * 1.5) price_hit,
           (a.location_city is not null and a.location_city = any (cities)) city_hit,
           exists (select 1 from unnest(terms) t where a.title ilike '%' || t || '%') term_hit
    from public.auctions a join public.categories c on c.slug = a.category
    left join public.user_interests ui on ui.user_id = uid and ui.category = a.category and on_
    where a.status = 'active' and a.ends_at > now() and a.seller_id is distinct from uid)
  select cand.id,
    (case when on_ then cand.w * 10 + (case when cand.brand_hit then 25 else 0 end) + (case when cand.price_hit then 15 else 0 end)
                       + (case when cand.city_hit then 5 else 0 end) + (case when cand.term_hit then 20 else 0 end) else 0 end)
      + cand.bid_count * 2 + cand.views * 0.1 + (case when cand.ends_at < now() + interval '6 hours' then 5 else 0 end) + (case when cand.created_at > now() - interval '2 days' then 3 else 0 end),
    coalesce(nullif(concat_ws(' · ',
      case when on_ and cand.brand_hit then 'Marca que sigues' end,
      case when on_ and cand.w > 0 then 'Te interesa «' || cand.cat_name || '»' end,
      case when on_ and cand.term_hit then 'Coincide con tus búsquedas' end,
      case when on_ and cand.price_hit then 'Dentro de tu rango habitual' end,
      case when on_ and cand.city_hit then 'En ' || cand.location_city end), ''),
      case when cand.ends_at < now() + interval '6 hours' then 'Cierra pronto' when cand.bid_count > 0 then 'Con ofertas ahora' else 'Nueva publicación' end)
  from cand order by 2 desc, cand.ends_at asc limit greatest(1, least(p_limit, 50));
end $$;

-- Alertas cuando se publica algo que coincide con los intereses (solo quien autorizó y no las apagó).
create or replace function public.ai_alert_new_auction() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; nbrand text;
begin
  if new.status not in ('active', 'scheduled') then return new; end if;
  for r in select ui.user_id from public.user_interests ui where ui.category = new.category and ui.weight >= 3 and ui.user_id <> new.seller_id limit 200 loop
    if public.ai_enabled(r.user_id) and coalesce((select p.ai_alerts from public.notification_prefs p where p.user_id = r.user_id), true) then
      perform public.notify(r.user_id, 'ai_category', 'Nueva subasta en una categoría que sigues', new.title, new.id);
    end if;
  end loop;
  select lower(s.brand) into nbrand from public.assets s where s.id = new.asset_id;
  if nbrand is not null then
    for r in select distinct u.uid from (
        select b.bidder_id uid from public.bids b join public.auctions a on a.id = b.auction_id join public.assets s on s.id = a.asset_id where lower(s.brand) = nbrand
        union select f.user_id from public.follows f join public.auctions a on a.id = f.auction_id join public.assets s on s.id = a.asset_id where lower(s.brand) = nbrand) u
      where u.uid <> new.seller_id limit 200 loop
      if public.ai_enabled(r.uid) and coalesce((select p.ai_alerts from public.notification_prefs p where p.user_id = r.uid), true) then
        perform public.notify(r.uid, 'ai_brand', 'Nueva subasta de una marca que sigues', new.title, new.id);
      end if;
    end loop;
  end if;
  for r in select t.uid from (select b.bidder_id uid, min(a.current_price) lo, max(a.current_price) hi from public.bids b join public.auctions a on a.id = b.auction_id
                              where a.category = new.category group by 1) t
           where new.start_price between t.lo * 0.5 and t.hi * 1.5 and t.uid <> new.seller_id limit 200 loop
    if public.ai_enabled(r.uid) and coalesce((select p.ai_alerts from public.notification_prefs p where p.user_id = r.uid), true) then
      perform public.notify(r.uid, 'ai_price', 'Nueva subasta dentro de tu rango de precios', new.title, new.id);
    end if;
  end loop;
  return new;
end $$;
create trigger auctions_ai_alert after insert on public.auctions for each row execute function public.ai_alert_new_auction();

-- Interés que genera mi publicación (visitas, ofertas, seguidores).
create or replace function public.my_listing_stats() returns table (auction_id uuid, views int, bids int, followers bigint)
language sql stable security definer set search_path = public as $$
  select a.id, a.views, a.bid_count, (select count(*) from public.follows f where f.auction_id = a.id)
  from public.auctions a where a.seller_id = auth.uid();
$$;

alter table public.user_search_log enable row level security;
alter table public.notification_prefs enable row level security;
create policy user_search_log_select on public.user_search_log for select using (user_id = auth.uid());
create policy notification_prefs_select on public.notification_prefs for select using (user_id = auth.uid());
revoke all on public.user_search_log, public.notification_prefs from anon, authenticated;
grant select on public.user_search_log, public.notification_prefs to authenticated;
grant all on public.user_search_log, public.notification_prefs to service_role;

revoke execute on function public.ai_enabled(uuid), public.set_ai_personalization(boolean, text), public.clear_ai_profile(), public.set_ai_alerts(boolean),
  public.log_search(text, text), public.my_ai_profile(), public.ai_recommendations(int), public.my_listing_stats() from public;
grant execute on function public.set_ai_personalization(boolean, text), public.clear_ai_profile(), public.set_ai_alerts(boolean), public.log_search(text, text),
  public.my_ai_profile(), public.my_listing_stats() to authenticated;
grant execute on function public.ai_recommendations(int) to anon, authenticated;

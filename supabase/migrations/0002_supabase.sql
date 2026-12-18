-- Ingeserve S.A.S · piezas específicas de Supabase: Storage, Realtime y cierre programado.

-- Buckets públicos de lectura (las fotos de subastas y avatares se muestran sin sesión).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('auction-images', 'auction-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars',        'avatars',        true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Cada usuario sube solo dentro de su carpeta: <uid>/archivo
create policy "images_read" on storage.objects for select using (bucket_id in ('auction-images', 'avatars'));
create policy "images_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id in ('auction-images', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images_update_own" on storage.objects for update to authenticated
  using (bucket_id in ('auction-images', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "images_delete_own" on storage.objects for delete to authenticated
  using (bucket_id in ('auction-images', 'avatars') and (storage.foldername(name))[1] = auth.uid()::text);

-- Tiempo real: precio de la subasta y notificaciones (respetan RLS).
alter publication supabase_realtime add table public.auctions;
alter publication supabase_realtime add table public.notifications;

-- Cierre automático cada minuto (activa pg_cron en Database > Extensions).
create extension if not exists pg_cron;
select cron.schedule('ingeserve-tick', '* * * * *', $$select public.tick_auctions()$$);

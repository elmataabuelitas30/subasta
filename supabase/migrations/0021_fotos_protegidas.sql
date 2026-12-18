-- 0021 · Fotos protegidas una vez el activo se envía a revisión o se aprueba.
-- Problema: la política de Storage permitía al dueño SOBRESCRIBIR (update) o BORRAR el archivo de una
-- foto que ya está en un activo en revisión/aprobado. Aunque la fila del activo ya no se pueda editar,
-- el vendedor podía cambiar el contenido de la imagen bajo la misma URL (o romperla) después de la
-- aprobación/inspección. Ahora:
--   · auction-images: ya no hay UPDATE (los nombres son UUID nuevos; nunca hace falta sobrescribir).
--   · DELETE solo si el archivo NO figura en un activo en revisión o aprobado.
--   · avatars conserva su comportamiento (carpeta propia).

drop policy if exists "images_update_own" on storage.objects;
create policy "images_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "images_delete_own" on storage.objects;
create policy "images_delete_own" on storage.objects for delete to authenticated
  using (
    (storage.foldername(name))[1] = auth.uid()::text
    and (
      bucket_id = 'avatars'
      or (bucket_id = 'auction-images' and not exists (
        select 1 from public.assets a
        where a.status in ('submitted', 'approved')
          and exists (select 1 from unnest(a.images) u where u like '%/' || storage.objects.name)
      ))
    )
  );

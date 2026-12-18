-- Ingeserve S.A.S · Fase 2 (solo Supabase): buckets PRIVADOS para documentos de activos e informes de inspección.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('asset-documents',    'asset-documents',    false, 15728640, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('inspection-reports', 'inspection-reports', false, 15728640, array['application/pdf'])
on conflict (id) do nothing;

-- Documentos del activo: ruta <propietario>/<activo>/<archivo>
create policy "adocs_storage_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'asset-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "adocs_storage_select" on storage.objects for select to authenticated
  using (bucket_id = 'asset-documents' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
    or public.is_asset_inspector(((storage.foldername(name))[2])::uuid)));
create policy "adocs_storage_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'asset-documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- Informes de inspección: ruta <activo>/<inspeccion>.pdf (solo el inspector asignado los sube; no se reescriben)
create policy "ireports_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'inspection-reports' and public.has_role('inspector')
    and public.is_asset_inspector(((storage.foldername(name))[1])::uuid));
create policy "ireports_select" on storage.objects for select to authenticated
  using (bucket_id = 'inspection-reports' and (
    public.is_admin()
    or public.is_asset_inspector(((storage.foldername(name))[1])::uuid)
    or public.is_asset_owner(((storage.foldername(name))[1])::uuid)));

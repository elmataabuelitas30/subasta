-- Ingeserve S.A.S · Fase 1 (solo Supabase): bucket PRIVADO para documentos de verificación.
-- Las cédulas, RUT, Cámara de Comercio, etc. nunca son públicos: solo su dueño y los administradores los ven.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('kyc-documents', 'kyc-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "kyc_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'kyc-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "kyc_select_own_or_admin" on storage.objects for select to authenticated
  using (bucket_id = 'kyc-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "kyc_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'kyc-documents' and (storage.foldername(name))[1] = auth.uid()::text);

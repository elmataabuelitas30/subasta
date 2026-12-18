-- Ingeserve S.A.S · Fases 4 y 5 (solo Supabase): bucket PRIVADO e inalterable para los PDF de los compromisos.
-- Ruta: <operación>/<archivo>.pdf. Solo las partes suben; no existen políticas de update ni delete (los archivos no se reescriben).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-documents', 'order-documents', false, 15728640, array['application/pdf'])
on conflict (id) do nothing;

create policy "odocs_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'order-documents' and public.is_order_party(((storage.foldername(name))[1])::uuid));
create policy "odocs_select" on storage.objects for select to authenticated
  using (bucket_id = 'order-documents' and public.can_view_order(((storage.foldername(name))[1])::uuid));

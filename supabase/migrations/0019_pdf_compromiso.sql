-- Ingeserve S.A.S · Auditoría: el PDF que respalda una aceptación no puede ser uno cualquiera.
-- Antes, quien llamaba directo a la API podía registrar una aceptación con una ruta y un hash inventados.
-- Ahora el registro exige: (1) la ruta con el formato que genera el servidor <operación>/v<versión>-<rol>-<marca de tiempo>.pdf,
-- (2) que el archivo exista en el bucket y lo haya subido quien acepta, y (3) que la ruta no se reutilice.
-- LÍMITE CONOCIDO: la base de datos no puede recalcular el SHA-256 del archivo; cerrar eso del todo exige que el servidor suba el PDF y
-- registre la aceptación con la clave service_role (pendiente de configurar). Ver docs/INFORME-AUDITORIA.md (BUG-013).
create unique index order_acceptances_pdf_path_uidx on public.order_acceptances (pdf_path);

create or replace function public.guard_acceptance_pdf() returns trigger
language plpgsql security definer set search_path = public as $$
declare v int; ok boolean := true;
begin
  select version into v from public.order_documents where id = new.document_id;
  if new.pdf_path !~ ('^' || new.order_id::text || '/v' || v::text || '-' || new.role || '-[0-9]{10,}\.pdf$') then
    raise exception 'Ruta del PDF inválida';
  end if;
  -- En Supabase el archivo debe existir en el bucket y pertenecer a quien acepta (en las pruebas locales no hay schema storage).
  if to_regclass('storage.objects') is not null then
    execute 'select exists (select 1 from storage.objects where bucket_id = $1 and name = $2 and owner_id = $3)'
      into ok using 'order-documents', new.pdf_path, new.user_id::text;
    if not ok then raise exception 'El PDF del compromiso no fue subido por quien acepta'; end if;
  end if;
  return new;
end $$;
create trigger order_acceptances_guard_pdf before insert on public.order_acceptances
  for each row execute function public.guard_acceptance_pdf();

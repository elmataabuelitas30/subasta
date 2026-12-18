-- Ingeserve S.A.S · El tema automático (sigue al dispositivo) es el predeterminado de todos los usuarios, nuevos y existentes.
-- Nadie queda obligado a elegir: «system» solo se cambia si la persona elige claro u oscuro.
update public.profiles set theme = 'system' where theme is null;
alter table public.profiles alter column theme set default 'system';

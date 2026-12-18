-- Borra TODOS los datos de prueba creados por prueba-datos.sql (solo lo marcado «[PRUEBA]» o con los ids de prueba).
delete from public.auctions where title like '[PRUEBA]%';
delete from public.assets where title like '[PRUEBA]%';
delete from public.seller_applications where user_id in ('aaaaaaaa-0000-4000-8000-0000000000b1', 'aaaaaaaa-0000-4000-8000-0000000000c1');
delete from auth.users where id in ('aaaaaaaa-0000-4000-8000-0000000000b1', 'aaaaaaaa-0000-4000-8000-0000000000c1');

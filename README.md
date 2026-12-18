# Ingeserve S.A.S · Subastas online

Next.js 16 + React 19 + Tailwind 4 + Supabase (Postgres, Auth, Storage, Realtime).
Toda la lógica crítica (pujas, cierre, permisos, anti-fraude) vive en **Postgres** (`supabase/migrations`), no en el navegador.

## Puesta en marcha

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecuta en orden `supabase/migrations/0001_core.sql` y `0002_supabase.sql`.
   (`0002` crea los buckets de fotos, activa Realtime y programa el cierre automático con `pg_cron`.)
3. En **Authentication → URL Configuration** pon `http://localhost:3000` como Site URL y añade
   `http://localhost:3000/auth/callback` a Redirect URLs. Deja activada la confirmación de correo.
4. `copy .env.example .env.local` y rellena la URL y las claves (Project Settings → API).
5. `npm install` y `npm run dev` → http://localhost:3000

### Primer administrador
Regístrate normalmente y luego, en el SQL Editor:
```sql
update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'tu@correo.com');
```

### Cierre automático y correos
- `pg_cron` ejecuta `tick_auctions()` cada minuto (cierra, elige ganador, avisa).
- Además la app lo invoca al cargar páginas y cuando una cuenta regresiva llega a 0.
- `/api/cron/tick` (protegido con `CRON_SECRET`, programado en `vercel.json`) también envía por correo las
  notificaciones pendientes si configuras `RESEND_API_KEY` y `EMAIL_FROM`.

## Pruebas de la base de datos
```
node scripts/test-db.mjs
```
Corre el esquema sobre Postgres real (PGlite) y verifica perfiles, publicación, pujas, límites, anti-sniping,
cierre automático, notificaciones, RLS/permisos, reportes y administración.

## Controles anti-fraude
Pujas solo por `place_bid()` (sin INSERT directo), el vendedor no puede pujar en lo suyo, no se puja contra uno mismo,
límite de 10 pujas/minuto, tope de 10× el precio actual, extensión de 2 min si pujan al final, límite de 10
publicaciones/hora, edición bloqueada con pujas, historial anonimizado, reportes con moderación y suspensión de cuentas.

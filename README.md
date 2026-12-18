# Ingeserve S.A.S · Subastas online

Next.js 16 + React 19 + Tailwind 4 + Supabase (Postgres, Auth, Storage, Realtime).
Toda la lógica crítica (pujas, cierre, permisos, anti-fraude) vive en **Postgres** (`supabase/migrations`), no en el navegador.

## Puesta en marcha

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, ejecuta en orden `supabase/migrations/0001_core.sql`, `0002_supabase.sql`, `0003_fase1_identidad.sql`, `0004_supabase_fase1.sql`, `0005_fase2_activos.sql`, `0006_supabase_fase2.sql` y `0007_fase3_motor.sql` `0008_ubicacion_subasta.sql`, `0009_fase45_compromiso.sql` `0010_supabase_fase45.sql` `0011_privacidad.sql` `0012_documentos.sql` `0013_vendedores.sql`, `0014_ocultar_reserva.sql` y `0015_anonimato_y_tiempo_real.sql`.
   (`0002` crea los buckets de fotos, activa Realtime y programa el cierre con `pg_cron`; `0004` crea el bucket privado de documentos de verificación.)
3. En **Authentication → URL Configuration** pon `http://localhost:3000` como Site URL y añade
   `http://localhost:3000/auth/callback` a Redirect URLs. Deja activada la confirmación de correo.
4. `copy .env.example .env.local` y rellena la URL y las claves (Project Settings → API).
5. `npm install` y `npm run dev` → http://localhost:3000

### Primer administrador general
Regístrate normalmente y luego, en el SQL Editor:
```sql
insert into public.user_roles (user_id, role)
select id, 'admin_general' from auth.users where email = 'tu@correo.com';
```
Desde **Admin → Datos de la empresa** diligencia NIT, dirección, contacto y cuenta bancaria (nada viene precargado).

### Roles
admin_general, admin_comercial, seller, buyer, inspector, auditor, operations. Se asignan en **Admin → Usuarios y roles**. El rol *seller* se otorga automáticamente al aprobar la verificación de quien indicó que quiere vender.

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


## Estado por fases
- **Fase 1 (hecha):** registro persona natural/jurídica, consentimientos (Ley 1581), roles, verificación de identidad con documentos privados, datos de empresa editables, auditoría inmutable con cadena de hashes.
- **Fase 2 (hecha):** categorías industriales con ficha técnica por categoría, activos con documentos de propiedad privados, revisión por el administrador, inspecciones (solicitud, asignación a un inspector, lista de verificación, informe PDF con hash SHA-256 en la auditoría). Solo se subastan activos aprobados (ajuste `require_asset_for_auction`). Rol `inspector`: asígnalo en Admin → Usuarios y roles.
- **Fase 3 (hecha):** pujas automáticas (máximo privado; se paga el segundo máximo + incremento), extensión de cierre configurable por subasta (30 s–30 min, tope 50), adjudicación condicionada (si no se alcanza la reserva el vendedor decide en 48 h) y auditoría del cierre/adjudicación.
- **Fases 4 y 5 (hechas, borrador legal):** cada subasta adjudicada abre una operación con el «Compromiso formal de compraventa» (versiones inmutables, aceptación del comprador y del vendedor con casilla + botón, PDF real con SHA-256 en un bucket inalterable, 11 estados, auditoría). El registro en Blockchain NO está simulado (Fase 6). Las condiciones (comisión, pago, entrega…) se configuran en Administración → Condiciones de compraventa; lo que falta se muestra como pendiente.
- Fases 6–9 (Blockchain, compromisos y firma, blockchain, pagos, disputas, despliegue): pendientes.
- Los textos legales son **borradores** y requieren revisión de un abogado colombiano.


## Diseño

Sistema visual sobrio (blanco, grises, tinta y un azul de acento; Inter). Paneles con menú lateral, formularios largos por pasos y confirmaciones en línea. La imagen del hero la aporta la empresa: coloca una foto con licencia en `public/hero.jpg`; sin ella se muestra un fondo neutro.

## Privacidad (Ley 1581 de 2012)

Aviso de cookies con tres opciones y cuatro categorías (opcionales apagadas por defecto; seguir navegando no es aceptar), historial de consentimientos en la base de datos, autorización de datos separada y obligatoria en el registro (más autorizaciones opcionales no premarcadas), panel «Privacidad y datos personales» (consultar, retirar autorizaciones, copia JSON, solicitudes de supresión/corrección), y recuperación de formularios en el navegador sin contraseñas, documentos ni datos bancarios (máx. 24 h). Textos legales: borradores sujetos a revisión de un abogado colombiano; NIT, dirección y correo de contacto se completan en Administración → Datos de la empresa. No hay analítica ni marketing instalados: las categorías existen y se respetan (`hasConsent()` en `lib/consent.ts`) cuando se agreguen.

## Documentos en PDF

Visor integrado (pdf.js) con zoom y botón «DESCARGAR DOCUMENTO PDF», PDF con logo, fecha de generación, identificador, versión y numeración de páginas; los compromisos llevan un código QR que apunta a `/verificar/<id>` (verificación pública sin datos personales, con la huella SHA-256 y el estado del registro Blockchain). «Mis documentos» (`/panel/documentos`) lista compromisos y documentos legales con su estado, y cada consulta o descarga queda en `document_downloads` (inmutable). Los PDF de políticas son borradores; el de términos y condiciones de uso no existe todavía.

## Roles y cuenta de vendedor

Todo usuario nuevo es **comprador**. Publicar activos y crear subastas exige el rol de vendedor, que solo se concede con la aprobación expresa de un administrador (`review_seller`) tras la solicitud «Solicitar cuenta de vendedor» (`/panel/solicitar-vendedor`) y con la verificación de identidad aprobada. El administrador puede aprobar, rechazar, pedir información, suspender la publicación, reactivar y revocar (`/admin/vendedores`); cada decisión se notifica y audita. La restricción está en PostgreSQL (`can_publish()` en las políticas RLS de `auctions` y `assets`), no solo en la interfaz.

## Auditoría de seguridad

`reserve_price`, `leader_id` y `winner_id` no son legibles por la API (permisos por columna); el vendedor consulta su reserva con `my_reserve_price()` y cada usuario su estado con `my_auction_state()`. El tiempo real se publica desde `auction_live` (solo precio, pujas, cierre y estado), no desde `auctions`, porque Realtime filtra por RLS y no por columnas. `public_profiles` solo muestra a quien tiene una publicación visible. Cabecera CSP y redirecciones `next` validadas.

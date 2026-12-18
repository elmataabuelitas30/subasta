# Informe de auditoría · INGESERVE S.A.S

Fecha: 2026-12-18. Entorno: servidor local contra el Supabase del proyecto (sin datos reales de subastas). Lo que no se ejecutó está marcado «NO PROBADO».

Hay dos fuentes: pruebas propias (API con clave anónima, rutas sin sesión, navegador con una cuenta de administrador de prueba, 247 pruebas de base de datos) y un informe de seguridad previo pegado por el usuario, que verifiqué contra el código y las migraciones.

## Errores encontrados

| ID | Error | Ubicación | Gravedad | Estado / solución |
|---|---|---|---|---|
| BUG-001 | `reserve_price` (mínimo secreto del vendedor) legible por cualquiera con la API (`GET /rest/v1/auctions?select=reserve_price`). Permitía pujar justo hasta el mínimo. | Tabla `auctions` | **Crítico** | Corregido en `0014_ocultar_reserva.sql` (permiso por columna, `has_reserve`, `my_reserve_price()`). Aplicado en Supabase y verificado con la clave anónima (`permission denied` al pedir `reserve_price`). |
| BUG-002 | El canal de tiempo real publicaba la fila completa de `auctions` (con `reserve_price`): Realtime filtra por RLS, no por columnas. | `BidPanel`, publicación `supabase_realtime` | **Crítico** | Corregido en `0015`: se publica `auction_live` (precio, pujas, cierre, estado) y `auctions` deja de publicarse. Aplicado; la publicación `supabase_realtime` ahora solo contiene `auction_live` y `notifications`. NO PROBADO con dos clientes reales. |
| BUG-003 | `leader_id` y `winner_id` públicos: cruzados con `public_profiles` revelaban el nombre del postor (rompe el anonimato). | `auctions`, `public_profiles` | **Alto** | Corregido en `0015`: columnas ocultas; `my_auction_state()`, `my_won_auctions()`, etc. devuelven solo lo propio. App actualizada (`BidPanel`, panel, operaciones). |
| BUG-004 | `public_profiles` listaba nombre e id de todos los usuarios (enumeración de datos personales). | Vista `public_profiles` | **Alto** | Corregido en `0015`: solo vendedores con publicación visible. |
| BUG-005 | La aprobación de la verificación concedía el rol de vendedor automáticamente si el usuario marcó «quiero vender». | Trigger `profile_after_update` | **Alto** | Corregido en `0013` (aplicado): el rol solo se concede con `review_seller('approve')`. |
| BUG-006 | Sin cabecera CSP. | Respuestas HTTP | Medio | Corregido en `next.config.ts` (`script-src` con `'unsafe-inline'` porque Next inyecta scripts; bloquea orígenes ajenos, objetos y marcos). Verificada la cabecera; el visor PDF y el aviso de cookies siguen cargando. |
| BUG-007 | Redirección abierta con `next=/\evil.com` (la validación solo rechazaba `//`). | `signIn`, `/auth/callback` | Medio | Corregido: se rechazan `\`, `//` y saltos de línea. |
| BUG-008 | Las acciones de administrador (`adminSetSuspended`, `adminSetAuctionStatus`, `adminResolveReport`) y `cancelAuction` no comprobaban permisos en el servidor (solo RLS). | `app/actions/auctions.ts` | Bajo | Corregido: comprobación de administrador y de dueño. |
| BUG-009 | Cabecera `X-Powered-By` expuesta. | Respuestas HTTP | Bajo | Corregido (`poweredByHeader: false`). |
| BUG-010 | `/inspector` responde 404 a un administrador sin rol de inspector (la página existe solo para ese rol). | Navegación | Bajo | Comportamiento esperado; sin cambios. |
| BUG-011 | El secreto del cron se comparaba con `!==`. | `/api/cron/tick` | Bajo | Corregido con `timingSafeEqual`. |
| BUG-012 | El código QR y los correos usan el encabezado `Host` si falta `NEXT_PUBLIC_SITE_URL`. | `acceptCommitment`, `siteUrl()` | Bajo | **Sin corregir**: definir `NEXT_PUBLIC_SITE_URL` en producción. |
| BUG-013 | `accept_commitment` recibe `p_sha256` y `p_path` desde el cliente: una parte podría llamar la función directamente con una huella falsa. | RPC `accept_commitment` | **Alto** (riesgo) | **Sin corregir.** Solución propuesta: ejecutar la aceptación solo con la clave `service_role` desde el servidor y verificar en `storage.objects` que el archivo existe. Requiere la clave secreta de Supabase. |
| BUG-014 | `tick_auctions()` ejecutable por `anon` (cualquiera fuerza el cierre de subastas vencidas). | Función SQL | Bajo | Aceptado: efecto previsto, idempotente. |

## Resultados de las pruebas

Ejecutadas y exitosas:
- 247 pruebas de base de datos (PGlite): pujas, incrementos, cierre, concurrencia por `FOR UPDATE`, reserva oculta, líder/ganador ocultos, roles, solicitud de vendedor, privacidad, compromiso, documentos, auditoría encadenada.
- Con la clave anónima: tablas sensibles (`orders`, `order_*`, `seller_applications`, `data_requests`, `cookie_consents`, `document_downloads`) rechazan con `42501`; `profiles`, `user_roles`, `user_documents`, `consents`, `notifications`, `bids`, `audit_logs` devuelven vacío; los buckets `kyc-documents`, `order-documents` y `asset-documents` no listan nada; `export_my_data` exige sesión.
- Rutas sin sesión: `/panel`, `/admin`, `/vender` redirigen a `/login`; `/api/privacidad/export` y `/api/documentos/compromiso/<id>` responden 401.
- Registro por correo con confirmación obligatoria (`mailer_autoconfirm: false`).
- `npm audit --omit=dev`: 0 vulnerabilidades. Sin `dangerouslySetInnerHTML` ni `eval`. Las claves secretas no están en git (solo `.env.example`).
- Recorrido autenticado de 37 URLs: sin enlaces rotos ni errores de servidor (solo `/inspector`, ver BUG-010). Sin errores de consola en la página de inicio.
- Inicio de sesión, visor PDF, aviso de cookies y panel de privacidad probados en el navegador (ver sesiones anteriores).

## NO PROBADO (no pude ejecutarlo)

- Pujas simultáneas con varios navegadores y el tiempo real de extremo a extremo.
- Compras reales: no hay subastas con ganador en la base real; el PDF de un compromiso real y su QR no se han visto.
- Registro de un usuario nuevo, correo de verificación, recuperación de contraseña, fuerza bruta en el login, manipulación de cookies de sesión.
- Auditoría visual y responsive completa (móvil, tablet) y mediciones de rendimiento: no se ejecutó una pasada sistemática; solo se vieron páginas sueltas.
- IA: no existe todavía.

## Riesgos que requieren revisión humana

- Textos legales: son borradores; un abogado colombiano debe revisarlos antes de operar.
- BUG-013 (huella del PDF enviada por el cliente) y la clave `service_role` (aún vacía en `.env.local`).
- La CSP usa `'unsafe-inline'` en scripts; para una CSP estricta se necesitan nonces.
- Contraseña de la cuenta de prueba de administrador: está en `.test-admin.txt` (no se sube a git); conviene cambiarla antes de producción.


## Actualización · revisión del informe de seguridad pegado

Todos los puntos de ese informe ya estaban resueltos en 0014/0015 y en el código (BUG-001, 002, 007, 008, 009, 010 y `tick_auctions` documentado). Lo que seguía abierto era la subida libre al bucket `order-documents`; se endurece con `0019_pdf_compromiso.sql`:

- La ruta del PDF debe tener el formato que genera el servidor (`<operación>/v<versión>-<rol>-<marca>.pdf`), no se puede reutilizar y, en Supabase, el archivo debe existir en el bucket subido por quien acepta.
- **Riesgo residual:** la base de datos no puede recalcular el SHA-256 del archivo. Cerrarlo del todo exige que el servidor suba el PDF y registre la aceptación con la clave `service_role` (aún vacía en `.env.local`).
- Historial de git revisado: `.env*` y `.test-admin.txt` nunca se subieron y no hay claves en el código.

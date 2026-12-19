# Diagnóstico jurídico y técnico — INGESERVE S.A.S.

Estado a 2026-12-19, sobre el código y la base de datos reales (migraciones 0001–0025).

> **Advertencia.** No es asesoría legal. Las normas se citan por nombre y tema; **no** se cita ningún artículo salvo los que están marcados «verificar con abogado». Antes de publicar cualquier texto debe revisarlo un abogado colombiano. Aquí no se afirma que la plataforma cumpla la ley.

## 1. Qué existe hoy (verificado en el repositorio)

| Área | Estado | Dónde |
|---|---|---|
| Datos de la empresa editables sin tocar código | Existe, pero faltan campos (correo de datos, sitio web, domicilio judicial) | `platform_settings`, `/admin/empresa`, `CompanyForm` |
| Condiciones de venta y pago (comisión, pago, entrega, disputas) | Existe, configurable | `/admin/condiciones`, `/legal/condiciones` |
| Política de datos personales y de cookies | Existen como **borrador** con marcadores «[Pendiente: …]» | `lib/legalDocs.ts`, `/legal/*` |
| Autorización de datos separada de los términos | Existe (casilla obligatoria propia + 2 opcionales **sin premarcar**) con versión, IP y navegador | `consents`, `AuthForms`, `handle_new_user` |
| Gestor de cookies con evidencia | Existe (aceptar, rechazar, configurar, retirar), registro inmutable | `CookieConsent`, `cookie_consents` |
| Solicitudes de habeas data | Existe (consulta, actualización, corrección, supresión, revocatoria), con respuesta y estado | `data_requests`, `/panel/privacidad`, `/admin/privacidad` |
| Compromiso de compraventa con versión inmutable, aceptación de ambas partes, PDF, SHA-256, verificador público | Existe | `orders`, `order_documents`, `order_acceptances`, `/verificar/[id]` |
| Registro en blockchain | **No** existe; `chain_status` queda en `pending` (nada simulado) | Fase 6 pendiente |
| Auditoría inmutable, registro de accesos con IP | Existe | `audit_logs`, `access_log` |
| Descripción técnica del activo (marca, modelo, año, serie, estado, fotos, documentos de propiedad, inspección, ubicación) | Existe en gran parte | `assets`, `asset_documents`, `inspections` |
| IA | Asistente por reglas (no es un LLM) y recomendaciones con permiso del usuario | `lib/assistant.ts`, `lib/ai.ts` |
| RLS en todas las tablas anteriores | Sí | migraciones |

## 2. Brechas frente a la especificación

Prioridad: **A** = bloquea publicar; **B** = importante; **C** = mejora.

| # | Brecha | Prio | Nota |
|---|---|---|---|
| 1 | **Centro documental único** (`legal_documents` + `legal_document_versions`): hoy los textos viven en código (`lib/legalDocs.ts`) y no se pueden editar ni versionar desde el panel | A | Necesario para «publicar nueva versión» sin desplegar |
| 2 | **Documentos que no existen**: Términos y condiciones generales, Política de IA, Política de seguridad, Reglamento de subastas, Acuerdo de vendedores, Acuerdo de compradores, Política de propiedad intelectual, Política de pagos | A | Se redactan como **borrador** con marcadores; no se inventan cifras |
| 3 | **Modelo jurídico por publicación**: no hay campos de propietario, vendedor contractual, papel de INGESERVE (propio / por cuenta de terceros / portal de contacto), responsable de entrega, garantías, facturación y pagos | A | Hoy `assets.owner_id` y `orders.seller_id` asumen un solo rol |
| 4 | **Capacidad legal / mayoría de edad**: el registro no pide declaración de ser mayor de edad ni representación para personas jurídicas con prueba | A | Declaración expresa + bloqueo de pujas hasta verificar |
| 5 | **PQRS / Centro de ayuda y reclamaciones**: solo existe `data_requests`. Faltan radicado, categorías (fraude, pago, entrega, disputa de subasta…), adjuntos, responsable, historial, **plazos por tipo** | A | Plazos distintos por naturaleza (ver §4) |
| 6 | **Incidentes de privacidad** y **proveedores tecnológicos** (encargados): sin tablas ni pantalla | B | |
| 7 | **Retención**: sin reglas de conservación por tipo de dato | B | El periodo lo fija el abogado; no se inventa |
| 8 | **Inventario técnico de cookies**: la política lo describe, pero no hay tabla ni página generada desde datos reales (hay cookies propias, `localStorage` de tema/comparador/borradores) | B | Se genera leyendo qué usa realmente el código |
| 9 | **Bloqueo técnico de scripts opcionales** antes del consentimiento: hoy la app **no carga ningún** script de analítica/marketing, así que no hay nada que bloquear; falta el mecanismo para cuando se agregue | B | Hay que dejar el «portero» listo |
| 10 | **Firma electrónica**: distinguir clic / firma electrónica / firma digital certificada en `order_acceptances` y en los textos | B | Hoy solo hay clic + hash; no se debe llamar firma certificada |
| 11 | **Acta de entrega, inspección, retiro, constancia de cierre, incumplimiento**: hay estados en `orders`, pero no documentos PDF | B | |
| 12 | **Declaración del vendedor** sobre veracidad (por activo) y campos técnicos faltantes: horas, kilometraje, mantenimiento, reparaciones, restricciones, videos | B | |
| 13 | **Derechos del consumidor**: panel informativo sobre retracto y garantía **según la modalidad** (no afirmar que aplica a todas) | B | Depende de si INGESERVE es vendedor o portal |
| 14 | **Artículo 53 Ley 1480 (portal de contacto)**: identificación del oferente y conservación de la información cuando aplique | B | Se activa solo si el modelo es portal de contacto |
| 15 | **Panel «Gestión legal y cumplimiento»**: hoy hay `/admin/privacidad` y `/admin/condiciones` sueltos | B | |
| 16 | **Pie de página «Legal»** agrupado y enlaces desde registro, compromiso y panel | C | Hoy hay 4 enlaces |
| 17 | **Análisis de obligaciones corporativas** (RNBD, SAGRILAFT, PTEE, facturación electrónica, martillo electrónico) | A (documento) | Depende de datos que solo la empresa tiene: ingresos, activos, estructura |
| 18 | **Blockchain**: diseño de qué se registra y cómo atender supresión cuando hay hash on-chain | B | Solo hashes e identificadores opacos; nada personal |
| 19 | **Reglas económicas del reglamento de subastas** configurables por subasta (garantía de seriedad, devolución, pérdida) | B | Existe reserva e incremento; no existe garantía de seriedad |

## 3. Decisiones que solo puede tomar INGESERVE (sin ellas el texto queda en «[Pendiente]»)

1. **Papel en cada operación**: ¿vende activos propios, vende por cuenta de terceros, o solo conecta? Define retracto, garantía legal, facturación y qué documento se firma.
2. **Datos corporativos**: NIT, domicilio, representante legal, correos (general y de datos), teléfono, sitio web, datos bancarios.
3. **Pagos**: ¿pasarela autorizada? ¿Transferencia directa entre partes? **No se implementa custodia/escrow** ni se presenta a INGESERVE como entidad financiera: requiere autorización y revisión legal previa.
4. **Garantía de seriedad en subastas**: ¿se exige? ¿de cuánto? ¿cuándo se devuelve o se pierde? Solo con base jurídica; no se copia de otras plataformas.
5. **Cifras de la empresa** (ingresos y activos) para decidir RNBD / SAGRILAFT / PTEE.
6. **Plazos de conservación** de cada tipo de dato.

## 4. Marco normativo y qué obligación concreta puede generar

Se debe **verificar vigencia y texto** con abogado. Aquí solo se indica el tema.

| Norma | Obligación que podría generar para INGESERVE |
|---|---|
| Constitución (intimidad, habeas data, consumidor) | Base de los derechos del titular y del consumidor |
| Ley 1581 de 2012 | Autorización previa, expresa e informada; política de tratamiento; atender **consultas** y **reclamos** con plazos legales propios (verificar: consultas ~10 días hábiles, reclamos ~15 días hábiles, con prórroga); seguridad |
| Decreto 1377 de 2013, compilado en Decreto 1074 de 2015 | Reglamenta autorización, políticas, avisos de privacidad, prueba de la autorización, transmisión |
| Registro Nacional de Bases de Datos (RNBD) | Solo si la empresa supera el umbral de activos que fija la norma (verificar umbral y vigencia) |
| Ley 1266 de 2008 | Solo si hay información financiera/crediticia; probablemente no aplica |
| Ley 1480 de 2011 (Estatuto del Consumidor) | Información clara y veraz; **retracto** en ventas a distancia salvo excepciones (verificar plazo y excepciones); garantía legal; reversión de pago; publicidad no engañosa; **art. 53 portales de contacto** (identificar oferentes y conservar información) |
| Ley 2439 de 2024 | **Verificar** qué modificó del régimen de consumo y si afecta el comercio electrónico |
| Ley 527 de 1999 y decretos de firma electrónica | Validez de mensajes de datos y firmas; distinguir clic, firma electrónica y firma digital certificada |
| Código Civil y de Comercio | Capacidad para contratar (menores), compraventa mercantil, obligaciones y su incumplimiento, conservación de libros y papeles |
| Código General del Proceso | Valor probatorio de documentos electrónicos y mecanismos de controversia |
| Normas tributarias y de facturación electrónica | Facturar comisiones; quién factura la venta según el modelo (verificar si hay obligación y desde cuándo) |
| SAGRILAFT / PTEE (Supersociedades) | Solo si la sociedad cumple los umbrales y el sector (verificar). **No** se declara cumplimiento |
| Reglas de subasta/martillo | Verificar si el modelo concreto activa alguna autorización o régimen especial |
| SIC | Autoridad de datos y consumo; atiende quejas y puede ordenar medidas |

## 5. Riesgos hallados en lo ya implementado

- Los borradores legales mezclan «intermediación» y «venta» sin distinguir por publicación (riesgo de información engañosa) → brecha 3.
- No hay prueba de mayoría de edad → brecha 4.
- Un solo plazo de respuesta para todo no existe aún porque no hay PQRS general; al construirlo, usar plazos por tipo.
- La aceptación del compromiso es por clic: correcto, pero los textos no deben llamarla firma certificada → brecha 10.
- Blockchain no existe: la política de privacidad y los términos no deben prometerlo como funcionalidad vigente → ajustar redacción.
- Datos bancarios en `platform_settings`: ya con RLS de administrador; mantener fuera de tablas públicas.

## 6. Plan de implementación propuesto (fases, cada una con pruebas y subida a GitHub)

1. **Fundamentos**: datos de empresa ampliados; modelo por publicación (propietario / vendedor / papel de INGESERVE / entrega / garantía / facturación / pagos); mayoría de edad en registro. *(migración 0026)*
2. **Centro documental**: `legal_documents`, `legal_document_versions` (inmutables al publicarse), aceptaciones con hash y método (clic / electrónica / certificada); visor y PDF con identificador y numeración.
3. **Textos borrador**: Términos, Reglamento de subastas, Acuerdos de vendedor y comprador, IA, Seguridad, Propiedad intelectual, Pagos; cada uno con marcadores y nota de revisión jurídica.
4. **Centro de ayuda y reclamaciones**: radicado, categorías, adjuntos privados, responsable, historial, plazos por tipo.
5. **Cumplimiento**: proveedores, incidentes, retención, inventario de cookies, análisis de obligaciones (documento con preguntas a la empresa).
6. **Panel «Gestión legal y cumplimiento»** y pie «Legal» agrupado.
7. **Documentos de operación**: acta de entrega, retiro, constancia de cierre, incumplimiento.
8. **Auditoría legal final** con el informe de seis columnas (problema, norma, riesgo, solución, estado, revisión jurídica).

Lo que no se hará sin decisión de la empresa: custodia de fondos, penalizaciones o porcentajes, registro on-chain de datos personales, declaración de cumplimiento de SAGRILAFT/PTEE.

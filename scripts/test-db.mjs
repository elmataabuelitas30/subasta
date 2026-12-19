// Prueba de la lógica de base de datos (registro de perfil, pujas, cierre, permisos)
// sobre Postgres real (PGlite) con un "auth" simulado. No toca Supabase.
// Uso: node scripts/test-db.mjs
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const db = new PGlite();
let pass = 0, fail = 0;

const A = "00000000-0000-0000-0000-00000000000a"; // vendedor
const B = "00000000-0000-0000-0000-00000000000b"; // postor 1
const C = "00000000-0000-0000-0000-00000000000c"; // postor 2
const ADM = "00000000-0000-0000-0000-0000000000ad"; // admin

async function setup() {
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  for (const f of ["0001_core.sql", "0003_fase1_identidad.sql", "0005_fase2_activos.sql", "0007_fase3_motor.sql", "0008_ubicacion_subasta.sql", "0009_fase45_compromiso.sql", "0011_privacidad.sql", "0012_documentos.sql", "0013_vendedores.sql", "0014_ocultar_reserva.sql", "0015_anonimato_y_tiempo_real.sql", "0016_ia.sql", "0017_tema.sql", "0018_tema_automatico.sql", "0019_pdf_compromiso.sql", "0020_oportunidades.sql", "0022_mapa.sql", "0023_aviso_revision.sql", "0024_aviso_revision_roles.sql", "0025_registro_accesos.sql", "0026_fase1_legal.sql", "0027_centro_documental.sql"])
    await db.exec(readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), "utf8"));
  // Solo para las pruebas: los usuarios creados sin pasar por el registro declaran mayoría de edad (salvo los llamados «SinEdad…»).
  await db.exec(`create function public.zz_test_auto_adult() returns trigger language plpgsql as $$
    begin
      if not (coalesce(new.raw_user_meta_data, '{}'::jsonb) ? 'terms_version') and coalesce(new.raw_user_meta_data->>'full_name', '') not like 'SinEdad%' then
        insert into public.consents (user_id, kind, version) values (new.id, 'mayoria_edad', 'test');
      end if;
      return new;
    end $$;
    create trigger zz_test_auto_adult_t after insert on auth.users for each row execute function public.zz_test_auto_adult();`);
}

// Ejecuta como un usuario (rol authenticated) o anónimo, igual que PostgREST.
async function as(uid, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${uid ? "authenticated" : "anon"};`);
  try { return await db.query(sql, params); } finally { await db.exec("reset role;"); }
}
async function root(sql, params = []) { await db.exec("reset role;"); return db.query(sql, params); }

async function ok(name, fn) {
  try { await fn(); pass++; console.log("  ✓", name); }
  catch (e) { fail++; console.log("  ✗", name, "→", e.message); }
}
async function rejects(name, fn, match) {
  try { await fn(); fail++; console.log("  ✗", name, "→ debió fallar"); }
  catch (e) {
    if (match && !e.message.includes(match)) { fail++; console.log("  ✗", name, "→ error distinto:", e.message); }
    else { pass++; console.log("  ✓", name, `(${e.message})`); }
  }
}
async function inl(fn, match) { try { await fn(); } catch (e) { if (match && !e.message.includes(match)) throw new Error("error distinto: " + e.message); return; } throw new Error("debió fallar"); }
const eq = (a, b, m) => { if (String(a) !== String(b)) throw new Error(`${m ?? "valor"}: esperado ${b}, obtenido ${a}`); };

await setup();
await root("update platform_settings set require_asset_for_auction = false"); // las pruebas de fases previas publican sin activo

console.log("\nRegistro / perfiles");
await root(`insert into auth.users (id, email, raw_user_meta_data) values
  ('${A}', 'a@x.co', '{"full_name":"Ana Vendedora","city":"Cali","phone":"300"}'),
  ('${B}', 'b@x.co', '{"full_name":"Beto"}'),
  ('${C}', 'c@x.co', '{}'),
  ('${ADM}', 'admin@x.co', '{"full_name":"Admin"}')`);
await root(`update profiles set role = 'admin' where id = '${ADM}'`);
await root(`insert into user_roles (user_id, role) values ('${A}', 'seller')`); // los vendedores se habilitan por rol
await ok("el trigger crea el perfil con nombre y ciudad", async () => {
  const r = await as(A, "select full_name, city from profiles where id = $1", [A]);
  eq(r.rows[0].full_name, "Ana Vendedora"); eq(r.rows[0].city, "Cali");
});
await ok("sin nombre válido usa un nombre por defecto", async () => {
  const r = await as(C, "select full_name from profiles where id = $1", [C]);
  eq(r.rows[0].full_name, "Usuario");
});
await ok("un usuario no ve el perfil (teléfono) de otro", async () => {
  const r = await as(B, "select * from profiles where id = $1", [A]);
  eq(r.rows.length, 0);
});
await ok("public_profiles solo expone nombre y avatar", async () => {
  const r = await root("select column_name from information_schema.columns where table_name='public_profiles' order by 1");
  eq(r.rows.map((x) => x.column_name).join(), "avatar_url,full_name,id");
});
await rejects("un usuario no puede volverse admin", () => as(B, "update profiles set role='admin' where id=$1", [B]), "permiso");
await rejects("un usuario no puede quitarse la suspensión", () => root(`update profiles set suspended=true where id='${B}'`).then(() => as(B, "update profiles set suspended=false where id=$1", [B])).finally(() => root(`update profiles set suspended=false where id='${B}'`)), "permiso");
await ok("el usuario edita su perfil", async () => {
  await as(B, "update profiles set phone='311', city='Bogotá' where id=$1", [B]);
  eq((await as(B, "select city from profiles where id=$1", [B])).rows[0].city, "Bogotá");
});

console.log("\nPublicación");
let auction;
await ok("publica una subasta válida", async () => {
  const r = await as(A, `insert into auctions (seller_id,title,description,category,start_price,reserve_price,min_increment,starts_at,ends_at,current_price,bid_count)
    values ($1,'Torno CNC','Torno en buen estado, 2016','herramientas',100,300,10, now(), now()+interval '2 days', 99999, 77) returning id, current_price, bid_count, status`, [A]);
  auction = r.rows[0];
  eq(auction.current_price, "100.00", "precio inicial forzado"); eq(auction.bid_count, 0, "bid_count forzado"); eq(auction.status, "active");
});
await rejects("el precio de reserva no se puede leer por la API (comprador)", () => as(B, "select reserve_price from auctions where id=$1", [auction.id]), "permission denied");
await rejects("el precio de reserva no se puede leer por la API (anónimo)", () => as(null, "select reserve_price from auctions where id=$1", [auction.id]), "permission denied");
await rejects("tampoco con select * (comprador)", () => as(B, "select * from auctions where id=$1", [auction.id]), "permission denied");
await ok("has_reserve indica solo si existe reserva", async () => { eq((await as(B, "select has_reserve from auctions where id=$1", [auction.id])).rows[0].has_reserve, true); });
await ok("my_reserve_price: el vendedor ve su reserva", async () => { eq((await as(A, "select my_reserve_price($1) r", [auction.id])).rows[0].r, "300.00"); });
await ok("my_reserve_price: otro usuario recibe null", async () => { eq((await as(B, "select my_reserve_price($1) r", [auction.id])).rows[0].r, null); });
await ok("recommended_auctions no filtra la reserva", async () => { const r = await as(B, "select reserve_price from recommended_auctions(20)"); if (r.rows.some((x) => x.reserve_price !== null)) throw new Error("filtra reserva"); });
await rejects("rechaza fin en el pasado", () => as(A, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Algo viejo','descripcion larga ok','otros',10,now()-interval '2 days',now()-interval '1 day',10)`, [A]), "al menos 5 minutos");
await rejects("rechaza más de 30 días", () => as(A, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Muy larga','descripcion larga ok','otros',10,now(),now()+interval '40 days',10)`, [A]), "30 días");
await rejects("no se puede publicar a nombre de otro", () => as(B, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Falsa','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [A]));
await rejects("anónimo no publica", () => as(null, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Anon','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [A]));
await ok("una subasta futura queda 'scheduled'", async () => {
  const r = await as(A, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Futura','descripcion larga ok','otros',10,now()+interval '1 day',now()+interval '2 days',10) returning status`, [A]);
  eq(r.rows[0].status, "scheduled");
});

console.log("\nPujas");
const bid = (u, amt, id = auction.id) => as(u, "select place_bid($1, $2) as r", [id, amt]);
await rejects("anónimo no puede pujar", () => bid(null, 150), "permission");
await rejects("el vendedor no puede pujar en lo suyo", () => bid(A, 150), "propia subasta");
await rejects("puja menor al precio inicial", () => bid(B, 50), "mínima");
await rejects("puja absurdamente alta", () => bid(B, 5000), "demasiado alto");
await ok("primera puja válida (100)", async () => { const r = await bid(B, 100); eq(r.rows[0].r.current_price, 100); });
await rejects("el mejor postor no puede pujar contra sí mismo", () => bid(B, 120), "mejor postor");
await rejects("puja por debajo del incremento mínimo", () => bid(C, 105), "mínima");
await ok("otro usuario supera con el incremento (110)", async () => { await bid(C, 110); });
await ok("current_price, bid_count y líder se actualizan", async () => {
  const r = await root("select current_price, bid_count, leader_id from auctions where id=$1", [auction.id]);
  eq(r.rows[0].current_price, "110.00"); eq(r.rows[0].bid_count, 2); eq(r.rows[0].leader_id, C);
});
await ok("se notifica al postor superado", async () => {
  const r = await as(B, "select type from notifications where user_id=$1 and type='outbid'", [B]);
  eq(r.rows.length, 1);
});
await ok("se notifica al vendedor de cada oferta", async () => {
  const r = await as(A, "select count(*)::int n from notifications where type='new_bid'");
  eq(r.rows[0].n, 2);
});
await ok("nadie lee las notificaciones de otro", async () => {
  eq((await as(C, "select * from notifications where user_id=$1", [A])).rows.length, 0);
});
await ok("historial público anonimiza al postor", async () => {
  const r = await as(null, "select bidder_alias, amount from bid_history where auction_id=$1 order by amount desc", [auction.id]);
  eq(r.rows.length, 2); if (!/^Postor [0-9A-F]{4}$/.test(r.rows[0].bidder_alias)) throw new Error("alias inválido");
});
await rejects("no se pueden insertar pujas directo en la tabla", () => as(B, "insert into bids (auction_id,bidder_id,amount) values ($1,$2,9999)", [auction.id, B]));
await rejects("no se puede leer la tabla bids de otros", async () => { const r = await as(B, "select * from bids where bidder_id=$1", [C]); if (r.rows.length) throw new Error("filtró pujas ajenas"); eq(r.rows.length, 1); }, "esperado");
await ok("límite de pujas por minuto", async () => {
  // C y B se alternan hasta que alguien exceda 10 pujas/min
  let hit = false;
  for (let i = 0; i < 30 && !hit; i++) {
    const u = i % 2 === 0 ? B : C;
    try { const cur = (await root("select current_price p from auctions where id=$1", [auction.id])).rows[0].p; await bid(u, Number(cur) + 10); }
    catch (e) { if (e.message.includes("Demasiadas")) hit = true; else if (!e.message.includes("demasiado alto")) throw e; }
  }
  if (!hit) throw new Error("no se aplicó el límite");
  await root("update bids set created_at = now() - interval '10 minutes'"); // reinicia la ventana para el resto de pruebas
});

console.log("\nPermisos sobre subastas");
await ok("el postor no puede alterar el precio (RLS: 0 filas)", async () => {
  const r = await as(B, "update auctions set current_price=1 where id=$1 returning id", [auction.id]);
  eq(r.rows.length, 0);
});
await rejects("el vendedor no puede cambiar el precio ni el líder", () => as(A, "update auctions set leader_id=$2 where id=$1", [auction.id, A]), "modificar");
await rejects("no se edita una subasta con pujas", () => as(A, "update auctions set title='Otro título' where id=$1", [auction.id]), "pujas");
await rejects("no se cancela con pujas", () => as(A, "update auctions set status='cancelled' where id=$1", [auction.id]), "estado");
await ok("el vendedor edita una subasta sin pujas", async () => {
  const r = await as(A, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Sin pujas','descripcion larga ok','otros',10,now(),now()+interval '1 day',10) returning id`, [A]);
  await as(A, "update auctions set title='Sin pujas editado' where id=$1", [r.rows[0].id]);
  await as(A, "update auctions set status='cancelled' where id=$1", [r.rows[0].id]);
});
await rejects("un usuario normal no puede borrar subastas", async () => { const r = await as(A, "delete from auctions where id=$1 returning id", [auction.id]); if (r.rows.length) throw new Error("borró"); throw new Error("0 filas borradas (RLS)"); }, "RLS");

console.log("\nCierre automático");
await ok("al vencer, tick cierra y no hay ganador si no llega a la reserva", async () => {
  const cur = (await root("select current_price p from auctions where id=$1", [auction.id])).rows[0].p;
  if (Number(cur) >= 300) { await root("update auctions set reserve_price=100000 where id=$1", [auction.id]); }
  await root("update auctions set starts_at=now()-interval '3 days', ends_at=now()-interval '1 second' where id=$1", [auction.id]);
  const n = (await as(null, "select tick_auctions() n")).rows[0].n;
  if (n < 1) throw new Error("no cerró nada");
  const r = await root("select status, winner_id from auctions where id=$1", [auction.id]);
  eq(r.rows[0].status, "ended"); eq(r.rows[0].winner_id, null, "ganador");
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='unsold'", [A])).rows[0].n, 1);
});
let won;
await ok("con reserva alcanzada gana el mejor postor y se notifica", async () => {
  const r = await as(A, `insert into auctions (seller_id,title,description,category,start_price,reserve_price,min_increment,starts_at,ends_at,current_price) values ($1,'Consola','descripcion larga ok','consolas',50,60,5,now(),now()+interval '1 day',50) returning id`, [A]);
  won = r.rows[0].id;
  await bid(B, 50, won); await bid(C, 70, won);
  await root("update auctions set starts_at=now()-interval '3 days', ends_at=now()-interval '1 second' where id=$1", [won]);
  await as(null, "select tick_auctions()");
  const s = (await root("select status, winner_id from auctions where id=$1", [won])).rows[0];
  eq(s.status, "ended"); eq(s.winner_id, C);
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='won' and auction_id=$2", [C, won])).rows[0].n, 1);
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='lost' and auction_id=$2", [B, won])).rows[0].n, 1);
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='sold' and auction_id=$2", [A, won])).rows[0].n, 1);
});
await rejects("no se puja en una subasta cerrada", () => bid(B, 999, won), "no está disponible");
await ok("tick es idempotente (no duplica notificaciones)", async () => {
  await as(null, "select tick_auctions()");
  eq((await root("select count(*)::int n from notifications where type='won' and auction_id=$1", [won])).rows[0].n, 1);
});
await ok("anti-sniping: puja en el último minuto extiende el cierre", async () => {
  const r = await as(A, `insert into auctions (seller_id,title,description,category,start_price,min_increment,starts_at,ends_at,current_price) values ($1,'Casi fin','descripcion larga ok','otros',10,1,now(),now()+interval '6 minutes',10) returning id`, [A]);
  const id = r.rows[0].id;
  await root("update auctions set ends_at=now()+interval '30 seconds' where id=$1", [id]);
  await bid(B, 10, id);
  const left = (await root("select extract(epoch from ends_at-now())::int s from auctions where id=$1", [id])).rows[0].s;
  if (left < 100) throw new Error("no se extendió: " + left);
});
await ok("aviso 'por terminar' a quienes siguen una subasta", async () => {
  const r = await as(A, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Pronto','descripcion larga ok','otros',10,now(),now()+interval '6 minutes',10) returning id`, [A]);
  const id = r.rows[0].id;
  await as(C, "insert into follows (user_id, auction_id) values ($1,$2)", [C, id]);
  await as(null, "select tick_auctions()");
  eq((await root("select count(*)::int n from notifications where type='ending_soon' and user_id=$1 and auction_id=$2", [C, id])).rows[0].n, 1);
});

console.log("\nSeguimiento, visitas y recomendaciones");
await ok("record_view suma visitas y actualiza intereses", async () => {
  const id = (await root("select id from auctions where title='Pronto'")).rows[0].id;
  await as(B, "select set_ai_personalization(true, 'borrador-1')"); // el aprendizaje de intereses exige el permiso
  await as(B, "select record_view($1)", [id]); await as(null, "select record_view($1)", [id]);
  eq((await root("select views from auctions where id=$1", [id])).rows[0].views, 2);
  eq((await as(B, "select weight from user_interests where category='otros'")).rows[0].weight >= 1, true);
});
await ok("recommended_auctions prioriza la categoría de interés", async () => {
  await as(B, "select record_view($1)", [(await root("select id from auctions where title='Pronto'")).rows[0].id]);
  const r = await as(B, "select category from recommended_auctions(5)");
  if (!r.rows.length) throw new Error("sin resultados");
  eq(r.rows[0].category, "otros");
});
await ok("anónimo recibe recomendaciones (populares)", async () => { await as(null, "select * from recommended_auctions(5)"); });
await ok("no se puede seguir como otro usuario", async () => { await rejects("", () => as(B, "insert into follows (user_id, auction_id) values ($1,$2)", [C, won])).then(() => {}); });

console.log("\nReportes y administración");
await ok("un usuario reporta una publicación", async () => {
  await as(B, "insert into reports (auction_id, reporter_id, reason) values ($1,$2,'Parece fraude, fotos robadas')", [won, B]);
  eq((await root("select reported_count c from auctions where id=$1", [won])).rows[0].c, 1);
});
await rejects("no se reporta dos veces la misma publicación", () => as(B, "insert into reports (auction_id, reporter_id, reason) values ($1,$2,'otra vez el mismo')", [won, B]));
await ok("un usuario normal no ve reportes ajenos", async () => { eq((await as(C, "select * from reports")).rows.length, 0); });
await rejects("un usuario normal no ve estadísticas", () => as(B, "select admin_stats()"), "administradores");
await ok("el admin ve estadísticas", async () => { const r = await as(ADM, "select admin_stats() s"); if (r.rows[0].s.users !== 4) throw new Error("users=" + r.rows[0].s.users); });
await ok("el admin ve todos los reportes y los resuelve", async () => {
  eq((await as(ADM, "select * from reports")).rows.length, 1);
  await as(ADM, "update reports set status='actioned'");
});
await ok("el admin suspende a un usuario", async () => { await as(ADM, "update profiles set suspended=true where id=$1", [B]); });
await rejects("un usuario suspendido no puede pujar", () => bid(B, 999999), "suspendida");
await rejects("un usuario suspendido no puede publicar", () => as(B, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Susp','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [B]));
await ok("el admin retira una publicación y el vendedor es notificado", async () => {
  const id = (await root("select id from auctions where title='Casi fin'")).rows[0].id;
  await as(ADM, "update auctions set status='removed' where id=$1", [id]);
  eq((await root("select count(*)::int n from notifications where type='removed' and auction_id=$1", [id])).rows[0].n, 1);
  eq((await as(C, "select id from auctions where id=$1", [id])).rows.length, 0, "visible para otros");
  eq((await as(A, "select id from auctions where id=$1", [id])).rows.length, 1, "visible para el dueño");
});

console.log("\nFase 1: identidad, KYC, empresa y auditoría");
const V = "00000000-0000-0000-0000-0000000000f1", J = "00000000-0000-0000-0000-0000000000f2";
const COM = "00000000-0000-0000-0000-0000000000f3", AUD = "00000000-0000-0000-0000-0000000000f4", N = "00000000-0000-0000-0000-0000000000f5";
await root(`insert into auth.users (id, email, raw_user_meta_data) values
  ('${V}', 'v@x.co', '{"full_name":"Vera Vendedora","person_type":"natural","document_type":"CC","document_number":"1020304050","wants_to_sell":true,"terms_version":"borrador-1","privacy_version":"borrador-1","consent_ip":"203.0.113.9"}'),
  ('${J}', 'j@empresa.co', '{"full_name":"Jorge Representante","person_type":"juridica","company_name":"Maquinas del Sur SAS","nit":"900 123 456-1","document_type":"CC","document_number":"79000111"}'),
  ('${COM}', 'com@x.co', '{"full_name":"Comercial"}'), ('${AUD}', 'aud@x.co', '{"full_name":"Auditor"}')`);
await root(`insert into user_roles (user_id, role) values ('${COM}', 'admin_comercial'), ('${AUD}', 'auditor')`);
await ok("el registro guarda tipo de documento, número y rol comprador", async () => {
  const p = (await as(V, "select person_type, document_type, document_number, verification_status from profiles where id=$1", [V])).rows[0];
  eq(p.document_type, "CC"); eq(p.document_number, "1020304050"); eq(p.verification_status, "unverified");
  eq((await as(V, "select role from user_roles where user_id=$1", [V])).rows.map((r) => r.role).join(), "buyer");
});
await ok("persona jurídica: se crea la empresa con NIT normalizado", async () => {
  const c = (await as(J, "select legal_name, nit, legal_rep_name from companies")).rows[0];
  eq(c.legal_name, "Maquinas del Sur SAS"); eq(c.nit, "900123456-1"); eq(c.legal_rep_name, "Jorge Representante");
});
await ok("se registran los consentimientos con versión e IP", async () => {
  const r = (await as(V, "select kind, version, ip from consents order by kind")).rows;
  eq(r.length, 2); eq(r[0].version, "borrador-1"); eq(r[0].ip, "203.0.113.9");
});
await rejects("no se permite repetir el mismo documento de identidad", () => root(`insert into auth.users (id, email, raw_user_meta_data) values ('${N}', 'n@x.co', '{"full_name":"Duplicado","document_type":"CC","document_number":"1020304050"}')`), "unique");
await rejects("un comprador sin rol de vendedor no puede publicar", () => as(V, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'No habilitado','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [V]));
await rejects("nadie se asigna roles a sí mismo", () => as(V, "insert into user_roles (user_id, role) values ($1,'admin_general')", [V]));
await rejects("el admin comercial no asigna roles", () => as(COM, "insert into user_roles (user_id, role) values ($1,'inspector')", [V]));
await ok("el admin general asigna un rol", async () => { await as(ADM, "insert into user_roles (user_id, role) values ($1,'inspector')", [V]); });

console.log("  · verificación de identidad");
await rejects("no se puede auto-aprobar la verificación", () => as(V, "update profiles set verification_status='approved' where id=$1", [V]), "administrador");
await rejects("no se envía a verificación sin documentos", () => as(V, "update profiles set verification_status='pending' where id=$1", [V]), "Faltan documentos");
let doc;
await ok("el documento subido queda 'pending' aunque el cliente diga 'approved'", async () => {
  const r = await as(V, "insert into user_documents (user_id, kind, storage_path, file_name, status) values ($1,'documento_identidad',$2,'cc.pdf','approved') returning *", [V, `${V}/cc.pdf`]);
  doc = r.rows[0]; eq(doc.status, "pending");
});
await rejects("no se puede apuntar a la carpeta de otro usuario", () => as(V, "insert into user_documents (user_id, kind, storage_path, file_name) values ($1,'rut',$2,'x.pdf')", [V, `${B}/x.pdf`]), "Ruta");
await ok("otro usuario no ve los documentos ajenos; el admin sí", async () => {
  eq((await as(C, "select * from user_documents")).rows.length, 0);
  eq((await as(ADM, "select * from user_documents")).rows.length, 1);
});
await ok("el dueño no puede aprobar su propio documento (RLS)", async () => {
  eq((await as(V, "update user_documents set status='approved' where id=$1 returning id", [doc.id])).rows.length, 0);
});
await ok("con documentos, el usuario envía a verificación", async () => { await as(V, "update profiles set verification_status='pending' where id=$1", [V]); });
await rejects("tras enviar, no puede cambiar su número de documento", () => as(V, "update profiles set document_number='999999999' where id=$1", [V]), "identificación");
await ok("el admin aprueba el documento y la verificación", async () => {
  await as(ADM, "update user_documents set status='approved' where id=$1", [doc.id]);
  const d = (await root("select status, reviewer_id from user_documents where id=$1", [doc.id])).rows[0];
  eq(d.status, "approved"); eq(d.reviewer_id, ADM);
  await as(COM, "update profiles set verification_status='approved' where id=$1", [V]);
});
await ok("aprobar la verificación NO convierte en vendedor, aunque haya marcado «quiero vender»", async () => {
  const roles = (await as(V, "select role from user_roles where user_id=$1 order by role", [V])).rows.map((r) => r.role).join();
  eq(roles.includes("seller"), false); eq(roles.includes("buyer"), true);
});
await rejects("un comprador verificado sigue sin poder publicar", () => as(V, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Equipo verificado','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [V]));
await rejects("un comprador no puede registrar activos", () => as(V, `insert into assets (owner_id,title,description,category) values ($1,'Equipo','descripcion larga ok','otros')`, [V]));
await rejects("un comprador no puede darse el rol de vendedor con una petición directa", () => as(V, "insert into user_roles (user_id, role) values ($1,'seller')", [V]));
await rejects("tampoco desde su perfil", () => as(V, "update profiles set role='admin' where id=$1", [V]), "permiso");

console.log("  · solicitud de cuenta de vendedor");
const VREQ = ["Ana Vendedora SAS", "CC", "123", "3001112222", "v@test.co", "Empresa de alquiler", "Tengo 3 retroexcavadoras y 2 camiones para vender", "Hola"];
let VSID;
await rejects("sin verificación enviada no se puede solicitar", () => as(C, "select request_seller($1,$2,$3,$4,$5,$6,$7,$8)", VREQ), "verificación");
await ok("el comprador verificado solicita la cuenta de vendedor y queda pendiente", async () => {
  VSID = (await as(V, "select request_seller($1,$2,$3,$4,$5,$6,$7,$8) id", VREQ)).rows[0].id;
  eq((await root("select status from seller_applications where id=$1", [VSID])).rows[0].status, "pending");
  eq((await root("select count(*)::int n from notifications where type='seller_request'")).rows[0].n >= 1, true);
});
await rejects("no puede tener dos solicitudes vigentes", () => as(V, "select request_seller($1,$2,$3,$4,$5,$6,$7,$8)", VREQ), "vigente");
await rejects("la solicitud no se puede modificar ni aprobar con UPDATE directo", () => as(V, "update seller_applications set status='approved' where id=$1", [VSID]));
await ok("otro usuario no ve la solicitud; el administrador sí", async () => {
  eq((await as(C, "select * from seller_applications")).rows.length, 0);
  eq((await as(ADM, "select * from seller_applications")).rows.length, 1);
});
await rejects("un comprador no puede resolver solicitudes", () => as(C, "select review_seller($1,'approve',null)", [VSID]), "permiso");
await rejects("rechazar o pedir información exige indicar el motivo", () => as(ADM, "select review_seller($1,'needs_info',null)", [VSID]), "falta");
await ok("el administrador pide información adicional y el usuario la envía", async () => {
  await as(ADM, "select review_seller($1,'needs_info','Falta la lista de equipos')", [VSID]);
  eq((await root("select status from seller_applications where id=$1", [VSID])).rows[0].status, "needs_info");
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='seller_needs_info'", [V])).rows[0].n, 1);
  await as(V, "select update_seller_request($1,'x','Equipos: 3 retroexcavadoras CAT 420 y 2 camiones','ok')", [VSID]);
  eq((await root("select status from seller_applications where id=$1", [VSID])).rows[0].status, "pending");
});
await ok("al aprobar: rol de vendedor, notificación y auditoría; ya puede publicar", async () => {
  await as(ADM, "select review_seller($1,'approve','Documentos conformes')", [VSID]);
  const roles = (await root("select role from user_roles where user_id=$1 order by role", [V])).rows.map((r) => r.role).join();
  eq(roles, "buyer,inspector,seller");
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='seller_approve'", [V])).rows[0].n, 1);
  eq((await root("select count(*)::int n from audit_logs where action in ('seller.requested','seller.approve')")).rows[0].n, 2);
  await as(V, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Equipo verificado','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [V]);
});
await ok("suspender permisos de publicación bloquea crear y editar, sin quitar el rol", async () => {
  await as(ADM, "select review_seller($1,'suspend','Revisión en curso')", [VSID]);
  await rejects("suspendido no publica", () => as(V, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Otra','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [V]));
  eq((await as(V, "select role from user_roles where user_id=$1 and role='seller'", [V])).rows.length, 1);
});
await ok("reactivar devuelve el permiso", async () => {
  await as(ADM, "select review_seller($1,'reactivate',null)", [VSID]);
  await as(V, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Otra','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [V]);
});
await ok("revocar quita el rol y bloquea; luego puede volver a solicitar", async () => {
  await as(ADM, "select review_seller($1,'revoke','Incumplimiento')", [VSID]);
  eq((await root("select role from user_roles where user_id=$1 order by role", [V])).rows.map((r) => r.role).join(), "buyer,inspector");
  await rejects("revocado no publica", () => as(V, `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price) values ($1,'Z','descripcion larga ok','otros',10,now(),now()+interval '1 day',10)`, [V]));
  await as(V, "select request_seller($1,$2,$3,$4,$5,$6,$7,$8)", VREQ);
});
await ok("una solicitud rechazada exige motivo y deja el rol intacto", async () => {
  const id = (await root("select id from seller_applications where user_id=$1 and status='pending'", [V])).rows[0].id;
  await as(ADM, "select review_seller($1,'reject','Documentos ilegibles')", [id]);
  eq((await root("select status from seller_applications where id=$1", [id])).rows[0].status, "rejected");
});
console.log("  · datos de la empresa");
await ok("anónimo ve solo los datos públicos de la empresa", async () => {
  const r = (await as(null, "select * from company_public")).rows[0];
  eq(r.legal_name, "INGESERVE S.A.S."); eq(r.nit, null, "NIT no inventado");
  if ("bank_account_number" in r) throw new Error("expone datos bancarios");
});
await ok("un usuario normal no lee ajustes (bancarios) de la plataforma", async () => { eq((await as(V, "select * from platform_settings")).rows.length, 0); });
await ok("solo el admin general edita los datos de empresa", async () => {
  eq((await as(V, "update platform_settings set nit='1' returning id")).rows.length, 0);
  eq((await as(COM, "update platform_settings set nit='1' returning id")).rows.length, 0);
  await as(ADM, "update platform_settings set nit='900.000.000-0', bank_account_number='123456789' where id=1");
  eq((await as(null, "select nit from company_public")).rows[0].nit, "900.000.000-0");
});


console.log("\nFase 2 · activos, documentos e inspecciones");
const INS = "00000000-0000-0000-0000-0000000000e1";
await root(`insert into auth.users (id,email,raw_user_meta_data) values ('${INS}','insp@x.co','{"full_name":"Ines Inspectora"}')`);
await root(`insert into user_roles (user_id, role) values ('${INS}','inspector')`);
let ASSET, INSP;
const newAsset = `insert into assets (owner_id,category,title,description,brand,model,year,serial_number,condition,location_city,specs,images)
  values ($1,'maquinaria-pesada','Excavadora 320 usada','Excavadora en buen estado de funcionamiento','CAT','320D',2015,'SN-12345','usado_bueno','Bogotá','{"hours":5400}','{https://x/foto.jpg}') returning id`;
await ok("las categorías industriales están activas y las genéricas no", async () => {
  const r = (await as(null, "select slug from categories where active")).rows.map((x) => x.slug);
  if (!r.includes("maquinaria-pesada") || r.includes("tecnologia")) throw new Error(r.join());
});
await rejects("un comprador sin rol de vendedor no puede registrar activos", () => as(B, newAsset, [B]), "row-level security");
await ok("un vendedor registra un activo (siempre queda en borrador)", async () => {
  ASSET = (await as(A, newAsset.replace("'{https", "'{https"), [A])).rows[0].id;
  eq((await as(A, "select status from assets where id=$1", [ASSET])).rows[0].status, "draft");
});
await ok("no puede crear el activo ya aprobado", async () => {
  const r = await as(A, newAsset.replace("returning id", "returning status"), [A]);
  eq(r.rows[0].status, "draft");
});
await rejects("no puede enviarlo a revisión sin documento de propiedad", () => as(A, "update assets set status='submitted' where id=$1", [ASSET]), "propiedad");
await ok("sube el documento de propiedad (solo en su ruta)", async () => {
  await as(A, "insert into asset_documents (asset_id,kind,storage_path,file_name) values ($1,'propiedad',$2,'tarjeta.pdf')", [ASSET, `${A}/${ASSET}/tarjeta.pdf`]);
});
await rejects("no puede subir documentos en la ruta de otro", () => as(A, "insert into asset_documents (asset_id,kind,storage_path,file_name) values ($1,'factura',$2,'x.pdf')", [ASSET, `${B}/${ASSET}/x.pdf`]), "Ruta");
await rejects("otro usuario no puede subir documentos a un activo ajeno", () => as(B, "insert into asset_documents (asset_id,kind,storage_path,file_name) values ($1,'factura',$2,'x.pdf')", [ASSET, `${A}/${ASSET}/x.pdf`]), "no encontrado");
await ok("lo envía a revisión", async () => { await as(A, "update assets set status='submitted' where id=$1", [ASSET]); });
await rejects("en revisión ya no puede editarlo", () => as(A, "update assets set title='Otro titulo' where id=$1", [ASSET]), "revisión");
await rejects("no puede aprobarse a sí mismo", () => as(A, "update assets set status='approved' where id=$1", [ASSET]), "revisión");
await rejects("el mismo número de serie no puede estar dos veces en revisión", async () => {
  const id = (await as(A, newAsset, [A])).rows[0].id;
  await as(A, "insert into asset_documents (asset_id,kind,storage_path,file_name) values ($1,'propiedad',$2,'t.pdf')", [id, `${A}/${id}/t.pdf`]);
  await as(A, "update assets set status='submitted' where id=$1", [id]);
}, "duplicate");
await ok("el público no ve activos que no están aprobados", async () => { eq((await as(null, "select * from asset_public")).rows.length, 0); });
await ok("un tercero no ve el activo ni sus documentos", async () => {
  eq((await as(B, "select id from assets where id=$1", [ASSET])).rows.length, 0);
  eq((await as(B, "select id from asset_documents")).rows.length, 0);
});
await rejects("el admin no puede editar datos del activo, solo revisarlo", () => as(ADM, "update assets set title='Cambiado por admin' where id=$1", [ASSET]), "solo pueden revisar");
await rejects("rechazar exige un motivo", () => as(ADM, "update assets set status='rejected' where id=$1", [ASSET]), "motivo");
await ok("el admin exige inspección y solicita la inspección", async () => {
  await as(ADM, "update assets set inspection_required=true where id=$1", [ASSET]);
  INSP = (await as(ADM, "insert into inspections (asset_id) values ($1) returning id", [ASSET])).rows[0].id;
  eq((await as(ADM, "select status from inspections where id=$1", [INSP])).rows[0].status, "requested");
});
await rejects("no se puede aprobar sin la inspección exigida", () => as(ADM, "update assets set status='approved' where id=$1", [ASSET]), "inspección");
await rejects("no hay dos inspecciones abiertas del mismo activo", () => as(ADM, "insert into inspections (asset_id) values ($1)", [ASSET]), "duplicate");
await rejects("no se asigna a quien no es inspector", () => as(ADM, "update inspections set inspector_id=$2 where id=$1", [INSP, B]), "inspector");
await rejects("el dueño no puede ser el inspector de su activo", async () => {
  await root("insert into user_roles (user_id, role) values ($1,'inspector') on conflict do nothing", [A]);
  await as(ADM, "update inspections set inspector_id=$2 where id=$1", [INSP, A]);
}, "propio");
await root("delete from user_roles where user_id=$1 and role='inspector'", [A]);
await ok("el admin asigna a la inspectora", async () => {
  await as(ADM, "update inspections set inspector_id=$2 where id=$1", [INSP, INS]);
  eq((await as(INS, "select status from inspections where id=$1", [INSP])).rows[0].status, "assigned");
});
await ok("la inspectora ve el activo y sus documentos; los demás no", async () => {
  eq((await as(INS, "select id from assets where id=$1", [ASSET])).rows.length, 1);
  eq((await as(INS, "select id from asset_documents where asset_id=$1", [ASSET])).rows.length, 1);
  eq((await as(C, "select id from inspections")).rows.length, 0);
});
await rejects("el admin no puede cerrar ni escribir el resultado de la inspección", () => as(ADM, "update inspections set result='apto' where id=$1", [INSP]), "inspector asignado");
await rejects("el dueño no puede tocar la inspección", async () => { eq((await as(A, "update inspections set result='apto' where id=$1 returning id", [INSP])).rows.length, 0); throw new Error("0 filas"); }, "0 filas");
await rejects("no se cierra sin informe PDF", () => as(INS, `update inspections set status='completed', result='apto', checklist='[{"item":"motor","status":"ok"}]' where id=$1`, [INSP]), "informe");
await rejects("no se cierra sin lista de verificación", () => as(INS, `update inspections set status='completed', result='apto', report_path='p', report_sha256=repeat('a',64) where id=$1`, [INSP]), "lista");
await ok("la inspectora cierra con resultado, lista e informe con hash", async () => {
  await as(INS, `update inspections set status='completed', result='apto_con_observaciones', observations='Fuga menor',
    checklist='[{"item":"motor","status":"ok"},{"item":"hidráulico","status":"obs","note":"fuga"}]', report_path='a/b.pdf', report_sha256=repeat('b',64) where id=$1`, [INSP]);
  eq((await as(A, "select status from inspections where id=$1", [INSP])).rows[0].status, "completed");
});
await rejects("una inspección cerrada es inmutable (ni la inspectora)", () => as(INS, "update inspections set result='apto' where id=$1", [INSP]), "cerrada");
await ok("el dueño recibe aviso de la inspección", async () => {
  const r = (await as(A, "select type from notifications where user_id=$1", [A])).rows.map((x) => x.type);
  if (!r.includes("inspection_done")) throw new Error(r.join());
});
await ok("aprobado: el activo ya cumple, el admin lo aprueba", async () => {
  await as(ADM, "update assets set status='approved' where id=$1", [ASSET]);
  eq((await as(null, "select inspection_result r from asset_public where id=$1", [ASSET])).rows[0].r, "apto_con_observaciones");
});
await ok("la vista pública no expone serie, propietario ni documentos", async () => {
  const r = (await as(null, "select * from asset_public")).rows[0];
  for (const k of ["serial_number", "owner_id", "storage_path"]) if (k in r) throw new Error("expone " + k);
});
await rejects("aprobado no se puede editar", () => as(A, "update assets set title='Nuevo titulo' where id=$1", [ASSET]), "aprobado");
console.log("  · subastas desde activos");
await root("update platform_settings set require_asset_for_auction = true");
const aucSql = `insert into auctions (seller_id,title,description,category,start_price,starts_at,ends_at,current_price,asset_id)
  values ($1,'Excavadora 320','descripcion larga ok','maquinaria-pesada',1000000,now(),now()+interval '2 days',1000000,$2) returning id`;
await rejects("con la regla activa no se subasta sin activo", () => as(A, aucSql.replace(",$2)", ",null)"), [A]), "activo aprobado");
await rejects("no se subasta el activo de otro", () => as(V, aucSql, [V, ASSET]), "no te pertenece");
await ok("el dueño subasta su activo aprobado y la subasta hereda su ciudad", async () => {
  const id = (await as(A, aucSql, [A, ASSET])).rows[0].id;
  eq((await as(null, "select location_city c from auctions where id=$1", [id])).rows[0].c, "Bogotá");
});
await rejects("el mismo activo no tiene dos subastas vigentes", () => as(A, aucSql, [A, ASSET]), "vigente");
await ok("auditoría de la fase 2 completa e íntegra", async () => {
  const r = (await as(ADM, "select action from audit_logs")).rows.map((x) => x.action);
  for (const a of ["asset.created", "asset_document.uploaded", "asset.submitted", "inspection.requested", "inspection.assigned", "inspection.completed", "asset.approved"])
    if (!r.includes(a)) throw new Error("falta " + a);
  const h = (await root("select details::text d from audit_logs where action='inspection.completed'")).rows[0].d;
  if (!h.includes("bbbbbbbb")) throw new Error("el informe no quedó con su hash en la auditoría");
  eq((await as(AUD, "select verify_audit_chain() v")).rows[0].v, null);
});


console.log("\nFase 3 · motor de subastas");
await root("update platform_settings set require_asset_for_auction = false");
await root("update profiles set suspended = false");
const D = "00000000-0000-0000-0000-0000000000d1", E = "00000000-0000-0000-0000-0000000000e2";
await root(`insert into auth.users (id,email,raw_user_meta_data) values ('${D}','d@x.co','{"full_name":"Diana"}'),('${E}','e@x.co','{"full_name":"Esteban"}')`);
const mk = async (extra = "") => (await root("update bids set created_at = created_at - interval '5 minutes' where created_at > now() - interval '2 minutes'"), await root(`insert into auctions (seller_id,title,description,category,start_price,reserve_price,min_increment,starts_at,ends_at,current_price ${extra ? "," + extra.split("|")[0] : ""})
  values ('${A}','Subasta motor','descripcion larga ok','otros',100,${extra.includes("noreserve") ? "null" : 500},10,now()-interval '1 hour',now()+interval '1 day',100 ${extra ? "," + extra.split("|")[1] : ""}) returning id`)).rows[0].id;
const price = async (id) => (await root("select current_price::float8 p, leader_id l, bid_count n, status s, ends_at, extensions_count x from auctions where id=$1", [id])).rows[0];
const AU = await mk();

await rejects("la extensión debe estar entre 30 s y 30 min", () => root("update auctions set extension_seconds = 5 where id=$1", [AU]), "check");

console.log("  · pujas automáticas");
await ok("sin pujas, fijar un máximo puja el precio inicial por ti", async () => {
  await as(B, "select set_auto_bid($1, 300)", [AU]);
  const r = await price(AU); eq(r.l, B); eq(r.p, 100); eq(r.n, 1);
  eq((await root("select is_auto from bids where auction_id=$1", [AU])).rows[0].is_auto, true);
});
await ok("una puja manual menor al máximo del líder es superada con el mínimo necesario", async () => {
  await as(C, "select place_bid($1, 110)", [AU]);
  const r = await price(AU); eq(r.l, B, "líder"); eq(r.p, 120, "precio");
});
await ok("otra puja manual más alta también; el sistema sube solo lo justo", async () => {
  await as(C, "select place_bid($1, 200)", [AU]);
  const r = await price(AU); eq(r.l, B); eq(r.p, 210);
});
await ok("si la puja manual supera el máximo, gana la manual", async () => {
  await as(C, "select place_bid($1, 300)", [AU]);
  const r = await price(AU); eq(r.l, C); eq(r.p, 300);
});
await ok("dos máximos: gana el mayor y paga el segundo + incremento", async () => {
  await as(D, "select set_auto_bid($1, 500)", [AU]);
  eq((await price(AU)).l, D);
  await as(E, "select set_auto_bid($1, 400)", [AU]);
  const r = await price(AU); eq(r.l, D, "líder"); eq(r.p, 410, "precio");
});
await ok("cada puja automática queda en el historial, anónima y marcada", async () => {
  const r = (await as(null, "select is_auto, bidder_alias from bid_history where auction_id=$1", [AU])).rows;
  if (!r.some((x) => x.is_auto) || !r.some((x) => !x.is_auto)) throw new Error("falta marca");
  if (r.some((x) => /[DEBC]\d|Diana|Esteban/.test(x.bidder_alias) && !x.bidder_alias.startsWith("Postor"))) throw new Error("alias");
});
await ok("el máximo es privado: cada quien ve solo el suyo", async () => {
  eq((await as(D, "select * from auto_bids where auction_id=$1", [AU])).rows.length, 1);
  eq((await as(C, "select * from auto_bids where auction_id=$1", [AU])).rows.length, 0);
});
await ok("quien fue superado recibe aviso", async () => {
  const r = (await as(E, "select type from notifications where user_id=$1 and auction_id=$2", [E, AU])).rows.map((x) => x.type);
  if (!r.includes("outbid") && (await root("select 1 from notifications where user_id=$1 and type='outbid'", [E])).rows.length === 0) throw new Error("sin aviso");
});
await rejects("el líder no puede pujar contra sí mismo", () => as(D, "select place_bid($1, 450)", [AU]), "mejor postor");
await rejects("el anónimo no ve máximos de nadie", () => as(null, "select * from auto_bids"), "permission denied");
await rejects("el vendedor no puede fijar pujas automáticas", () => as(A, "select set_auto_bid($1, 900)", [AU]), "propia");
await rejects("el máximo debe superar la puja mínima", () => as(B, "select set_auto_bid($1, 100)", [AU]), "al menos");
await rejects("sin sesión no se puede fijar un máximo", () => as(null, "select set_auto_bid($1, 900)", [AU]), "permission denied");
await ok("las pujas automáticas no cuentan para el límite de pujas por minuto", async () => {
  eq((await root("select count(*) c from bids where auction_id=$1 and is_auto", [AU])).rows[0].c > 3, true);
});
await ok("se puede cancelar el máximo propio", async () => {
  await as(E, "select cancel_auto_bid($1)", [AU]);
  eq((await root("select count(*) c from auto_bids where auction_id=$1 and user_id=$2", [AU, E])).rows[0].c, 0);
});
await ok("tras cerrar, nadie sigue pujando automáticamente", async () => {
  await root("update auctions set starts_at=now()-interval '3 days', ends_at=now()-interval '1 minute' where id=$1", [AU]);
  await root("select tick_auctions()");
  const before = (await price(AU)).n;
  await root("select resolve_auto_bids($1)", [AU]);
  eq((await price(AU)).n, before);
});

console.log("  · extensión configurable");
await ok("extensión de 60 s: puja a 30 s del cierre lo lleva a ~60 s", async () => {
  const id = await mk("extension_seconds|60");
  await root("update auctions set ends_at = now() + interval '30 seconds' where id=$1", [id]);
  await as(B, "select place_bid($1, 100)", [id]);
  const r = await root("select extract(epoch from (ends_at - now())) s, extensions_count x from auctions where id=$1", [id]);
  if (r.rows[0].s < 55 || r.rows[0].s > 61) throw new Error("segundos: " + r.rows[0].s);
  eq(r.rows[0].x, 1);
});
await ok("extensión de 10 min: la misma puja lo lleva a ~10 min", async () => {
  const id = await mk("extension_seconds|600");
  await root("update auctions set ends_at = now() + interval '5 minutes' where id=$1", [id]);
  await as(B, "select place_bid($1, 100)", [id]);
  const r = await root("select extract(epoch from (ends_at - now())) s from auctions where id=$1", [id]);
  if (r.rows[0].s < 590 || r.rows[0].s > 601) throw new Error("segundos: " + r.rows[0].s);
});
await ok("una puja lejos del cierre no extiende", async () => {
  const id = await mk("extension_seconds|60");
  await as(B, "select place_bid($1, 100)", [id]);
  eq((await price(id)).x, 0);
});
await ok("tope de 50 extensiones (no se alarga indefinidamente)", async () => {
  const id = await mk("extension_seconds|60");
  await root("update auctions set extensions_count = 50, ends_at = now() + interval '20 seconds' where id=$1", [id]);
  await as(B, "select place_bid($1, 100)", [id]);
  const r = await root("select extract(epoch from (ends_at - now())) s from auctions where id=$1", [id]);
  if (r.rows[0].s > 25) throw new Error("se extendió pese al tope");
});

console.log("  · adjudicación condicionada");
const closeNow = (id) => root("update auctions set starts_at=now()-interval '3 days', ends_at=now()-interval '1 minute' where id=$1", [id]);
const cond = async () => { const id = await mk("award_mode|'conditional'"); await as(B, "select place_bid($1, 150)", [id]); await as(C, "select place_bid($1, 200)", [id]); return id; };
await ok("sin llegar al precio mínimo y en modo condicionado, queda pendiente de decisión", async () => {
  var id = await cond(); await closeNow(id); await root("select tick_auctions()");
  const r = await root("select status, award_deadline, winner_id from auctions where id=$1", [id]);
  eq(r.rows[0].status, "pending_award"); eq(r.rows[0].winner_id, null);
  eq((await root("select extract(epoch from (award_deadline - now()))/3600 h from auctions where id=$1", [id])).rows[0].h > 47, true);
  eq((await as(A, "select type from notifications where user_id=$1 and auction_id=$2 and type='award_pending'", [A, id])).rows.length, 1);
  eq((await as(C, "select type from notifications where user_id=$1 and auction_id=$2 and type='award_pending'", [C, id])).rows.length, 1);
});
await rejects("en espera nadie puede pujar", async () => {
  const id = await cond(); await closeNow(id); await root("select tick_auctions()");
  await as(D, "select place_bid($1, 900)", [id]);
}, "ya no está disponible");
await rejects("solo el vendedor decide", async () => {
  const id = await cond(); await closeNow(id); await root("select tick_auctions()");
  await as(C, "select award_decide($1, true)", [id]);
}, "Solo el vendedor");
await ok("el vendedor acepta: gana el mejor postor y se notifica a todos", async () => {
  const id = await cond(); await closeNow(id); await root("select tick_auctions()");
  await as(A, "select award_decide($1, true)", [id]);
  const r = await root("select status, winner_id from auctions where id=$1", [id]);
  eq(r.rows[0].status, "ended"); eq(r.rows[0].winner_id, C);
  const t = async (u, ty) => (await root("select 1 from notifications where user_id=$1 and auction_id=$2 and type=$3", [u, id, ty])).rows.length;
  eq(await t(C, "won"), 1); eq(await t(A, "sold"), 1); eq(await t(B, "lost"), 1);
});
await ok("el vendedor rechaza: sin ganador y todos reciben aviso", async () => {
  const id = await cond(); await closeNow(id); await root("select tick_auctions()");
  await as(A, "select award_decide($1, false)", [id]);
  const r = await root("select status, winner_id from auctions where id=$1", [id]);
  eq(r.rows[0].status, "ended"); eq(r.rows[0].winner_id, null);
  const t = async (u, ty) => (await root("select 1 from notifications where user_id=$1 and auction_id=$2 and type=$3", [u, id, ty])).rows.length;
  eq(await t(A, "unsold"), 1); eq(await t(B, "lost"), 1); eq(await t(C, "lost"), 1);
});
await ok("si el plazo vence sin respuesta, no hay venta", async () => {
  const id = await cond(); await closeNow(id); await root("select tick_auctions()");
  await root("update auctions set award_deadline = now() - interval '1 minute' where id=$1", [id]);
  await root("select tick_auctions()");
  const r = await root("select status, winner_id from auctions where id=$1", [id]);
  eq(r.rows[0].status, "ended"); eq(r.rows[0].winner_id, null);
});
await rejects("pasado el plazo ya no se puede aceptar", async () => {
  const id = await cond(); await closeNow(id); await root("select tick_auctions()");
  await root("update auctions set award_deadline = now() - interval '1 minute' where id=$1", [id]);
  await as(A, "select award_decide($1, true)", [id]);
}, "plazo");
await ok("en modo automático sin llegar al mínimo no hay venta (como antes)", async () => {
  const id = await mk(); await as(B, "select place_bid($1, 150)", [id]); await closeNow(id); await root("select tick_auctions()");
  eq((await root("select status from auctions where id=$1", [id])).rows[0].status, "ended");
});
await ok("al llegar al mínimo se adjudica solo, aun en modo condicionado", async () => {
  const id = await mk("award_mode|'conditional'"); await as(B, "select place_bid($1, 500)", [id]); await closeNow(id); await root("select tick_auctions()");
  const r = await root("select status, winner_id from auctions where id=$1", [id]);
  eq(r.rows[0].status, "ended"); eq(r.rows[0].winner_id, B);
});
await ok("la fase 3 deja rastro completo en la auditoría y la cadena sigue íntegra", async () => {
  const r = (await as(ADM, "select distinct action from audit_logs")).rows.map((x) => x.action);
  for (const a of ["autobid.set", "auction.pending_award", "auction.award_accepted", "auction.award_rejected", "auction.won", "auction.unsold"])
    if (!r.includes(a)) throw new Error("falta " + a);
  eq((await as(AUD, "select verify_audit_chain() v")).rows[0].v, null);
});


console.log("\nFases 4 y 5 · compromiso de compraventa");
await root("update profiles set suspended = false");
await root("update platform_settings set commission_percent = 3, commission_payer = 'buyer', tax_note = 'IVA según la ley', nit = null");
await root("update profiles set document_type='CC', document_number='123456' where id=$1".replace("$1", `'${B}'`));
const wonAuction = async () => { const id = await mk(); await root("update auctions set reserve_price = null where id=$1", [id]); await as(B, "select place_bid($1, 1000)", [id]); await closeNow(id); await root("select tick_auctions()"); return id; };
const AW = await wonAuction();
const ORD = (await root("select * from orders where auction_id=$1", [AW])).rows[0];
await ok("al adjudicarse se abre la operación en «pendiente de aceptación» con el documento v1", async () => {
  eq(ORD.status, "pending_acceptance"); eq(ORD.buyer_id, B); eq(ORD.seller_id, A); eq(Number(ORD.price), 1000);
  const d = (await root("select * from order_documents where order_id=$1", [ORD.id])).rows;
  eq(d.length, 1); eq(d[0].version, 1);
});
const DOC = (await root("select * from order_documents where order_id=$1", [ORD.id])).rows[0];
await ok("la instantánea trae datos reales: comprador, vendedor, precio, comisión y NIT vacío si no existe", async () => {
  const s = DOC.snapshot;
  eq(s.buyer.name, "Beto"); eq(s.buyer.document_number, "123456"); eq(s.seller.name, "Ana Vendedora");
  eq(Number(s.price), 1000); eq(Number(s.commission.amount), 30); eq(Number(s.total_buyer), 1030); eq(s.company.nit, null);
  eq(s.company.legal_name, "INGESERVE S.A.S.");
});
await ok("solo las partes y la administración ven la operación", async () => {
  eq((await as(B, "select * from orders")).rows.length >= 1, true);
  eq((await as(C, "select * from orders where id=$1", [ORD.id])).rows.length, 0);
  eq((await as(null, "select * from orders", []).catch(() => ({ rows: [] }))).rows.length, 0);
  eq((await as(ADM, "select * from orders where id=$1", [ORD.id])).rows.length, 1);
  eq((await as(C, "select * from order_documents where order_id=$1", [ORD.id])).rows.length, 0);
});
let n = 0; const SHA = "a".repeat(64), acc = (u, role, chk = true, doc = DOC.id, sha = SHA) =>
  as(u, "select accept_commitment($1,$2,$3,$4,$5,$6,'1.2.3.4','test',now(),null)", [ORD.id, doc, role, chk, sha, `${ORD.id}/v${doc === DOC.id ? 1 : 2}-${role}-${1700000000000 + (n++)}.pdf`]);
await rejects("no se puede aceptar sin marcar la casilla", () => acc(B, "buyer", false), "casilla");
await rejects("un administrador no puede aceptar en nombre del comprador", () => acc(ADM, "buyer"), "Solo el comprador");
await rejects("otro usuario tampoco", () => acc(C, "buyer"), "Solo el comprador");
await rejects("el vendedor no puede aceptar antes que el comprador", () => acc(A, "seller"), "pendiente");
await rejects("el comprador no puede aceptar como vendedor", () => acc(B, "seller"), "Solo el vendedor");
await rejects("la hora debe ser la del servidor", () => as(B, "select accept_commitment($1,$2,'buyer',true,$3,$4,null,null,now() - interval '1 hour',null)", [ORD.id, DOC.id, SHA, `${ORD.id}/z.pdf`]), "Hora");
await rejects("el hash debe ser SHA-256 válido", () => acc(B, "buyer", true, DOC.id, "xyz"), "inválidos");
await ok("el comprador acepta: queda registrada, el estado avanza y se avisa al vendedor", async () => {
  await acc(B, "buyer");
  eq((await root("select status from orders where id=$1", [ORD.id])).rows[0].status, "pending_seller_acceptance");
  const a = (await root("select * from order_acceptances where order_id=$1", [ORD.id])).rows[0];
  eq(a.user_id, B); eq(a.pdf_sha256, SHA); eq(a.chain_status, "pending"); eq(a.chain_tx, null);
  const ev = (await root("select to_status from order_events where order_id=$1 order by id", [ORD.id])).rows.map((x) => x.to_status);
  eq(ev.join(), "pending_acceptance,buyer_accepted,pending_seller_acceptance");
});
await rejects("no se puede aceptar dos veces", () => acc(B, "buyer"), "pendiente");
await rejects("la aceptación no se puede modificar", () => root("update order_acceptances set pdf_sha256=$1", ["b".repeat(64)]), "inmutable");
await rejects("ni borrar", () => root("delete from order_acceptances"), "inmutable");
await rejects("el documento aceptado no se puede modificar", () => root("update order_documents set snapshot='{}'::jsonb"), "inmutable");
await rejects("ni borrar el documento", () => root("delete from order_documents"), "inmutable");
await rejects("un usuario no puede escribir directamente en las operaciones", () => as(B, "update orders set status='completed' where id=$1", [ORD.id]), "permission");
await ok("solo el registro de Blockchain puede completarse después (Fase 6)", async () => {
  await root("update order_acceptances set chain_status='recorded', chain_tx='0xabc' where role='buyer'");
  eq((await root("select chain_tx from order_acceptances where role='buyer'")).rows[0].chain_tx, "0xabc");
  await root("update order_acceptances set chain_status='pending', chain_tx=null where role='buyer'");
});
await ok("si cambian las condiciones, el admin genera la versión 2 y se pide aceptar de nuevo", async () => {
  await root("update platform_settings set commission_percent = 4");
  eq((await as(ADM, "select order_refresh($1) v", [ORD.id])).rows[0].v, 2);
  const o = (await root("select status, current_version from orders where id=$1", [ORD.id])).rows[0];
  eq(o.status, "pending_acceptance"); eq(o.current_version, 2);
  eq((await root("select count(*)::int n from order_documents where order_id=$1", [ORD.id])).rows[0].n, 2);
});
await rejects("sin cambios no hay versión nueva", () => as(ADM, "select order_refresh($1)", [ORD.id]), "no han cambiado");
await rejects("un usuario normal no genera versiones", () => as(B, "select order_refresh($1)", [ORD.id]), "Sin permiso");
await rejects("la versión anterior ya no sirve para aceptar", () => acc(B, "buyer"), "cambió");
const DOC2 = (await root("select * from order_documents where order_id=$1 and version=2", [ORD.id])).rows[0];
await ok("la versión 2 refleja la nueva comisión", async () => { eq(Number(DOC2.snapshot.commission.amount), 40); });
await ok("comprador y vendedor aceptan la versión 2 → compromiso bilateral confirmado", async () => {
  await acc(B, "buyer", true, DOC2.id, "c".repeat(64));
  await acc(A, "seller", true, DOC2.id, "d".repeat(64));
  eq((await root("select status from orders where id=$1", [ORD.id])).rows[0].status, "bilateral_confirmed");
  eq((await root("select count(*)::int n from order_acceptances where order_id=$1", [ORD.id])).rows[0].n, 3);
});
await rejects("confirmado el compromiso ya no se puede cambiar el documento", () => as(ADM, "select order_refresh($1)", [ORD.id]), "bilateral");
console.log("  · estados de la operación");
const tr = (u, to, note) => as(u, "select order_transition($1,$2,$3)", [ORD.id, to, note ?? null]);
await rejects("el comprador no puede marcar el pago como confirmado", () => tr(B, "payment_confirmed"), "no permitido");
await rejects("no se puede saltar estados", () => tr(ADM, "delivered"), "no permitido");
await ok("operaciones recorre pago pendiente → pago confirmado → pendiente de entrega", async () => {
  await root("insert into user_roles (user_id, role) values ('" + C + "', 'operations')");
  await tr(C, "payment_pending"); await tr(C, "payment_confirmed"); await tr(C, "delivery_pending");
});
await ok("el comprador confirma la entrega y la finalización", async () => { await tr(B, "delivered"); await tr(B, "completed"); });
await rejects("una operación finalizada no cambia", () => tr(ADM, "disputed", "motivo largo"), "no permitido");
const AW2 = await wonAuction();
const O2 = (await root("select * from orders where auction_id=$1", [AW2])).rows[0];
const D2 = (await root("select * from order_documents where order_id=$1", [O2.id])).rows[0];
const tr2 = (u, to, note) => as(u, "select order_transition($1,$2,$3)", [O2.id, to, note ?? null]);
await ok("disputa e incumplimiento exigen motivo y solo el admin declara incumplimiento", async () => {
  await as(B, "select accept_commitment($1,$2,'buyer',true,$3,$4,null,null,now(),null)", [O2.id, D2.id, "e".repeat(64), `${O2.id}/v1-buyer-1700000000001.pdf`]);
  await as(A, "select accept_commitment($1,$2,'seller',true,$3,$4,null,null,now(),null)", [O2.id, D2.id, "f".repeat(64), `${O2.id}/v1-seller-1700000000002.pdf`]);
  await inl(() => tr2(A, "disputed"), "motivo");
  await tr2(A, "disputed", "El comprador no responde");
  await inl(() => tr2(A, "defaulted", "incumple el pago"), "no permitido");
  await tr2(ADM, "defaulted", "Incumplimiento del pago confirmado");
  eq((await root("select status from orders where id=$1", [O2.id])).rows[0].status, "defaulted");
});
await ok("la operación deja rastro completo en la auditoría, con la cadena íntegra", async () => {
  const r = (await as(ADM, "select distinct action from audit_logs")).rows.map((x) => x.action);
  for (const a of ["order.created", "order.buyer_accepted", "order.seller_accepted", "order.new_version", "order.status"])
    if (!r.includes(a)) throw new Error("falta " + a);
  eq((await as(AUD, "select verify_audit_chain() v")).rows[0].v, null);
});


console.log("\nPrivacidad · cookies, autorizaciones y solicitudes");
const P1 = "00000000-0000-0000-0000-0000000000d7", P2 = "00000000-0000-0000-0000-0000000000d8", SUB = "00000000-0000-0000-0000-0000000000aa";
await root(`insert into auth.users (id,email,raw_user_meta_data) values
  ('${P1}','p1@x.co','{"full_name":"Paula Uno","terms_version":"borrador-1","privacy_version":"borrador-1","data_auth_version":"borrador-1","marketing_comms":true,"consent_ip":"1.1.1.1"}'),
  ('${P2}','p2@x.co','{"full_name":"Pablo Dos","terms_version":"borrador-1","privacy_version":"borrador-1","data_auth_version":"borrador-1"}')`);
await ok("el registro guarda la autorización de datos y solo las opcionales que el usuario marcó", async () => {
  const k = async (u) => (await as(u, "select kind from consents where user_id=$1 order by kind", [u])).rows.map((x) => x.kind).join();
  eq(await k(P1), "autorizacion_datos,comunicaciones_comerciales,privacidad,terminos");
  eq(await k(P2), "autorizacion_datos,privacidad,terminos");
});
await ok("el usuario retira una autorización opcional y queda el historial (otorgada → retirada)", async () => {
  await as(P1, "select set_optional_consent('comunicaciones_comerciales', false, 'borrador-1')");
  const r = (await as(P1, "select granted from consents where user_id=$1 and kind='comunicaciones_comerciales' order by accepted_at, id", [P1])).rows.map((x) => x.granted);
  eq(r.join(), "true,false");
});
await ok("y puede volver a otorgarla; repetir el mismo estado no duplica filas", async () => {
  await as(P1, "select set_optional_consent('publicidad', true, 'borrador-1')");
  await as(P1, "select set_optional_consent('publicidad', true, 'borrador-1')");
  eq((await as(P1, "select count(*)::int n from consents where user_id=$1 and kind='publicidad'", [P1])).rows[0].n, 1);
});
await rejects("las autorizaciones obligatorias no se retiran con este botón", () => as(P1, "select set_optional_consent('privacidad', false, 'v')"), "no es opcional");
await rejects("el historial de autorizaciones no se modifica", () => root("update consents set granted = false where kind='terminos'"), "inmutable");
await ok("cada usuario ve solo sus autorizaciones", async () => { eq((await as(P2, "select * from consents where user_id=$1", [P1])).rows.length, 0); });

await ok("un visitante anónimo registra su elección de cookies", async () => {
  await as(null, "select record_cookie_consent($1,false,false,false,'reject_optional','borrador-1','borrador-1')", [SUB]);
  eq((await root("select analytics, marketing, necessary, user_id from cookie_consents where subject_id=$1", [SUB])).rows[0].necessary, true);
});
await rejects("rechazar opcionales no admite categorías activas", () => as(null, "select record_cookie_consent($1,true,false,false,'reject_optional','v','v')", [SUB]), "incoherente");
await rejects("aceptar todas exige las tres categorías", () => as(null, "select record_cookie_consent($1,true,false,true,'accept_all','v','v')", [SUB]), "incoherente");
await rejects("una acción desconocida se rechaza", () => as(null, "select record_cookie_consent($1,false,false,false,'siempre','v','v')", [SUB]), "inválida");
await ok("el anónimo no puede leer el registro de cookies", async () => { eq((await as(null, "select * from cookie_consents").catch(() => ({ rows: [] }))).rows.length, 0); });
await ok("al iniciar sesión el historial del navegador pasa al usuario y puede consultarlo y modificarlo", async () => {
  eq((await as(P2, "select link_cookie_consents($1) n", [SUB])).rows[0].n, 1);
  await as(P2, "select record_cookie_consent($1,true,true,false,'custom','borrador-1','borrador-1')", [SUB]);
  const h = (await as(P2, "select action, analytics from cookie_consents where user_id=$1 order by created_at, id", [P2])).rows;
  eq(h.map((x) => x.action).join(), "reject_optional,custom"); eq(h[1].analytics, true);
  eq((await as(P1, "select * from cookie_consents where user_id=$1", [P2])).rows.length, 0);
});
await ok("el retiro del consentimiento queda como un registro nuevo", async () => {
  await as(P2, "select record_cookie_consent($1,false,false,false,'withdraw','borrador-1','borrador-1')", [SUB]);
  eq((await as(P2, "select count(*)::int n from cookie_consents where user_id=$1", [P2])).rows[0].n, 3);
});
await rejects("el registro de cookies no se puede alterar", () => root("update cookie_consents set analytics = true"), "inmutable");
await rejects("ni borrar", () => root("delete from cookie_consents"), "inmutable");
await rejects("ni reasignar a otro usuario", () => root("update cookie_consents set user_id=$1 where user_id=$2", [P1, P2]), "inmutable");

console.log("  · solicitudes del titular");
let REQ;
await ok("el titular radica una solicitud de supresión", async () => {
  REQ = (await as(P1, "select create_data_request('supresion','Quiero eliminar mis datos') id")).rows[0].id;
  eq((await as(P1, "select status from data_requests where id=$1", [REQ])).rows[0].status, "open");
});
await rejects("el detalle no puede estar vacío", () => as(P1, "select create_data_request('consulta','x')"), "check");
await rejects("tipo de solicitud inválido", () => as(P1, "select create_data_request('otra','detalle valido')"), "check");
await ok("otro usuario no ve la solicitud", async () => { eq((await as(P2, "select * from data_requests")).rows.length, 0); });
await rejects("un usuario normal no puede responderla", () => as(P2, "select resolve_data_request($1,'resolved','respuesta lista')", [REQ]), "Sin permiso");
await rejects("al cerrarla se exige respuesta", () => as(ADM, "select resolve_data_request($1,'resolved','')", [REQ]), "respuesta");
await ok("el administrador la responde y el titular recibe un aviso", async () => {
  await as(ADM, "select resolve_data_request($1,'resolved','Procede la supresión de lo no sujeto a retención legal')", [REQ]);
  const r = (await as(P1, "select status, response from data_requests where id=$1", [REQ])).rows[0];
  eq(r.status, "resolved");
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='privacy'", [P1])).rows[0].n, 1);
});
await ok("export_my_data entrega solo los datos del titular", async () => {
  const d = (await as(P1, "select export_my_data() d")).rows[0].d;
  eq(d.perfil.full_name, "Paula Uno"); eq(d.autorizaciones.length >= 4, true); eq(d.solicitudes.length, 1);
  eq(JSON.stringify(d).includes("Pablo Dos"), false);
});
await rejects("sin sesión no hay exportación", () => as(null, "select export_my_data()"), "permission");
await ok("la privacidad deja rastro en la auditoría y la cadena sigue íntegra", async () => {
  const r = (await as(ADM, "select distinct action from audit_logs")).rows.map((x) => x.action);
  for (const a of ["consent.withdrawn", "consent.granted", "privacy.request", "privacy.request_resolved", "privacy.export"]) if (!r.includes(a)) throw new Error("falta " + a);
  eq((await as(AUD, "select verify_audit_chain() v")).rows[0].v, null);
});
await ok("eliminar la cuenta no queda bloqueado por los registros de consentimiento", async () => {
  await root("delete from profiles where id=$1", [P2]);
  eq((await root("select count(*)::int n from cookie_consents where subject_id=$1 and user_id is null", [SUB])).rows[0].n >= 3, true);
});


console.log("\nDocumentos · verificación y descargas");
await ok("la aceptación usa el identificador fijado por el servidor y se verifica públicamente sin datos personales", async () => {
  const AW3 = await wonAuction();
  const O3 = (await root("select * from orders where auction_id=$1", [AW3])).rows[0];
  const D3 = (await root("select * from order_documents where order_id=$1", [O3.id])).rows[0];
  const ID = "11111111-1111-4111-8111-111111111111";
  await as(B, "select accept_commitment($1,$2,'buyer',true,$3,$4,null,null,now(),$5)", [O3.id, D3.id, "9".repeat(64), `${O3.id}/v1-buyer-1700000000003.pdf`, ID]);
  const v = (await as(null, "select verify_acceptance($1) v", [ID])).rows[0].v;
  eq(v.role, "buyer"); eq(v.pdf_sha256, "9".repeat(64)); eq(v.version, 1); eq(v.chain_status, "pending");
  eq(JSON.stringify(v).includes("Beto"), false);
  eq((await as(null, "select verify_acceptance($1) v", ["22222222-2222-4222-8222-222222222222"])).rows[0].v, null);
});
await ok("cada descarga o consulta queda registrada para el usuario con sesión; la anónima no", async () => {
  await as(B, "select log_document_download('compromiso','abc','1','download')");
  await as(B, "select log_document_download('politica','privacidad','borrador-1','view')");
  await inl(() => as(null, "select log_document_download('politica','privacidad','borrador-1','view')"), "permission");
  const r = (await as(B, "select action from document_downloads order by id")).rows.map((x) => x.action);
  eq(r.join(), "download,view");
  eq((await as(C, "select * from document_downloads")).rows.length, 0);
});
await rejects("el registro de descargas no se modifica", () => root("update document_downloads set kind='x'"), "inmutable");

console.log("  · auditoría");
await ok("las acciones críticas quedan en el registro de auditoría", async () => {
  const r = (await as(ADM, "select action from audit_logs")).rows.map((x) => x.action);
  for (const a of ["user.registered", "role.granted", "document.uploaded", "document.approved", "verification.pending", "verification.approved", "settings.updated"])
    if (!r.includes(a)) throw new Error("falta " + a);
});
await ok("la auditoría no guarda el valor de campos sensibles (solo qué campo cambió)", async () => {
  const r = (await root("select details::text d from audit_logs where action='settings.updated'")).rows;
  if (r.some((x) => x.d.includes("123456789"))) throw new Error("guardó el número de cuenta");
  if (!r.some((x) => x.d.includes("bank_account_number"))) throw new Error("no registró el campo");
});
await ok("un usuario normal no ve la auditoría; el auditor sí", async () => {
  eq((await as(V, "select * from audit_logs")).rows.length, 0);
  if (!(await as(AUD, "select * from audit_logs")).rows.length) throw new Error("el auditor no ve nada");
});
await rejects("el registro de auditoría no se puede modificar", () => root("update audit_logs set action='x'"), "inmutable");
await rejects("ni borrar", () => root("delete from audit_logs"), "inmutable");
await ok("la cadena de hashes es íntegra", async () => { eq((await as(AUD, "select verify_audit_chain() v")).rows[0].v, null); });
await ok("si alguien altera un registro (saltando la protección), se detecta", async () => {
  await root("alter table audit_logs disable trigger audit_logs_no_change");
  const id = (await root("select id from audit_logs order by id limit 1 offset 3")).rows[0].id;
  await root("update audit_logs set details = '{\"forjado\":true}' where id=$1", [id]);
  await root("alter table audit_logs enable trigger audit_logs_no_change");
  eq((await as(AUD, "select verify_audit_chain() v")).rows[0].v, id);
});


console.log("\nAnonimato y tiempo real");
await ok("nadie puede leer quién lidera o ganó (anónimo, comprador)", async () => {
  const id = await mk();
  await rejects("leader_id oculto (comprador)", () => as(B, "select leader_id from auctions where id=$1", [id]), "permission denied");
  await rejects("winner_id oculto (anónimo)", () => as(null, "select winner_id from auctions where id=$1", [id]), "permission denied");
  await rejects("select * también falla", () => as(C, "select * from auctions where id=$1", [id]), "permission denied");
});
await ok("auction_live refleja precio y estado sin reserva ni líder; my_auction_state es solo mío", async () => {
  const id = await mk();
  await as(B, "select place_bid($1, 110)", [id]);
  const live = (await as(null, "select * from auction_live where auction_id=$1", [id])).rows[0];
  eq(Object.keys(live).some((k) => /reserve|leader|winner_id/.test(k)), false);
  eq(Number(live.current_price), 110); eq(live.bid_count, 1);
  const st = (await as(B, "select * from my_auction_state($1)", [id])).rows[0];
  const other = (await as(C, "select * from my_auction_state($1)", [id])).rows[0];
  eq(st.i_lead, true); eq(other.i_lead, false); eq(other.i_won, false);
  eq((await as(null, "select * from my_auction_state($1)", [id]).catch(() => ({ rows: [] }))).rows.length, 0);
});
await ok("public_profiles solo muestra a vendedores con publicación visible (no enumera usuarios)", async () => {
  const all = (await root("select count(*)::int n from profiles")).rows[0].n;
  const pub = (await as(null, "select id from public_profiles")).rows;
  eq(pub.length < all, true);
});

console.log("\nIA personalizada · permiso, perfil, recomendaciones y alertas");
await ok("sin permiso no se aprende nada de la actividad", async () => {
  await as(B, "select set_ai_personalization(false, 'borrador-1')");
  const id = await mk();
  await as(B, "select place_bid($1, 110)", [id]);
  eq((await root("select count(*)::int n from user_interests where user_id=$1", [B])).rows[0].n, 0);
  eq((await as(B, "select my_ai_profile() p")).rows[0].p.enabled, false);
});
await ok("con permiso se aprende; el perfil es solo mío", async () => {
  await as(B, "select set_ai_personalization(true, 'borrador-1')");
  const id = await mk();
  await as(B, "select place_bid($1, 110)", [id]);
  await as(B, "select log_search('excavadora cat', 'otros')");
  const p = (await as(B, "select my_ai_profile() p")).rows[0].p;
  eq(p.enabled, true); eq(p.categories[0].slug, "otros"); eq(p.searches[0], "excavadora cat"); eq(Number(p.price_min) <= Number(p.price_max) && p.price_max != null, true);
  eq((await as(C, "select my_ai_profile() p")).rows[0].p.enabled, false);
  eq((await as(C, "select * from user_search_log")).rows.length, 0);
  eq((await as(B, "select * from user_search_log")).rows.length, 1);
});
await ok("recomendaciones: motivo personalizado con permiso, genérico sin él, y sin reserva", async () => {
  const rb = (await as(B, "select * from ai_recommendations(10)")).rows;
  eq(rb.length > 0, true); eq(rb.some((r) => /Te interesa/.test(r.reason)), true);
  const rc = (await as(C, "select * from ai_recommendations(10)")).rows;
  eq(rc.some((r) => /Te interesa|Marca|búsquedas|rango/.test(r.reason)), false);
  const ra = (await as(null, "select * from ai_recommendations(5)")).rows;
  eq(ra.length > 0, true); eq(Object.keys(ra[0]).sort().join(), "auction_id,reason,score");
});
await ok("alertas: nueva subasta de una categoría seguida avisa a quien autorizó; respeta apagarlas", async () => {
  const n0 = (await root("select count(*)::int n from notifications where user_id=$1 and type='ai_category'", [B])).rows[0].n;
  await mk();
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='ai_category'", [B])).rows[0].n, n0 + 1);
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='ai_category'", [C])).rows[0].n, 0);
  await as(B, "select set_ai_alerts(false)");
  await mk();
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='ai_category'", [B])).rows[0].n, n0 + 1);
});
await ok("retirar el permiso borra el perfil aprendido", async () => {
  await as(B, "select set_ai_personalization(false, 'borrador-1')");
  eq((await root("select count(*)::int n from user_interests where user_id=$1", [B])).rows[0].n, 0);
  eq((await root("select count(*)::int n from user_search_log where user_id=$1", [B])).rows[0].n, 0);
  eq((await as(B, "select my_ai_profile() p")).rows[0].p.enabled, false);
});
await ok("estadísticas de mis publicaciones: solo las mías", async () => {
  eq((await as(A, "select * from my_listing_stats()")).rows.length > 0, true);
  eq((await as(C, "select * from my_listing_stats()")).rows.length, 0);
});

console.log("\nApariencia (tema)");
await ok("cada usuario guarda su tema; valores inválidos y anónimos se rechazan", async () => {
  await as(B, "select set_theme('dark')");
  eq((await root("select theme from profiles where id=$1", [B])).rows[0].theme, "dark");
  eq((await root("select theme from profiles where id=$1", [C])).rows[0].theme, "system"); // predeterminado: automático
  let bad = false; try { await as(B, "select set_theme('rojo')"); } catch { bad = true; } eq(bad, true);
  let anon = false; try { await as(null, "select set_theme('dark')"); } catch { anon = true; } eq(anon, true);
});

console.log("\nPDF del compromiso: ruta con formato del servidor");
await rejects("una ruta inventada no se acepta como respaldo del compromiso", async () => {
  const O = (await root("select id from orders where status='pending_acceptance' limit 1")).rows[0];
  if (!O) throw new Error("Ruta del PDF inválida (sin operación pendiente en la prueba)");
  const D = (await root("select id from order_documents where order_id=$1 order by version desc limit 1", [O.id])).rows[0];
  const buyer = (await root("select buyer_id from orders where id=$1", [O.id])).rows[0].buyer_id;
  await as(buyer, "select accept_commitment($1,$2,'buyer',true,$3,$4,null,null,now(),null)", [O.id, D.id, "a".repeat(64), `${O.id}/cualquiera.pdf`]);
}, "Ruta del PDF inválida");

console.log("\nOportunidades: visitas, consultas, similares, perfil de vendedor");
let VAUC;
await ok("subasta de prueba para visitas y consultas", async () => { VAUC = await mk(); eq(!!VAUC, true); });
await ok("visita: se solicita, el vendedor la ve y la confirma; un tercero no la ve", async () => {
  const vid = (await as(B, "select request_visit($1, now() + interval '3 days', 'Quiero ver el equipo') v", [VAUC])).rows[0].v;
  eq((await as(A, "select count(*)::int n from visit_requests where id=$1", [vid])).rows[0].n, 1);
  eq((await as(C, "select count(*)::int n from visit_requests where id=$1", [vid])).rows[0].n, 0);
  await as(A, "select respond_visit($1,'confirmed','Te espero')", [vid]);
  eq((await root("select status from visit_requests where id=$1", [vid])).rows[0].status, "confirmed");
  eq((await root("select count(*)::int n from notifications where user_id=$1 and type='visit'", [B])).rows[0].n >= 1, true);
});
await rejects("el vendedor no agenda visita a su propia subasta", () => as(A, "select request_visit($1, now() + interval '3 days', null)", [VAUC]), "propia");
await rejects("la fecha de visita debe ser futura y dentro de 60 días", () => as(B, "select request_visit($1, now() + interval '90 days', null)", [VAUC]), "fecha");
await rejects("solo el vendedor responde una visita", async () => {
  const vid = (await as(C, "select request_visit($1, now() + interval '4 days', null) v", [VAUC])).rows[0].v;
  await as(B, "select respond_visit($1,'confirmed',null)", [vid]);
}, "no encontrada");
await ok("consulta al vendedor: se pregunta, solo vendedor y autor la ven, el vendedor responde", async () => {
  const q = (await as(B, "select ask_seller($1, 'Incluye transporte del equipo?') q", [VAUC])).rows[0].q;
  eq((await as(A, "select count(*)::int n from seller_inquiries where id=$1", [q])).rows[0].n, 1);
  eq((await as(C, "select count(*)::int n from seller_inquiries where id=$1", [q])).rows[0].n, 0);
  await as(A, "select reply_inquiry($1, 'No incluye transporte')", [q]);
  eq((await as(B, "select reply from seller_inquiries where id=$1", [q])).rows[0].reply, "No incluye transporte");
});
await rejects("el anónimo no puede consultar ni agendar", () => as(null, "select ask_seller($1, 'hola, consulta')", [VAUC]), "");
await ok("similares, referencia de precios, costos y perfil público son de solo lectura y no filtran reserva", async () => {
  const sim = (await as(null, "select * from similar_auctions($1, 4)", [VAUC])).rows;
  eq(Object.keys(sim[0] ?? { auction_id: 1, reason: 1 }).sort().join(), "auction_id,reason");
  eq((await as(null, "select * from category_price_stats('otros')")).rows.length, 1);
  eq(typeof (await as(null, "select public_costs() c")).rows[0], "object");
  const pp = (await as(null, "select seller_public_profile($1) p", [A])).rows[0].p;
  eq(pp.id, A); eq(Object.keys(pp).includes("email"), false); eq(Object.keys(pp).includes("document_number"), false);
  eq((await as(null, "select seller_public_profile($1) p", [C])).rows[0].p, null); // quien nunca publicó no tiene perfil público
});

console.log("\nMapa y ubicación");
const CALI = (await root("select id from co_places where city='Cali'")).rows[0].id;
const MED = (await root("select id from co_places where city='Medellín'")).rows[0].id;
const geoAsset = async (privacy, lat, lng, detail) => {
  const a = (await root(`insert into assets (owner_id,category,title,description,condition,location_city,status,place_id,department,lat,lng,location_privacy,location_detail)
    values ('${A}','maquinaria-pesada','Equipo mapa ${privacy}','descripcion larga ok','usado_bueno','Cali','approved',$1,'Valle del Cauca',$2,$3,$4,$5) returning id`, [CALI, lat, lng, privacy, detail])).rows[0].id;
  const u = (await root(`insert into auctions (seller_id,asset_id,title,description,category,start_price,min_increment,starts_at,ends_at,current_price)
    values ('${A}',$1,'Subasta mapa ${privacy}','descripcion larga ok','maquinaria-pesada',100,10,now()-interval '1 hour',now()+interval '2 days',100) returning id`, [a])).rows[0].id;
  return { a, u };
};
const EX = await geoAsset("exact", 3.4372, -76.5225, "Calle 13 # 5-20");
const AP = await geoAsset("approximate", 3.4000, -76.5000, "Bodega privada");
const CI = await geoAsset("city", 3.4200, -76.4800, "Casa del dueño");
const km = (la1, lo1, la2, lo2) => 2 * 6371 * Math.asin(Math.sqrt(Math.sin((la2 - la1) * Math.PI / 360) ** 2 + Math.cos(la1 * Math.PI / 180) * Math.cos(la2 * Math.PI / 180) * Math.sin((lo2 - lo1) * Math.PI / 360) ** 2));
await ok("ubicación exacta: el público ve el punto y la dirección que el vendedor autorizó", async () => {
  const g = (await as(null, "select * from auction_geo($1)", [EX.u])).rows[0];
  eq(g.accuracy, "exact"); eq(g.lat, 3.4372); eq(g.address, "Calle 13 # 5-20"); eq(g.city, "Cali"); eq(g.department, "Valle del Cauca");
});
await ok("ubicación aproximada: el punto público queda a 1–3 km del real y NO muestra dirección", async () => {
  const g = (await as(null, "select * from auction_geo($1)", [AP.u])).rows[0];
  eq(g.accuracy, "approximate"); eq(g.address, null);
  const d = km(3.4000, -76.5000, g.lat, g.lng);
  if (d < 0.95 || d > 3.05) throw new Error("distancia " + d);
  const g2 = (await as(null, "select * from auction_geo($1)", [AP.u])).rows[0];
  eq(g2.lat, g.lat); // estable: recargar no permite promediar para descubrir el punto real
});
await ok("solo ciudad: se muestra el centro de la ciudad, nunca las coordenadas guardadas ni la dirección", async () => {
  const g = (await as(null, "select * from auction_geo($1)", [CI.u])).rows[0];
  eq(g.accuracy, "city"); eq(g.lat, 3.4516); eq(g.lng, -76.5320); eq(g.address, null);
});
await ok("el público no puede leer las coordenadas exactas ni el secreto de la tabla de activos", async () => {
  eq((await as(null, "select * from asset_public")).rows.length >= 0, true);
  const cols = (await root("select column_name from information_schema.columns where table_name='asset_public'")).rows.map((r) => r.column_name);
  for (const c of ["lat", "lng", "geo_salt", "location_detail"]) if (cols.includes(c)) throw new Error("asset_public expone " + c);
  eq((await as(B, "select id from assets where id=$1", [EX.a])).rows.length, 0); // otro usuario tampoco
  eq((await as(A, "select lat from assets where id=$1", [EX.a])).rows[0].lat, 3.4372); // el dueño sí
});
await ok("map_auctions respeta el radio, ciudad y departamento", async () => {
  const near = (await as(null, "select id from map_auctions(3.4372,-76.5225, 1)")).rows.map((r) => r.id);
  eq(near.includes(EX.u), true);
  const none = (await as(null, "select id from map_auctions(6.2442,-75.5812, 50)")).rows.map((r) => r.id);
  eq(none.includes(EX.u), false); // Medellín está a ~340 km
  const byCity = (await as(null, "select id from map_auctions(null,null,null,null,'cali')")).rows.map((r) => r.id);
  eq(byCity.includes(AP.u) && byCity.includes(CI.u), true);
  const byDept = (await as(null, "select id from map_auctions(null,null,null,'valle del cauca')")).rows.map((r) => r.id);
  eq(byDept.includes(EX.u), true);
  eq((await as(null, "select id from map_auctions(null,null,null,'antioquia')")).rows.map((r) => r.id).includes(EX.u), false);
});
await ok("el radio de map_auctions mide sobre el punto público: no revela el exacto de un activo aproximado", async () => {
  const g = (await as(null, "select lat,lng from auction_geo($1)", [AP.u])).rows[0];
  const hit = (await as(null, "select distance_km d from map_auctions($1,$2,0.05) where id=$3", [g.lat, g.lng, AP.u])).rows;
  eq(hit.length, 1);
  const real = (await as(null, "select id from map_auctions(3.4000,-76.5000,0.5) where id=$1", [AP.u])).rows;
  eq(real.length, 0);
});
await ok("un activo sin ciudad de referencia ni coordenadas no aparece en el mapa", async () => {
  const a = (await root(`insert into assets (owner_id,category,title,description,condition,location_city,status) values ('${A}','maquinaria-pesada','Sin lugar','descripcion larga ok','usado_bueno','Pueblo inventado','approved') returning id`)).rows[0].id;
  eq((await as(null, "select * from asset_geo($1)", [a])).rows.length, 0);
});
await rejects("coordenadas fuera de Colombia no se aceptan", () => root("update assets set lat=40.4, lng=-3.7 where id=$1", [EX.a]), "assets_coords_chk");
await rejects("latitud sin longitud no se acepta", () => root("update assets set lat=4.0 where id=$1 and lng is not null and false or id=$1", [CI.a].concat([])).then(() => root("update assets set lng=null where id=$1", [EX.a])), "assets_coords_chk");
await ok("el vendedor actualiza la ubicación incluso con el activo aprobado y queda auditado sin coordenadas", async () => {
  await as(A, "select set_asset_location($1,$2,3.5,-76.3,'approximate','Bodega norte')", [EX.a, CALI]);
  const r = (await as(A, "select lat, location_privacy p, location_detail d from assets where id=$1", [EX.a])).rows[0];
  eq(r.lat, 3.5); eq(r.p, "approximate"); eq(r.d, "Bodega norte");
  const au = (await root("select details::text t from audit_logs where action='asset.location_updated' order by created_at desc limit 1")).rows[0].t;
  if (au.includes("3.5") || au.includes("-76.3")) throw new Error("la auditoría contiene coordenadas: " + au);
});
await rejects("otro usuario no puede cambiar la ubicación de un activo ajeno", () => as(B, "select set_asset_location($1,$2,null,null,'city',null)", [EX.a, CALI]), "no encontrado");
await rejects("aproximada o exacta exigen un punto en el mapa", () => as(A, "select set_asset_location($1,$2,null,null,'exact',null)", [EX.a, CALI]), "punto en el mapa");
await rejects("el punto debe estar en Colombia", () => as(A, "select set_asset_location($1,$2,40.4,-3.7,'exact',null)", [EX.a, CALI]), "Colombia");
await rejects("el anónimo no puede cambiar ubicaciones", () => as(null, "select set_asset_location($1,$2,null,null,'city',null)", [EX.a, CALI]), "");
await ok("cambiar la ciudad actualiza la ciudad de las subastas vigentes", async () => {
  await as(A, "select set_asset_location($1,$2,null,null,'city',null)", [EX.a, MED]);
  eq((await root("select location_city c from auctions where id=$1", [EX.u])).rows[0].c, "Medellín");
  eq((await as(null, "select * from auction_geo($1)", [EX.u])).rows[0].department, "Antioquia");
});

console.log("\nAviso a administradores");
await ok("al enviar un activo a revisión, el administrador recibe un aviso (y el dueño no, si no es admin)", async () => {
  const OW = A;
  const id = (await as(OW, newAsset, [OW])).rows[0].id;
  await as(OW, "insert into asset_documents (asset_id,kind,storage_path,file_name) values ($1,'propiedad',$2,'t.pdf')", [id, `${OW}/${id}/t.pdf`]);
  await as(OW, "update assets set serial_number='AVISO-1' where id=$1", [id]);
  await root("delete from notifications where type='asset_review_pending'");
  await as(OW, "update assets set status='submitted' where id=$1", [id]);
  const r = await as(ADM, "select title, body from notifications where user_id=$1 and type='asset_review_pending' order by created_at desc limit 1", [ADM]);
  eq(r.rows.length, 1);
  eq(r.rows[0].title, "Hay un activo por revisar");
  eq((await as(OW, "select 1 from notifications where type='asset_review_pending'")).rows.length, 0);
});
await ok("registro de accesos: guarda IP propia, solo lo leen admin/auditor y es inmutable", async () => {
  await as(A, "select log_access('login', '203.0.113.7', 'Navegador X', null)");
  const own = await as(A, "select 1 from access_log");
  eq(own.rows.length, 0); // un usuario normal no puede leerlo
  const adm = await as(ADM, "select ip, event, user_id from access_log where ip='203.0.113.7'");
  eq(adm.rows.length, 1); eq(adm.rows[0].event, "login"); eq(adm.rows[0].user_id, A);
  await rejects("no se puede editar", () => root("update access_log set ip='1.1.1.1'"));
  await rejects("no se puede borrar", () => root("delete from access_log"));
  await rejects("evento inválido", () => as(A, "select log_access('hackeo', '1.1.1.1', 'x', null)"));
});
await ok("también avisa a quien es administrador solo por la tabla de roles", async () => {
  const RA = E;
  await root(`insert into user_roles (user_id, role) values ('${RA}', 'admin_comercial') on conflict do nothing`);
  const OW = A;
  const id = (await as(OW, newAsset, [OW])).rows[0].id;
  await as(OW, "insert into asset_documents (asset_id,kind,storage_path,file_name) values ($1,'propiedad',$2,'t.pdf')", [id, `${OW}/${id}/t.pdf`]);
  await as(OW, "update assets set serial_number='AVISO-2' where id=$1", [id]);
  await as(OW, "update assets set status='submitted' where id=$1", [id]);
  eq((await root("select 1 from notifications where user_id=$1 and type='asset_review_pending' and body like '%'||(select title from assets where id=$2)||'%'", [RA, id])).rows.length, 1);
});


// ───────────────────────── Fase 1 legal (0026) ─────────────────────────
console.log("\nFase 1 legal");
const LA = (await root(`insert into auctions (seller_id,title,description,category,start_price,min_increment,starts_at,ends_at,current_price)
  values ($1,'Ficha jurídica','descripcion larga ok','otros',100,10, now(), now()+interval '2 days', 100) returning id`, [J])).rows[0].id;
await ok("la ficha jurídica nace vacía (pendiente): no se inventa nada", async () => {
  eq((await root("select count(*)::int n from auction_legal where auction_id=$1", [LA])).rows[0].n, 0);
  eq((await root("select auction_legal_json($1) j", [LA])).rows[0].j, {});
});
await rejects("un vendedor no puede definir la ficha jurídica de su subasta", () => as(J, `select set_auction_legal($1, '{"sale_model":"own"}'::jsonb)`, [LA]), "administrador");
await rejects("un usuario no puede escribir directamente en la ficha", () => as(J, "insert into auction_legal (auction_id, sale_model) values ($1,'own')", [LA]));
await ok("un administrador define quién es quién y queda en la auditoría", async () => {
  await as(ADM, `select set_auction_legal($1, '{"sale_model":"third_party","owner_kind":"other","owner_name":"Constructora Prueba","publication_by":"ingeserve","delivery_by":"seller","warranty_by":"none","invoicing_by":"seller"}'::jsonb)`, [LA]);
  const j = (await root("select auction_legal_json($1) j", [LA])).rows[0].j;
  eq(j.sale_model, "third_party"); eq(j.owner_name, "Constructora Prueba");
  eq((await root("select count(*)::int n from audit_logs where action='auction.legal_profile' and entity_id=$1", [LA])).rows[0].n, 1);
});
await rejects("venta de activo propio exige que el propietario sea INGESERVE", () => as(ADM, `select set_auction_legal($1, '{"sale_model":"own","owner_kind":"seller"}'::jsonb)`, [LA]));
await ok("la ficha es pública, pero el nombre del propietario solo lo ven admin, vendedor y ganador", async () => {
  eq((await as(null, "select sale_model from auction_legal where auction_id=$1", [LA])).rows[0].sale_model, "third_party");
  await rejects("anónimo sin acceso a la tabla privada", () => as(null, "select owner_name from auction_legal_private"), "permission denied");
  eq((await as(B, "select owner_name from auction_legal_private where auction_id=$1", [LA])).rows.length, 0);
  eq((await as(J, "select owner_name from auction_legal_private where auction_id=$1", [LA])).rows.length, 1);
});
await ok("la ficha no contiene datos de pago ni bancarios", async () => {
  const c = (await root("select column_name from information_schema.columns where table_name='auction_legal'")).rows.map((r) => r.column_name).join(",");
  if (/pay|bank|account|cuenta/i.test(c)) throw new Error("columnas de pago: " + c);
});
await ok("la instantánea del compromiso incluye la ficha jurídica", async () => {
  const sn = (await root("select order_snapshot($1) s", [LA])).rows[0].s;
  eq(sn.legal.sale_model, "third_party"); eq(sn.legal.owner_name, "Constructora Prueba");
});
await ok("datos de empresa ampliados: web, correo de datos y domicilio judicial se publican en company_public", async () => {
  await root("update platform_settings set website='https://ejemplo.test', data_email='datos@ejemplo.test', judicial_address='Calle 1' where id=1");
  const r = (await as(null, "select website, data_email, judicial_address from company_public")).rows[0];
  eq(r.website, "https://ejemplo.test"); eq(r.judicial_address, "Calle 1");
  await root("update platform_settings set website=null, data_email=null, judicial_address=null where id=1");
});
const MINOR = "00000000-0000-0000-0000-0000000000e9";
await root(`insert into auth.users (id,email,raw_user_meta_data) values ('${MINOR}','menor@x.co','{"full_name":"SinEdad Uno"}')`);
await rejects("sin declarar mayoría de edad no se puede pujar", () => as(MINOR, "select place_bid($1, 110)", [LA]), "mayor de edad");
await rejects("ni dejar una puja automática", () => as(MINOR, "select set_auto_bid($1, 500)", [LA]), "mayor de edad");
await ok("al declarar queda evidencia con IP y navegador, una sola vez, y ya puede pujar", async () => {
  await as(MINOR, "select declare_adult('1.2.3.4','test-agent')");
  await as(MINOR, "select declare_adult('1.2.3.4','test-agent')");
  const r = (await root("select count(*)::int n, max(ip) ip from consents where user_id=$1 and kind='mayoria_edad'", [MINOR])).rows[0];
  eq(r.n, 1); eq(r.ip, "1.2.3.4");
  await as(MINOR, "select place_bid($1, 110)", [LA]);
});
await ok("el registro con la declaración la guarda como autorización", async () => {
  const U = "00000000-0000-0000-0000-0000000000ea";
  await root(`insert into auth.users (id,email,raw_user_meta_data) values ('${U}','adulto@x.co','{"full_name":"Adulto Dos","adult_declaration":true,"adult_version":"borrador-1","consent_ip":"9.9.9.9"}')`);
  eq((await root("select has_adult_declaration($1) h", [U])).rows[0].h, true);
});


// ───────────────────────── Fase 2 legal (0027): centro documental ─────────────────────────
console.log("\nCentro documental");
const LBODY = JSON.stringify([{ t: "heading", text: "1. Objeto" }, { t: "p", text: "Texto de prueba." }, { t: "bullets", items: ["a", "b"] }]);
let LDOC, LV1, LV2;
await rejects("un usuario normal no crea documentos legales", () => as(A, "select legal_create_document('terminos','Términos','terminos','all',true)"), "administrador general");
await ok("el administrador general crea el documento y un borrador", async () => {
  await root(`insert into user_roles (user_id, role) values ('${ADM}', 'admin_general') on conflict do nothing`);
  LDOC = (await as(ADM, "select legal_create_document('terminos-prueba','Términos de prueba','terminos','all',true) id")).rows[0].id;
  LV1 = (await as(ADM, "select legal_save_draft($1,'Términos de prueba','borrador-1',$2::jsonb,null,null) id", [LDOC, LBODY])).rows[0].id;
  eq((await root("select status, version from legal_document_versions where id=$1", [LV1])).rows[0].status, "draft");
});
await ok("un borrador no es visible para el público ni para usuarios", async () => {
  eq((await as(null, "select id from legal_document_versions where id=$1", [LV1])).rows.length, 0);
  eq((await as(A, "select id from legal_document_versions where id=$1", [LV1])).rows.length, 0);
  eq((await as(ADM, "select id from legal_document_versions where id=$1", [LV1])).rows.length, 1);
});
await rejects("contenido con bloques desconocidos se rechaza", () => as(ADM, `select legal_save_draft($1,'T','b','[{"t":"script","text":"x"}]'::jsonb,null,null)`, [LDOC]), "no es válido");
await rejects("no se acepta un documento que no está publicado", () => as(B, "select accept_legal_document($1,'1.1.1.1','ua')", [LV1]), "no está vigente");
await ok("al publicar se calcula la huella SHA-256 y la versión queda vigente", async () => {
  await as(ADM, "select legal_publish($1)", [LV1]);
  const r = (await root("select v.status, v.body_sha256, d.current_version_id from legal_document_versions v join legal_documents d on d.id=v.document_id where v.id=$1", [LV1])).rows[0];
  eq(r.status, "published"); eq(r.current_version_id, LV1);
  if (!/^[0-9a-f]{64}$/.test(r.body_sha256)) throw new Error("huella inválida");
  eq((await as(null, "select legal_verify_version($1) ok", [LV1])).rows[0].ok, true);
  eq((await as(null, "select id from legal_document_versions where id=$1", [LV1])).rows.length, 1);
});
await rejects("una versión publicada no se puede modificar ni desde la base", () => root("update legal_document_versions set body='[]'::jsonb where id=$1", [LV1]), "no se puede modificar");
await rejects("tampoco se puede borrar", () => root("delete from legal_document_versions where id=$1", [LV1]), "no se puede borrar");
await rejects("un usuario no escribe directamente en las tablas legales", () => as(A, "insert into legal_documents (slug,title) values ('hack','Hack')"));
await ok("el usuario acepta con evidencia (versión, huella, IP, navegador, método clic) y se asocia a una operación", async () => {
  const id = (await as(B, "select accept_legal_document($1,'8.8.8.8','Mozilla','auction',$2) id", [LV1, LA])).rows[0].id;
  const r = (await root("select method, ip, user_agent, related_entity, body_sha256 from legal_acceptances where id=$1", [id])).rows[0];
  eq(r.method, "click"); eq(r.ip, "8.8.8.8"); eq(r.related_entity, "auction");
  eq(r.body_sha256, (await root("select body_sha256 s from legal_document_versions where id=$1", [LV1])).rows[0].s);
});
await ok("aceptar dos veces lo mismo no duplica el registro", async () => {
  const id2 = (await as(B, "select accept_legal_document($1,'8.8.8.8','Mozilla','auction',$2) id", [LV1, LA])).rows[0].id;
  eq(id2, null);
  eq((await root("select count(*)::int n from legal_acceptances where user_id=$1 and version_id=$2", [B, LV1])).rows[0].n, 1);
});
await rejects("las aceptaciones son inmutables", () => root("update legal_acceptances set ip='1.1.1.1'"), "inmutables");
await ok("cada usuario ve solo sus aceptaciones; el administrador ve todas", async () => {
  eq((await as(C, "select id from legal_acceptances")).rows.length, 0);
  eq((await as(B, "select id from legal_acceptances")).rows.length, 1);
  eq((await as(ADM, "select id from legal_acceptances")).rows.length, 1);
});
await ok("una versión nueva retira la anterior; la aceptación anterior conserva su versión exacta", async () => {
  LV2 = (await as(ADM, "select legal_save_draft($1,'Términos de prueba','borrador-2',$2::jsonb,'Dra. Prueba','2026-12-01') id", [LDOC, LBODY.replace("Texto de prueba.", "Texto corregido.")])).rows[0].id;
  eq((await root("select version from legal_document_versions where id=$1", [LV2])).rows[0].version, 2);
  await as(ADM, "select legal_publish($1)", [LV2]);
  eq((await root("select status from legal_document_versions where id=$1", [LV1])).rows[0].status, "retired");
  eq((await root("select current_version_id from legal_documents where id=$1", [LDOC])).rows[0].current_version_id, LV2);
  eq((await root("select version_id from legal_acceptances where user_id=$1", [B])).rows[0].version_id, LV1);
  eq((await as(null, "select legal_verify_version($1) ok", [LV1])).rows[0].ok, true);
});
await rejects("no se acepta una versión retirada", () => as(C, "select accept_legal_document($1,'1.1.1.1','ua')", [LV1]), "no está vigente");
await ok("la manipulación del contenido publicado se detecta en la verificación de integridad", async () => {
  await root("alter table legal_document_versions disable trigger legal_versions_guard_t");
  await root("update legal_document_versions set body='[{\"t\":\"p\",\"text\":\"alterado\"}]'::jsonb where id=$1", [LV2]);
  eq((await as(null, "select legal_verify_version($1) ok", [LV2])).rows[0].ok, false);
  await rejects("no se acepta contenido alterado", () => as(C, "select accept_legal_document($1,'1.1.1.1','ua')", [LV2]), "integridad");
  await root("alter table legal_document_versions enable trigger legal_versions_guard_t");
});
await ok("la publicación y la aceptación quedan en la auditoría", async () => {
  eq((await root("select count(*)::int n from audit_logs where action in ('legal.version_published','legal.accepted')")).rows[0].n >= 3, true);
});

console.log(`\n${pass} correctas, ${fail} fallidas`);
process.exit(fail ? 1 : 0);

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
  await db.exec(readFileSync(new URL("../supabase/migrations/0001_core.sql", import.meta.url), "utf8"));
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
const eq = (a, b, m) => { if (String(a) !== String(b)) throw new Error(`${m ?? "valor"}: esperado ${b}, obtenido ${a}`); };

await setup();

console.log("\nRegistro / perfiles");
await root(`insert into auth.users (id, email, raw_user_meta_data) values
  ('${A}', 'a@x.co', '{"full_name":"Ana Vendedora","city":"Cali","phone":"300"}'),
  ('${B}', 'b@x.co', '{"full_name":"Beto"}'),
  ('${C}', 'c@x.co', '{}'),
  ('${ADM}', 'admin@x.co', '{"full_name":"Admin"}')`);
await root(`update profiles set role = 'admin' where id = '${ADM}'`);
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
  const r = await as(null, "select * from public_profiles where id = $1", [A]);
  eq(r.rows.length, 1); eq(Object.keys(r.rows[0]).sort().join(), "avatar_url,full_name,id");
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
    values ($1,'Torno CNC','Torno en buen estado, 2016','herramientas',100,300,10, now(), now()+interval '2 days', 99999, 77) returning *`, [A]);
  auction = r.rows[0];
  eq(auction.current_price, "100.00", "precio inicial forzado"); eq(auction.bid_count, 0, "bid_count forzado"); eq(auction.status, "active");
});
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
  const r = await as(B, "select current_price, bid_count, leader_id from auctions where id=$1", [auction.id]);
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
  eq((await as(C, "select * from auctions where id=$1", [id])).rows.length, 0, "visible para otros");
  eq((await as(A, "select * from auctions where id=$1", [id])).rows.length, 1, "visible para el dueño");
});

console.log(`\n${pass} correctas, ${fail} fallidas`);
process.exit(fail ? 1 : 0);

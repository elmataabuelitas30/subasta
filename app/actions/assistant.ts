"use server";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { AUCTION_COLS, assetIdsMatching } from "@/lib/queries";
import { aiRecommended } from "@/lib/ai";
import { parseIntent } from "@/lib/assistant";
import type { Auction } from "@/lib/types";

export type Card = { id: string; title: string; image: string | null; price: number; bids: number; status: string; endsAt: string; startsAt: string; city: string | null; hasReserve: boolean; reason?: string };
export type Answer = { text: string; cards: Card[]; links?: { href: string; label: string }[] };

const toCard = (a: Auction, reason?: string): Card => ({ id: a.id, title: a.title, image: a.images?.[0] ?? null, price: Number(a.current_price), bids: a.bid_count, status: a.status, endsAt: a.ends_at, startsAt: a.starts_at, city: a.location_city ?? null, hasReserve: !!a.has_reserve, reason });
const cop = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
const sanitize = (q: string) => q.replace(/[%,()*\\_]/g, " ").trim();

export async function askAssistant(message: string): Promise<Answer> {
  const msg = message.trim().slice(0, 300);
  if (msg.length < 2) return { text: "Escribe qué estás buscando, por ejemplo: «Busco una retroexcavadora por menos de 150 millones».", cards: [] };
  const sb = await createClient();
  const me = await getAccess();
  const { data: brandRows } = await sb.from("asset_public").select("brand").not("brand", "is", null).limit(200);
  const brands = [...new Set(((brandRows as { brand: string }[]) ?? []).map((b) => b.brand))];
  const it = parseIntent(msg, brands);

  if (it.seller && !it.reco) {
    if (me?.canSell) return { text: "Como vendedor autorizado puedes registrar activos con su ficha técnica y fotografías, y luego crear la subasta. En cada activo verás sugerencias reales para mejorar la publicación (fotos y datos que faltan) y en «Mis subastas» el interés que genera cada una (visitas, ofertas y seguidores).", cards: [], links: [{ href: "/panel/activos", label: "Mis activos" }, { href: "/panel/vendedor", label: "Mis subastas" }] };
    return { text: "Para publicar maquinaria necesitas una cuenta de vendedor autorizada. Todas las cuentas empiezan como comprador; solicita la cuenta y un administrador la revisa.", cards: [], links: [{ href: "/panel/solicitar-vendedor", label: "Solicitar cuenta de vendedor" }] };
  }
  if (it.compare) return { text: "Para comparar dos equipos selecciónalos con «Comparar» en las tarjetas de resultados y pulsa «Comparar seleccionados». Mostraré solo datos reales de sus fichas. Prueba primero con una búsqueda, por ejemplo «Muéstrame maquinaria».", cards: [] };

  await sb.rpc("log_search", { p_q: [it.brand, ...it.terms.filter((w) => !it.categoryWords.includes(w))].filter(Boolean).join(" ") || msg, p_category: it.category ?? "" });

  if (it.reco && !it.brand && !it.terms.length || it.reco && it.category) {
    const { items, personalized } = await aiRecommended(12);
    const rows = items.filter((r) => !it.category || r.a.category === it.category).slice(0, 6);
    if (!rows.length) return { text: "Ahora mismo no hay subastas activas que recomendar con ese criterio.", cards: [] };
    return { text: personalized ? "Estas son subastas activas elegidas según tus intereses autorizados (cada tarjeta indica el motivo)." : "Estas son subastas activas populares o próximas a cerrar. Si activas la personalización en «Privacidad y datos», las ajusto a tus intereses.", cards: rows.map((r) => toCard(r.a, r.reason)), links: personalized ? undefined : [{ href: "/panel/privacidad", label: "Activar personalización" }] };
  }

  const assetIds = await assetIdsMatching([it.brand, ...it.terms].filter(Boolean) as string[]);
  const build = (strict: boolean, status: string[]) => {
    let q = sb.from("auctions").select(AUCTION_COLS).in("status", status);
    if (status.includes("active")) q = q.gt("ends_at", new Date().toISOString());
    if (strict) {
      const words = [it.brand, ...it.terms].filter(Boolean) as string[];
      const ors = words.flatMap((w) => { const s = sanitize(w); return s ? [`title.ilike.%${s}%`, `description.ilike.%${s}%`] : []; });
      if (assetIds.length) ors.push(`asset_id.in.(${assetIds.join(",")})`);
      if (ors.length) q = q.or(ors.join(","));
    }
    if (it.category) q = q.eq("category", it.category);
    if (it.maxPrice != null) q = q.lte("current_price", it.maxPrice);
    if (it.minPrice != null) q = q.gte("current_price", it.minPrice);
    return it.upcoming && status.includes("scheduled") ? q.order("starts_at", { ascending: true }).limit(6) : q.order("ends_at", { ascending: true }).limit(6);
  };
  const criteria = [it.brand && `marca ${it.brand}`, it.category && "categoría relacionada", it.maxPrice != null && `hasta ${cop(it.maxPrice)}`, it.minPrice != null && `desde ${cop(it.minPrice)}`].filter(Boolean).join(", ");

  let found: Auction[] = []; let note = "";
  if (it.upcoming) {
    found = ((await build(true, ["scheduled"])).data as unknown as Auction[]) ?? [];
    if (!found.length) { note = "No hay subastas programadas que coincidan. "; found = ((await build(true, ["active"])).data as unknown as Auction[]) ?? []; if (found.length) note += "Estas están activas y cierran pronto: "; }
    else note = "Subastas próximas a comenzar: ";
  } else {
    found = ((await build(true, ["active"])).data as unknown as Auction[]) ?? [];
    if (!found.length && it.category && it.terms.length) { found = ((await build(false, ["active"])).data as unknown as Auction[]) ?? []; if (found.length) note = "No encontré coincidencias exactas con tus palabras; te muestro lo activo en esa categoría: "; }
  }
  if (!found.length) return { text: `No encontré subastas activas${criteria ? ` con ${criteria}` : ""} en este momento. No voy a inventar resultados: prueba con otra marca, otra categoría o un precio mayor, o explora el catálogo completo.`, cards: [], links: [{ href: "/subastas", label: "Ver todas las subastas" }] };
  return { text: `${note || ""}Encontré ${found.length} ${found.length === 1 ? "subasta" : "subastas"}${criteria ? ` (${criteria})` : ""}. Los precios son los actuales de cada subasta.`, cards: found.map((a) => toCard(a)) };
}

export type Comparison = { error?: string; titles?: [string, string]; rows?: [string, string, string][] };

export async function compareAuctions(a: string, b: string): Promise<Comparison> {
  if (!/^[0-9a-f-]{36}$/i.test(a) || !/^[0-9a-f-]{36}$/i.test(b) || a === b) return { error: "Selecciona dos subastas distintas." };
  const sb = await createClient();
  const { data } = await sb.from("auctions").select(AUCTION_COLS).in("id", [a, b]);
  const auctions = new Map(((data as unknown as Auction[]) ?? []).map((x) => [x.id, x]));
  const [x, y] = [auctions.get(a), auctions.get(b)];
  if (!x || !y) return { error: "No se encontraron las subastas." };
  const { data: assets } = await sb.from("asset_public").select("*").in("id", [x.asset_id ?? "", y.asset_id ?? ""].filter(Boolean));
  const as = new Map(((assets as { id: string; brand: string | null; model: string | null; year: number | null; condition: string; location_city: string; specs: Record<string, string | number> | null; inspection_result: string | null }[]) ?? []).map((r) => [r.id, r]));
  const ax = x.asset_id ? as.get(x.asset_id) : undefined, ay = y.asset_id ? as.get(y.asset_id) : undefined;
  const v = (n: unknown) => (n === null || n === undefined || n === "" ? "—" : String(n));
  const rows: [string, string, string][] = [
    ["Precio actual", cop(Number(x.current_price)), cop(Number(y.current_price))],
    ["Precio inicial", cop(Number(x.start_price)), cop(Number(y.start_price))],
    ["Pujas", v(x.bid_count), v(y.bid_count)],
    ["Cierra", new Date(x.ends_at).toLocaleString("es-CO"), new Date(y.ends_at).toLocaleString("es-CO")],
    ["Ubicación", v(x.location_city ?? ax?.location_city), v(y.location_city ?? ay?.location_city)],
    ["Marca", v(ax?.brand), v(ay?.brand)], ["Modelo", v(ax?.model), v(ay?.model)], ["Año", v(ax?.year), v(ay?.year)],
    ["Estado", v(ax?.condition), v(ay?.condition)], ["Inspección", v(ax?.inspection_result), v(ay?.inspection_result)],
  ];
  const keys = [...new Set([...Object.keys(ax?.specs ?? {}), ...Object.keys(ay?.specs ?? {})])];
  for (const k of keys) rows.push([k, v(ax?.specs?.[k]), v(ay?.specs?.[k])]);
  return { titles: [x.title, y.title], rows };
}

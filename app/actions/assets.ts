"use server";
import { recordAccess } from "@/lib/accessLog";
import { revalidatePath } from "next/cache";
import { createHash } from "node:crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { createClient } from "@/lib/supabase/server";
import { CONDITION_LABEL, INSPECTION_RESULT } from "@/lib/legal";
import type { ChecklistItem } from "@/lib/types";

export type Res = { error?: string; ok?: string; id?: string } | undefined;

export type AssetInput = {
  category: string; title: string; description: string; brand: string; model: string; year: string;
  serial_number: string; condition: string; location_detail: string;
  place_id: string; lat: string; lng: string; location_privacy: string;
  specs: Record<string, string>; images: string[];
};

const dbError = (e: { code?: string; message: string }) =>
  e.code === "23505" ? "Ya existe un activo con ese número de serie en revisión o aprobado."
  : e.code === "P0001" ? e.message
  : e.message.includes("row-level security") ? "No tienes permiso para esta acción (¿tu cuenta es de vendedor verificado?)."
  : "No se pudo guardar. Revisa los datos e inténtalo de nuevo.";

// ── Propietario ──
export async function saveAsset(id: string | null, input: AssetInput): Promise<Res> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Inicia sesión." };
  const title = input.title.trim(), description = input.description.trim();
  if (title.length < 4) return { error: "El nombre debe tener al menos 4 caracteres." };
  if (description.length < 10) return { error: "Describe el activo con al menos 10 caracteres." };
  if (!input.category) return { error: "Elige una categoría." };
  if (!CONDITION_LABEL[input.condition]) return { error: "Indica el estado del activo." };
  const placeId = Number(input.place_id);
  if (!Number.isInteger(placeId) || placeId <= 0) return { error: "Elige el departamento y la ciudad donde está el activo." };
  if (!["exact", "approximate", "city"].includes(input.location_privacy)) return { error: "Elige qué ubicación ven los compradores." };
  const lat = input.lat.trim() ? Number(input.lat) : null, lng = input.lng.trim() ? Number(input.lng) : null;
  if ((lat === null) !== (lng === null)) return { error: "Indica latitud y longitud, o ninguna." };
  if (lat !== null && lng !== null && !(lat >= -4.3 && lat <= 13.5 && lng >= -82 && lng <= -66.8)) return { error: "Las coordenadas deben estar en Colombia." };
  if (input.location_privacy !== "city" && lat === null) return { error: "Para mostrar la ubicación exacta o aproximada marca el punto del equipo en el mapa." };
  const { data: place } = await sb.from("co_places").select("id,city,department").eq("id", placeId).maybeSingle();
  if (!place) return { error: "Elige una ciudad de la lista." };
  const year = input.year.trim() ? Number(input.year) : null;
  if (year !== null && !(Number.isInteger(year) && year >= 1950 && year <= new Date().getFullYear() + 1)) return { error: "Revisa el año." };
  const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/auction-images/${u.user.id}/`;
  if (input.images.some((i) => !i.startsWith(prefix))) return { error: "Imagen no válida." };

  // Solo se guardan los campos de ficha técnica definidos por la categoría.
  const { data: cat } = await sb.from("categories").select("specs").eq("slug", input.category).maybeSingle();
  const specs: Record<string, string | number> = {};
  for (const f of (cat?.specs as { key: string; type: string }[] | undefined) ?? []) {
    const v = (input.specs[f.key] ?? "").trim();
    if (!v) continue;
    if (f.type === "number") { const n = Number(v.replace(",", ".")); if (!Number.isFinite(n) || n < 0) return { error: `Revisa el valor de "${f.key}".` }; specs[f.key] = n; }
    else specs[f.key] = v.slice(0, 120);
  }
  const row = {
    category: input.category, title, description, brand: input.brand.trim() || null, model: input.model.trim() || null, year,
    serial_number: input.serial_number.trim() || null, condition: input.condition, location_city: place.city, department: place.department, place_id: place.id,
    lat, lng, location_privacy: input.location_privacy, location_detail: input.location_detail.trim() || null, specs, images: input.images,
  };
  const q = id
    ? await sb.from("assets").update(row).eq("id", id).select("id").single()
    : await sb.from("assets").insert({ ...row, owner_id: u.user.id }).select("id").single();
  if (q.error) return { error: dbError(q.error) };
  revalidatePath("/panel/activos");
  return { id: q.data.id, ok: "Guardado." };
}

export async function submitAsset(id: string): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.from("assets").update({ status: "submitted" }).eq("id", id);
  if (error) return { error: dbError(error) };
  await recordAccess("asset_submit", id);
  revalidatePath(`/panel/activos/${id}`); revalidatePath("/panel/activos");
  return { ok: "Enviado a revisión." };
}

export async function deleteAsset(id: string): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.from("assets").delete().eq("id", id);
  if (error) return { error: "Solo se pueden borrar activos en borrador." };
  revalidatePath("/panel/activos");
  return { ok: "Eliminado." };
}

export async function deleteAssetDocument(id: string, path: string): Promise<Res> {
  const sb = await createClient();
  const { error, count } = await sb.from("asset_documents").delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { error: "No se pudo quitar el documento." };
  await sb.storage.from("asset-documents").remove([path]);
  return { ok: "Quitado." };
}

// ── Administración ──
export async function reviewAsset(id: string, status: "approved" | "rejected", f: FormData): Promise<Res> {
  const sb = await createClient();
  const notes = String(f.get("notes") ?? "").trim() || null;
  const { error } = await sb.from("assets").update({ status, review_notes: notes }).eq("id", id);
  revalidatePath("/admin/activos");
  return error ? { error: dbError(error) } : { ok: "Listo." };
}
export async function setInspectionRequired(id: string, required: boolean) {
  const sb = await createClient();
  await sb.from("assets").update({ inspection_required: required }).eq("id", id);
  revalidatePath("/admin/activos");
}
export async function requestInspection(assetId: string) {
  const sb = await createClient();
  await sb.from("inspections").insert({ asset_id: assetId });
  revalidatePath("/admin/activos");
}
export async function assignInspector(f: FormData) {
  const sb = await createClient();
  const when = String(f.get("scheduled_at") ?? "");
  await sb.from("inspections").update({
    inspector_id: String(f.get("inspector_id")), scheduled_at: when ? new Date(when).toISOString() : null,
  }).eq("id", String(f.get("inspection_id")));
  revalidatePath("/admin/activos");
}
export async function cancelInspection(id: string) {
  const sb = await createClient();
  await sb.from("inspections").update({ status: "cancelled" }).eq("id", id);
  revalidatePath("/admin/activos");
}

// ── Inspector: cerrar la inspección generando el informe PDF y su hash SHA-256 ──
const clean = (s: string) => s.replace(/[^\x20-\xFF]/g, "?");

async function buildReport(d: {
  asset: Record<string, unknown>; inspector: string; result: string; observations: string; checklist: ChecklistItem[]; date: Date;
}) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]); let y = 800;
  const line = (t: string, o: { size?: number; b?: boolean; color?: [number, number, number]; x?: number } = {}) => {
    const size = o.size ?? 10, f = o.b ? bold : font, maxW = 595 - 50 - (o.x ?? 50);
    const words = clean(t).split(" "); let cur = "";
    const flush = () => {
      if (y < 60) { page = pdf.addPage([595, 842]); y = 800; }
      page.drawText(cur, { x: o.x ?? 50, y, size, font: f, color: rgb(...(o.color ?? [0.1, 0.1, 0.15])) });
      y -= size + 5; cur = "";
    };
    for (const w of words) {
      if (f.widthOfTextAtSize((cur + " " + w).trim(), size) > maxW && cur) flush();
      cur = (cur + " " + w).trim();
    }
    flush();
  };
  const a = d.asset as Record<string, string | number | null>;
  line("INGESERVE S.A.S.", { size: 11, b: true, color: [0.36, 0.24, 0.96] });
  line("Informe de inspección de activo", { size: 18, b: true }); y -= 6;
  line(`Activo: ${a.title}`, { b: true });
  line(`Marca / modelo: ${a.brand ?? "—"} ${a.model ?? ""} · Año: ${a.year ?? "—"}`);
  line(`Número de serie: ${a.serial_number ?? "no informado"} · Estado declarado: ${CONDITION_LABEL[String(a.condition)] ?? a.condition}`);
  line(`Ubicación: ${a.location_city}${a.location_detail ? ", " + a.location_detail : ""}`);
  line(`Inspector: ${d.inspector} · Fecha: ${d.date.toLocaleString("es-CO", { timeZone: "America/Bogota" })}`);
  y -= 6;
  line(`Resultado: ${INSPECTION_RESULT[d.result] ?? d.result}`, { size: 14, b: true }); y -= 4;
  line("Lista de verificación", { size: 12, b: true });
  const label = { ok: "OK", obs: "OBSERVACION", fail: "FALLA" };
  for (const c of d.checklist) {
    line(`[${label[c.status]}] ${c.item}${c.note ? " - " + c.note : ""}`, { x: 60, color: c.status === "fail" ? [0.8, 0.1, 0.1] : [0.1, 0.1, 0.15] });
  }
  y -= 6; line("Observaciones", { size: 12, b: true });
  line(d.observations || "Sin observaciones adicionales.");
  y -= 10;
  line("Este informe fue generado por la plataforma. Su huella SHA-256 queda registrada en la auditoría inmutable al cerrar la inspección.", { size: 8, color: [0.4, 0.4, 0.45] });
  return Buffer.from(await pdf.save());
}

export async function completeInspection(id: string, input: { result: string; observations: string; checklist: ChecklistItem[] }): Promise<Res> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Inicia sesión." };
  if (!INSPECTION_RESULT[input.result]) return { error: "Elige el resultado de la inspección." };
  const checklist = input.checklist.filter((c) => c.item.trim()).map((c) => ({
    item: c.item.trim().slice(0, 200), status: (["ok", "obs", "fail"].includes(c.status) ? c.status : "ok") as ChecklistItem["status"], note: c.note?.trim().slice(0, 300) || undefined,
  }));
  if (checklist.length === 0) return { error: "Completa la lista de verificación." };
  if (input.result === "apto" && checklist.some((c) => c.status === "fail")) return { error: "Hay puntos con falla: el resultado no puede ser \"Apto\"." };

  const { data: insp } = await sb.from("inspections").select("*").eq("id", id).maybeSingle();
  if (!insp || insp.inspector_id !== u.user.id || insp.status !== "assigned") return { error: "Esta inspección no está asignada a ti." };
  const [{ data: asset }, { data: me }] = await Promise.all([
    sb.from("assets").select("*").eq("id", insp.asset_id).single(),
    sb.from("profiles").select("full_name").eq("id", u.user.id).single(),
  ]);
  if (!asset) return { error: "No se pudo leer el activo." };

  const pdf = await buildReport({ asset, inspector: me?.full_name ?? "Inspector", result: input.result, observations: input.observations.trim(), checklist, date: new Date() });
  const sha = createHash("sha256").update(pdf).digest("hex");
  const path = `${insp.asset_id}/${id}.pdf`;
  const up = await sb.storage.from("inspection-reports").upload(path, pdf, { contentType: "application/pdf", upsert: false });
  if (up.error) return { error: "No se pudo guardar el informe PDF." };
  const { error } = await sb.from("inspections").update({
    status: "completed", result: input.result, observations: input.observations.trim() || null, checklist, report_path: path, report_sha256: sha,
  }).eq("id", id);
  if (error) { await sb.storage.from("inspection-reports").remove([path]); return { error: dbError(error) }; }
  revalidatePath("/inspector"); revalidatePath(`/inspector/${id}`);
  return { ok: "Inspección cerrada. El informe quedó registrado." };
}

/** El vendedor actualiza la ubicación de su activo (también aprobado). La función de base de datos valida dueño, país y privacidad y lo audita. */
export async function updateAssetLocation(id: string, input: { place_id: string; lat: string; lng: string; location_privacy: string; location_detail: string }): Promise<Res> {
  const sb = await createClient();
  const placeId = Number(input.place_id);
  if (!Number.isInteger(placeId) || placeId <= 0) return { error: "Elige el departamento y la ciudad." };
  const lat = input.lat.trim() ? Number(input.lat) : null, lng = input.lng.trim() ? Number(input.lng) : null;
  if ((lat !== null && !Number.isFinite(lat)) || (lng !== null && !Number.isFinite(lng))) return { error: "Coordenadas no válidas." };
  const { error } = await sb.rpc("set_asset_location", {
    p_asset: id, p_place_id: placeId, p_lat: lat, p_lng: lng, p_privacy: input.location_privacy, p_detail: input.location_detail.trim() || null,
  });
  if (error) return { error: dbError(error) };
  revalidatePath(`/panel/activos/${id}`); revalidatePath("/mapa");
  return { ok: "Ubicación actualizada." };
}

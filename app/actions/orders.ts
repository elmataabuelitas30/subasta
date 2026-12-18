"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { buildCommitmentPdf } from "@/lib/orderPdf";
import type { Snapshot } from "@/lib/orderDoc";

export type Res = { error?: string; ok?: string } | undefined;
const clean = (m: string) => m.replace(/^.*?: /, "");

/** Acepta el compromiso (comprador o vendedor): genera el PDF con los datos reales, calcula su SHA-256, lo guarda y registra la aceptación. */
export async function acceptCommitment(orderId: string, role: "buyer" | "seller", checked: boolean): Promise<Res> {
  if (!checked) return { error: "Debes marcar la casilla de aceptación." };
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Inicia sesión." };

  const { data: order } = await sb.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!order) return { error: "Operación no encontrada." };
  if ((role === "buyer" ? order.buyer_id : order.seller_id) !== u.user.id) return { error: "Solo la parte correspondiente puede aceptar." };
  if (order.status !== (role === "buyer" ? "pending_acceptance" : "pending_seller_acceptance")) return { error: "El compromiso no está pendiente de tu aceptación." };

  const { data: doc } = await sb.from("order_documents").select("*").eq("order_id", orderId).eq("version", order.current_version).single();
  if (!doc) return { error: "No se encontró el documento." };
  const [{ data: me }, { data: accs }] = await Promise.all([
    sb.from("profiles").select("full_name").eq("id", u.user.id).single(),
    sb.from("order_acceptances").select("*").eq("document_id", doc.id),
  ]);
  const prev = (accs ?? []).find((a) => a.role === "buyer");
  let buyerAcceptance = null;
  if (role === "seller" && prev) {
    const snap = doc.snapshot as Snapshot;
    buyerAcceptance = { role: "buyer" as const, userId: prev.user_id, at: new Date(prev.accepted_at), name: snap.buyer?.company?.legal_name ?? snap.buyer?.name ?? "Comprador" };
  }

  const at = new Date();
  const h = await headers();
  const acceptanceId = randomUUID();
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`).replace(/\/$/, "");
  const pdf = await buildCommitmentPdf({
    snapshot: doc.snapshot as Snapshot, orderId, version: doc.version, snapshotHash: doc.snapshot_hash, acceptanceId, verifyUrl: `${base}/verificar/${acceptanceId}`,
    accepting: { role, name: me?.full_name ?? "Usuario", userId: u.user.id, at }, buyerAcceptance,
  });
  const sha = createHash("sha256").update(pdf).digest("hex");
  const path = `${orderId}/v${doc.version}-${role}-${at.getTime()}.pdf`;
  const up = await sb.storage.from("order-documents").upload(path, pdf, { contentType: "application/pdf", upsert: false });
  if (up.error) return { error: "No se pudo guardar el PDF del compromiso. Inténtalo de nuevo." };

  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;
  const { error } = await sb.rpc("accept_commitment", {
    p_order: orderId, p_document: doc.id, p_role: role, p_checked: true, p_sha256: sha, p_path: path,
    p_ip: ip, p_ua: h.get("user-agent"), p_at: at.toISOString(), p_acceptance: acceptanceId,
  });
  if (error) return { error: clean(error.message) };
  revalidatePath(`/compromiso/${orderId}`); revalidatePath("/panel/operaciones");
  return { ok: "Aceptación registrada. Ya puedes descargar el PDF." };
}

export async function orderTransition(orderId: string, to: string, note: string): Promise<Res> {
  const sb = await createClient();
  const { error } = await sb.rpc("order_transition", { p_order: orderId, p_to: to, p_note: note.trim() || null });
  if (error) return { error: clean(error.message) };
  revalidatePath(`/compromiso/${orderId}`); revalidatePath("/panel/operaciones"); revalidatePath("/admin/operaciones");
  return { ok: "Estado actualizado." };
}

export async function refreshOrder(orderId: string): Promise<Res> {
  const sb = await createClient();
  const { data, error } = await sb.rpc("order_refresh", { p_order: orderId });
  if (error) return { error: clean(error.message) };
  revalidatePath(`/compromiso/${orderId}`);
  return { ok: `Se generó la versión ${data}. Las partes deberán aceptar de nuevo.` };
}

export async function ensureOrder(auctionId: string): Promise<{ id?: string; error?: string }> {
  const sb = await createClient();
  const { data, error } = await sb.rpc("ensure_order", { p_auction: auctionId });
  if (error) return { error: clean(error.message) };
  return { id: data as string };
}

const TEXT = ["tax_note", "payment_terms", "delivery_terms", "dispute_terms", "default_terms"] as const;
export async function saveTerms(input: Record<string, string>): Promise<Res> {
  const sb = await createClient();
  const pct = input.commission_percent?.trim();
  const n = pct ? Number(pct.replace(",", ".")) : null;
  if (n !== null && (!Number.isFinite(n) || n < 0 || n > 100)) return { error: "La comisión debe estar entre 0 y 100." };
  if (n !== null && !input.commission_payer) return { error: "Indica quién asume la comisión." };
  const patch: Record<string, string | number | null> = { commission_percent: n, commission_payer: n === null ? null : input.commission_payer };
  for (const k of TEXT) patch[k] = input[k]?.trim().slice(0, 4000) || null;
  const { error } = await sb.from("platform_settings").update(patch).eq("id", 1);
  if (error) return { error: error.message.includes("row-level") ? "Solo el administrador general puede cambiar estas condiciones." : "No se pudo guardar." };
  revalidatePath("/admin/condiciones");
  return { ok: "Condiciones guardadas. Se aplican a las operaciones nuevas; en las pendientes, genera una versión nueva." };
}

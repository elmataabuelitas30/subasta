"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type Res = { error?: string; ok?: string };
const clean = (m: string) => m.replace(/^.*?: /, "");
const UUID = /^[0-9a-f-]{36}$/i;

export async function requestVisit(auctionId: string, whenLocal: string, note: string): Promise<Res> {
  if (!UUID.test(auctionId)) return { error: "Subasta inválida." };
  const at = new Date(whenLocal);
  if (Number.isNaN(at.getTime())) return { error: "Elige una fecha y hora." };
  const sb = await createClient();
  const { error } = await sb.rpc("request_visit", { p_auction: auctionId, p_at: at.toISOString(), p_note: note });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/solicitudes");
  return { ok: "Solicitud enviada. El vendedor te responderá y recibirás una notificación." };
}

export async function askSeller(auctionId: string, message: string): Promise<Res> {
  if (!UUID.test(auctionId)) return { error: "Subasta inválida." };
  const sb = await createClient();
  const { error } = await sb.rpc("ask_seller", { p_auction: auctionId, p_message: message });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/solicitudes");
  return { ok: "Consulta enviada. Verás la respuesta en «Solicitudes» y te avisaremos." };
}

export async function respondVisit(id: string, status: "confirmed" | "declined", note: string): Promise<Res> {
  if (!UUID.test(id)) return { error: "Solicitud inválida." };
  const sb = await createClient();
  const { error } = await sb.rpc("respond_visit", { p_id: id, p_status: status, p_note: note });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/solicitudes");
  return { ok: status === "confirmed" ? "Visita confirmada." : "Visita rechazada." };
}

export async function cancelVisit(id: string): Promise<Res> {
  if (!UUID.test(id)) return { error: "Solicitud inválida." };
  const sb = await createClient();
  const { error } = await sb.rpc("cancel_visit", { p_id: id });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/solicitudes");
  return { ok: "Visita cancelada." };
}

export async function replyInquiry(id: string, reply: string): Promise<Res> {
  if (!UUID.test(id)) return { error: "Consulta inválida." };
  const sb = await createClient();
  const { error } = await sb.rpc("reply_inquiry", { p_id: id, p_reply: reply });
  if (error) return { error: clean(error.message) };
  revalidatePath("/panel/solicitudes");
  return { ok: "Respuesta enviada." };
}

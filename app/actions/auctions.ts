"use server";
import { recordAccess } from "@/lib/accessLog";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";

export type ActionResult = { error?: string; ok?: string };

export type NewAuction = {
  title: string; description: string; category: string; images: string[];
  start_price: number; reserve_price: number | null; min_increment: number;
  starts_at: string; ends_at: string; asset_id?: string | null;
  extension_seconds?: number; award_mode?: "automatic" | "conditional";
};

export async function createAuction(input: NewAuction): Promise<ActionResult> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Inicia sesión para publicar." };

  const title = input.title.trim(), description = input.description.trim();
  if (title.length < 4 || title.length > 120) return { error: "El título debe tener entre 4 y 120 caracteres." };
  if (description.length < 10) return { error: "Describe el producto con al menos 10 caracteres." };
  if (!input.category) return { error: "Elige una categoría." };
  if (!(input.start_price > 0)) return { error: "El precio inicial debe ser mayor a 0." };
  if (input.reserve_price != null && input.reserve_price < input.start_price) return { error: "El precio de reserva no puede ser menor al inicial." };
  if (!(input.min_increment > 0)) return { error: "El incremento mínimo debe ser mayor a 0." };
  const s = new Date(input.starts_at), e = new Date(input.ends_at);
  if (Number.isNaN(+s) || Number.isNaN(+e)) return { error: "Revisa las fechas." };
  if (e <= s) return { error: "La fecha de fin debe ser posterior al inicio." };
  const ext = input.extension_seconds ?? 120;
  if (!(ext >= 30 && ext <= 1800)) return { error: "La extensión debe estar entre 30 segundos y 30 minutos." };
  if (input.images.length === 0) return { error: "Sube al menos una fotografía." };
  // Solo aceptamos imágenes de nuestro propio bucket y de la carpeta del usuario.
  const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/auction-images/${u.user.id}/`;
  if (input.images.some((i) => !i.startsWith(prefix))) return { error: "Imagen no válida." };

  const { data, error } = await sb.from("auctions").insert({
    seller_id: u.user.id, title, description, category: input.category, images: input.images,
    start_price: input.start_price, reserve_price: input.reserve_price, min_increment: input.min_increment,
    starts_at: s.toISOString(), ends_at: e.toISOString(), current_price: input.start_price, asset_id: input.asset_id ?? null,
    extension_seconds: ext, award_mode: input.award_mode === "conditional" ? "conditional" : "automatic",
  }).select("id").single();
  if (error) return { error: error.message.includes("row-level security") ? "Tu cuenta no puede publicar (suspendida o sin sesión)." : error.message };
  await recordAccess("auction_create", data.id);
  revalidatePath("/");
  redirect(`/subasta/${data.id}`);
}

export async function toggleFollow(auctionId: string, follow: boolean): Promise<ActionResult> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Inicia sesión para seguir subastas." };
  const { error } = follow
    ? await sb.from("follows").upsert({ user_id: u.user.id, auction_id: auctionId })
    : await sb.from("follows").delete().eq("user_id", u.user.id).eq("auction_id", auctionId);
  return error ? { error: "No se pudo actualizar." } : {};
}

export async function reportAuction(auctionId: string, reason: string): Promise<ActionResult> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Inicia sesión para reportar." };
  if (reason.trim().length < 5) return { error: "Cuéntanos brevemente el motivo (mínimo 5 caracteres)." };
  const { error } = await sb.from("reports").insert({ auction_id: auctionId, reporter_id: u.user.id, reason: reason.trim().slice(0, 500) });
  if (error) return { error: error.code === "23505" ? "Ya reportaste esta publicación." : "No se pudo enviar el reporte." };
  return { ok: "Gracias. Un moderador revisará la publicación." };
}

/** Defensa en profundidad: la base de datos (RLS) ya impide estas acciones a quien no es administrador. */
async function requireAdmin() {
  const me = await getAccess();
  if (!me?.isAdmin) throw new Error("Sin permiso");
}

export async function cancelAuction(id: string) {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error("Inicia sesión");
  // Defensa adicional: solo el dueño (los administradores usan adminSetAuctionStatus). La base de datos también lo impide.
  await sb.from("auctions").update({ status: "cancelled" }).eq("id", id).eq("seller_id", u.user.id);
  revalidatePath("/panel/vendedor");
}

export async function markAllRead() {
  const sb = await createClient();
  await sb.from("notifications").update({ read: true }).eq("read", false);
  revalidatePath("/panel/notificaciones");
}

export async function updateProfile(_: unknown, f: FormData): Promise<ActionResult> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Inicia sesión." };
  const full_name = String(f.get("full_name") ?? "").trim();
  const phone = String(f.get("phone") ?? "").trim(), city = String(f.get("city") ?? "").trim();
  const avatar = String(f.get("avatar_url") ?? "").trim();
  if (full_name.length < 2) return { error: "Escribe tu nombre completo." };
  if (phone && !/^[0-9+\s()-]{7,20}$/.test(phone)) return { error: "El teléfono no es válido." };
  const patch: Record<string, unknown> = { full_name, phone: phone || null, city: city || null };
  if (avatar) {
    if (!avatar.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${u.user.id}/`)) return { error: "Imagen no válida." };
    patch.avatar_url = avatar;
  }
  const { error } = await sb.from("profiles").update(patch).eq("id", u.user.id);
  if (error) return { error: "No se pudo guardar el perfil." };
  revalidatePath("/panel/perfil");
  return { ok: "Perfil actualizado." };
}

export async function adminSetSuspended(userId: string, suspended: boolean) {
  await requireAdmin();
  const sb = await createClient();
  await sb.from("profiles").update({ suspended }).eq("id", userId);
  revalidatePath("/admin");
}
export async function adminSetAuctionStatus(id: string, status: "removed" | "active" | "cancelled") {
  await requireAdmin();
  const sb = await createClient();
  await sb.from("auctions").update({ status }).eq("id", id);
  revalidatePath("/admin");
}
export async function adminResolveReport(id: string, status: "dismissed" | "actioned", auctionId?: string) {
  await requireAdmin();
  const sb = await createClient();
  if (status === "actioned" && auctionId) await sb.from("auctions").update({ status: "removed" }).eq("id", auctionId);
  await sb.from("reports").update({ status }).eq("id", id);
  revalidatePath("/admin");
}

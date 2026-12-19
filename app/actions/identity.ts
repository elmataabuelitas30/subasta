"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type Result = { error?: string; ok?: string } | undefined;

// ── Usuario: enviar su verificación ──
export async function submitVerification(): Promise<Result> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Inicia sesión." };
  const { error } = await sb.from("profiles").update({ verification_status: "pending" }).eq("id", u.user.id);
  if (error) return { error: error.message.includes("Faltan documentos") ? "Faltan documentos obligatorios. Súbelos antes de enviar." : "No se pudo enviar la verificación." };
  revalidatePath("/panel/verificacion");
  return { ok: "Enviado. Un administrador revisará tus documentos." };
}

export async function deleteDocument(id: string, path: string) {
  const sb = await createClient();
  const { error } = await sb.from("user_documents").delete().eq("id", id);
  if (!error) await sb.storage.from("kyc-documents").remove([path]);
  revalidatePath("/panel/verificacion");
}

// ── Administración ──
export async function adminReviewDocument(id: string, status: "approved" | "rejected", notes: string) {
  const sb = await createClient();
  await sb.from("user_documents").update({ status, review_notes: notes.trim() || null }).eq("id", id);
  revalidatePath("/admin/verificaciones");
}

export async function adminSetVerification(userId: string, status: "approved" | "rejected", f: FormData) {
  const sb = await createClient();
  const notes = String(f.get("notes") ?? "").trim() || null;
  await sb.from("profiles").update({ verification_status: status, verification_notes: notes }).eq("id", userId);
  revalidatePath("/admin/verificaciones");
}

export async function adminGrantRole(f: FormData) {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  await sb.from("user_roles").insert({ user_id: String(f.get("user_id")), role: String(f.get("role")), granted_by: u.user?.id });
  revalidatePath("/admin/usuarios");
}
export async function adminRevokeRole(userId: string, role: string) {
  const sb = await createClient();
  await sb.from("user_roles").delete().eq("user_id", userId).eq("role", role);
  revalidatePath("/admin/usuarios");
}

export async function updateCompanySettings(_: unknown, f: FormData): Promise<Result> {
  const sb = await createClient();
  const keys = ["legal_name", "nit", "address", "city", "email", "phone", "legal_representative", "website", "data_email", "judicial_address",
    "bank_entity", "bank_account_type", "bank_account_number", "bank_holder", "bank_holder_nit"];
  const patch: Record<string, string | null> = {};
  for (const k of keys) patch[k] = String(f.get(k) ?? "").trim() || null;
  if (patch.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email)) return { error: "El correo corporativo no es válido." };
  if (patch.data_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.data_email)) return { error: "El correo para protección de datos no es válido." };
  if (patch.website && !/^https?:\/\/[^\s]+$/.test(patch.website)) return { error: "El sitio web debe empezar por https://" };
  const { data, error } = await sb.from("platform_settings").update(patch).eq("id", 1).select("id");
  if (error || !data?.length) return { error: "No tienes permiso para editar los datos de la empresa." };
  revalidatePath("/", "layout");
  return { ok: "Datos guardados." };
}

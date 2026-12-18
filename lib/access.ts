import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export type Access = {
  userId: string; email: string; profile: Profile; roles: string[];
  isAdmin: boolean; isSuper: boolean; isAuditor: boolean; canSell: boolean;
  /** Estado de la última solicitud de vendedor (null si nunca solicitó). */
  sellerStatus: string | null;
};

/** Perfil + roles del usuario actual (null si no hay sesión). Los permisos reales los aplica la base de datos (RLS). */
export async function getAccess(): Promise<Access | null> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const [{ data: profile }, { data: roles }, { data: apps }] = await Promise.all([
    sb.from("profiles").select("*").eq("id", u.user.id).single(),
    sb.from("user_roles").select("role").eq("user_id", u.user.id),
    sb.from("seller_applications").select("status").eq("user_id", u.user.id).order("created_at", { ascending: false }).limit(1),
  ]);
  if (!profile) return null;
  const r = (roles ?? []).map((x) => x.role as string);
  const isSuper = r.includes("admin_general") || profile.role === "admin";
  const isAdmin = isSuper || r.includes("admin_comercial");
  const sellerStatus = (apps?.[0]?.status as string | undefined) ?? null;
  return {
    userId: u.user.id, email: u.user.email ?? "", profile: profile as Profile, roles: r,
    isAdmin, isSuper, isAuditor: r.includes("auditor"), canSell: isAdmin || (r.includes("seller") && sellerStatus !== "suspended"), sellerStatus,
  };
}

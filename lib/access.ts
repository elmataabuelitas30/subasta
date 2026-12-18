import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export type Access = {
  userId: string; email: string; profile: Profile; roles: string[];
  isAdmin: boolean; isSuper: boolean; isAuditor: boolean; canSell: boolean;
};

/** Perfil + roles del usuario actual (null si no hay sesión). Los permisos reales los aplica la base de datos (RLS). */
export async function getAccess(): Promise<Access | null> {
  const sb = await createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const [{ data: profile }, { data: roles }] = await Promise.all([
    sb.from("profiles").select("*").eq("id", u.user.id).single(),
    sb.from("user_roles").select("role").eq("user_id", u.user.id),
  ]);
  if (!profile) return null;
  const r = (roles ?? []).map((x) => x.role as string);
  const isSuper = r.includes("admin_general") || profile.role === "admin";
  const isAdmin = isSuper || r.includes("admin_comercial");
  return {
    userId: u.user.id, email: u.user.email ?? "", profile: profile as Profile, roles: r,
    isAdmin, isSuper, isAuditor: r.includes("auditor"), canSell: r.includes("seller") || isAdmin,
  };
}

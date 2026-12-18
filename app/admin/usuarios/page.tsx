import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { adminGrantRole, adminRevokeRole } from "@/app/actions/identity";
import { ROLE_LABEL, VERIFICATION_LABEL } from "@/lib/legal";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Usuarios y roles" };

export default async function Page() {
  const me = await getAccess();
  if (!me?.isAdmin) notFound();
  const sb = await createClient();
  const [{ data: users }, { data: roles }] = await Promise.all([
    sb.from("profiles").select("*").order("created_at", { ascending: false }).limit(100),
    sb.from("user_roles").select("user_id, role"),
  ]);
  const byUser = new Map<string, string[]>();
  for (const r of roles ?? []) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r.role]);

  return (
    <div>
      <h1 className="text-2xl font-semibold">Usuarios y roles</h1>
      <p className="mb-6 mt-1 text-sm text-muted">{me.isSuper ? "Como administrador general puedes asignar y quitar roles." : "Solo el administrador general puede asignar roles."} Cada cambio queda en la auditoría.</p>
      <div className="card divide-y divide-line">
        {((users as Profile[]) ?? []).map((u) => {
          const rs = byUser.get(u.id) ?? [];
          return (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="min-w-0">
                <div className="font-semibold">{u.full_name} {u.suspended && <span className="text-xs font-bold text-hot">SUSPENDIDO</span>}</div>
                <div className="text-sm text-muted">{u.person_type === "juridica" ? "Empresa" : "Persona natural"} · {VERIFICATION_LABEL[u.verification_status]}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {rs.map((r) => (
                  <span key={r} className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                    {ROLE_LABEL[r]}
                    {me.isSuper && r !== "buyer" && <form action={adminRevokeRole.bind(null, u.id, r)}><button aria-label={`Quitar rol ${ROLE_LABEL[r]}`} className="font-bold hover:text-hot">✕</button></form>}
                  </span>
                ))}
                {me.isSuper && (
                  <form action={adminGrantRole} className="flex gap-1.5">
                    <input type="hidden" name="user_id" value={u.id} />
                    <label className="sr-only" htmlFor={`r-${u.id}`}>Rol a asignar</label>
                    <select id={`r-${u.id}`} name="role" className="field !min-h-9 !w-auto text-sm">
                      {Object.entries(ROLE_LABEL).filter(([k]) => !rs.includes(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                    <button className="btn-ghost !min-h-9">Asignar</button>
                  </form>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

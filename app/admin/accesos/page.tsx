import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { dateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Accesos e IP" };

const EVENT: Record<string, string> = { login: "Inicio de sesión", logout: "Cierre de sesión", bid: "Puja", auto_bid: "Puja automática", asset_submit: "Activo enviado a revisión", auction_create: "Subasta creada" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ip?: string }> }) {
  const me = await getAccess();
  if (!me || !(me.isSuper || me.isAuditor)) notFound();
  const { ip } = await searchParams;
  const sb = await createClient();
  let q = sb.from("access_log").select("*").order("id", { ascending: false }).limit(200);
  if (ip) q = q.eq("ip", ip);
  const { data: rows } = await q;
  const ids = [...new Set((rows ?? []).map((r) => r.user_id))];
  const { data: ps } = ids.length ? await sb.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = (id: string) => ps?.find((p) => p.id === id)?.full_name ?? id.slice(0, 8);
  // Direcciones IP compartidas por varias cuentas: útil para detectar cuentas duplicadas o fraude.
  const byIp = new Map<string, Set<string>>();
  for (const r of rows ?? []) if (r.ip) byIp.set(r.ip, (byIp.get(r.ip) ?? new Set()).add(r.user_id));
  const shared = [...byIp.entries()].filter(([, u]) => u.size > 1);
  return (
    <div>
      <h1 className="text-2xl font-semibold">Accesos e IP</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted">Cada inicio de sesión, puja y publicación guarda la dirección IP y el navegador. Este registro no se puede editar ni borrar. La IP es un dato personal: úsalo solo para seguridad y consérvalo el plazo que defina el abogado.</p>
      {ip && <p className="mt-3 text-sm">Filtrando por IP <strong>{ip}</strong> · <a className="text-brand underline" href="/admin/accesos">ver todo</a></p>}
      {shared.length > 0 && (
        <div role="status" className="my-5 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <strong>IP compartidas por varias cuentas:</strong>{" "}
          {shared.map(([i, u]) => <a key={i} className="mr-3 underline" href={`/admin/accesos?ip=${encodeURIComponent(i)}`}>{i} ({u.size} cuentas)</a>)}
        </div>
      )}
      <div className="card mt-5 overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-line text-muted"><tr><th className="p-3">Fecha</th><th className="p-3">Usuario</th><th className="p-3">Evento</th><th className="p-3">IP</th><th className="p-3">Navegador</th></tr></thead>
          <tbody className="divide-y divide-line">
            {(rows ?? []).map((r) => (
              <tr key={r.id}>
                <td className="p-3">{dateTime(r.created_at)}</td>
                <td className="p-3 font-medium">{name(r.user_id)}</td>
                <td className="p-3">{EVENT[r.event] ?? r.event}</td>
                <td className="p-3">{r.ip ? <a className="text-brand underline" href={`/admin/accesos?ip=${encodeURIComponent(r.ip)}`}>{r.ip}</a> : "—"}</td>
                <td className="max-w-xs truncate p-3 text-muted" title={r.user_agent ?? ""}>{r.user_agent ?? "—"}</td>
              </tr>
            ))}
            {(rows ?? []).length === 0 && <tr><td className="p-4 text-muted" colSpan={5}>Aún no hay accesos registrados.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

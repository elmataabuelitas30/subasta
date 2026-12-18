import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { dateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Auditoría" };

export default async function Page() {
  const me = await getAccess();
  if (!me || !(me.isSuper || me.isAuditor)) notFound();
  const sb = await createClient();
  const [{ data: logs }, { data: bad }] = await Promise.all([
    sb.from("audit_logs").select("*").order("id", { ascending: false }).limit(150),
    sb.rpc("verify_audit_chain"),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-semibold">Registro de auditoría</h1>
      <p role="status" className={`my-5 rounded-lg px-4 py-3 font-semibold ${bad == null ? "bg-green-50 text-ok" : "bg-red-50 text-hot"}`}>
        {bad == null ? "Cadena de hashes íntegra: ningún registro ha sido alterado." : `¡Alerta! Se detectó una alteración desde el registro #${bad}.`}
      </p>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line text-muted"><tr><th className="p-3">#</th><th className="p-3">Fecha</th><th className="p-3">Acción</th><th className="p-3">Entidad</th><th className="p-3">Detalle</th></tr></thead>
          <tbody className="divide-y divide-line">
            {(logs ?? []).map((l) => (
              <tr key={l.id}>
                <td className="p-3 text-muted">{l.id}</td><td className="p-3">{dateTime(l.created_at)}</td>
                <td className="p-3 font-semibold">{l.action}</td><td className="p-3">{l.entity} <span className="text-xs text-muted">{String(l.entity_id).slice(0, 8)}</span></td>
                <td className="max-w-xs truncate p-3 text-muted">{JSON.stringify(l.details)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

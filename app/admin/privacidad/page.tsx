import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { DATA_REQUEST_KIND, DATA_REQUEST_STATUS } from "@/lib/legal";
import { dateTime } from "@/lib/format";
import { ResolveForm } from "@/components/PrivacyPanel";

export const metadata: Metadata = { title: "Solicitudes de datos personales" };

export default async function Page() {
  const me = await getAccess();
  if (!me?.isAdmin) notFound();
  const sb = await createClient();
  const { data } = await sb.from("data_requests").select("*, user:profiles(full_name)").order("created_at", { ascending: false }).limit(100);
  const nm = (x: unknown) => (Array.isArray(x) ? x[0]?.full_name : (x as { full_name?: string } | null)?.full_name) ?? "(usuario)";
  return (
    <div>
      <h1 className="text-2xl font-semibold">Solicitudes de datos personales</h1>
      <p className="mb-6 mt-1 max-w-2xl text-sm text-muted">Consultas, actualizaciones, correcciones, supresiones y revocatorias de los titulares. Cada respuesta queda en la auditoría y se notifica al titular. La supresión solo procede donde la ley lo permita.</p>
      {!data?.length ? <p className="text-sm text-muted">No hay solicitudes.</p> : (
        <ul className="card divide-y divide-line">
          {data.map((r) => (
            <li key={r.id} className="grid gap-2 p-5 text-sm">
              <div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{nm(r.user)} · {DATA_REQUEST_KIND[r.kind]}</span><span className="text-muted">{DATA_REQUEST_STATUS[r.status]} · {dateTime(r.created_at)}</span></div>
              <p className="text-muted">{r.details}</p>
              {r.response ? <p className="rounded-lg bg-surface px-3 py-2">Respuesta: {r.response}</p> : null}
              {(r.status === "open" || r.status === "in_progress") && <ResolveForm id={r.id} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

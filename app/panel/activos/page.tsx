import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { ASSET_STATUS } from "@/lib/legal";
import type { Asset } from "@/lib/types";

export const metadata: Metadata = { title: "Mis activos" };

export default async function Page() {
  const me = await getAccess();
  if (!me) return null;
  const sb = await createClient();
  const { data } = await sb.from("assets").select("*").eq("owner_id", me.userId).order("created_at", { ascending: false });
  const list = (data as Asset[]) ?? [];
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-muted">Registra tus equipos con ficha técnica y documentos. Solo los activos aprobados pueden subastarse.</p>
        {me.canSell && <Link href="/panel/activos/nuevo" className="btn-primary">+ Registrar activo</Link>}
      </div>
      {!me.canSell && <p className="card p-5 text-muted">Registrar activos requiere una cuenta de vendedor autorizada. <Link href="/panel/solicitar-vendedor" className="font-semibold text-brand hover:underline">Solicitar cuenta de vendedor</Link></p>}
      {list.length === 0 && me.canSell && <p className="card p-8 text-center text-muted">Aún no has registrado activos.</p>}
      <ul className="grid gap-3">
        {list.map((a) => (
          <li key={a.id}>
            <Link href={`/panel/activos/${a.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 hover:border-brand">
              <span><strong>{a.title}</strong><span className="block text-sm text-muted">{[a.brand, a.model, a.year].filter(Boolean).join(" · ") || "Sin datos de marca"} · {a.location_city}</span></span>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${a.status === "approved" ? "bg-green-50 text-ok" : a.status === "rejected" ? "bg-red-50 text-hot" : "bg-brand-soft text-brand"}`}>{ASSET_STATUS[a.status]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

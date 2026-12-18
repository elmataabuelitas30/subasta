import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { INSPECTION_RESULT, INSPECTION_STATUS } from "@/lib/legal";
import { dateTime } from "@/lib/format";
import type { Inspection } from "@/lib/types";

export const metadata: Metadata = { title: "Mis inspecciones" };

export default async function Page() {
  const me = await getAccess();
  if (!me || !me.roles.includes("inspector")) notFound();
  const sb = await createClient();
  const { data } = await sb.from("inspections").select("*").eq("inspector_id", me.userId).order("created_at", { ascending: false });
  const list = (data as Inspection[]) ?? [];
  const { data: assets } = list.length ? await sb.from("assets").select("id,title,location_city").in("id", list.map((i) => i.asset_id)) : { data: [] };
  return (
    <div className="container-x max-w-3xl py-10">
      <h1 className="mb-6 text-3xl font-bold">Mis inspecciones</h1>
      {list.length === 0 && <p className="card p-8 text-center text-muted">No tienes inspecciones asignadas.</p>}
      <ul className="grid gap-3">
        {list.map((i) => {
          const a = assets?.find((x) => x.id === i.asset_id);
          return (
            <li key={i.id}><Link href={`/inspector/${i.id}`} className="card flex flex-wrap items-center justify-between gap-3 p-4 hover:border-brand">
              <span><strong>{a?.title ?? "Activo"}</strong><span className="block text-sm text-muted">{a?.location_city}{i.scheduled_at ? ` · ${dateTime(i.scheduled_at)}` : ""}</span></span>
              <span className="text-sm font-semibold">{INSPECTION_STATUS[i.status]}{i.result ? ` · ${INSPECTION_RESULT[i.result]}` : ""}</span>
            </Link></li>
          );
        })}
      </ul>
    </div>
  );
}

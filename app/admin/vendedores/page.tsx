import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { DOC_LABEL, SELLER_STATUS, VERIFICATION_LABEL } from "@/lib/legal";
import { dateTime } from "@/lib/format";
import { SignedLink } from "@/components/KycUploader";
import { ReviewSeller } from "@/components/SellerForms";

export const metadata: Metadata = { title: "Solicitudes de vendedor" };
const ORDER = ["pending", "needs_info", "approved", "suspended", "rejected", "revoked"];

export default async function Page({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const me = await getAccess();
  if (!me?.isAdmin) notFound();
  const { estado } = await searchParams;
  const sb = await createClient();
  const { data: apps } = await sb.from("seller_applications").select("*, profile:profiles!seller_applications_user_id_fkey(full_name, verification_status, city)").order("created_at", { ascending: false }).limit(100);
  const rows = (apps ?? []).filter((a) => !estado || a.status === estado).sort((x, y) => ORDER.indexOf(x.status) - ORDER.indexOf(y.status));
  const ids = rows.map((a) => a.user_id);
  const { data: docs } = ids.length ? await sb.from("user_documents").select("*").in("user_id", ids).order("created_at") : { data: [] };
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x);
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Solicitudes de vendedor</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">Nadie publica ni crea subastas hasta que apruebes su solicitud. Antes de aprobar, la verificación de identidad del usuario debe estar aprobada (<Link href="/admin/verificaciones" className="font-medium text-brand underline">Verificaciones</Link>). Cada decisión queda en la auditoría y se notifica.</p>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <Link href="/admin/vendedores" className={`rounded-full border px-3 py-1 ${!estado ? "border-ink bg-ink text-paper" : "border-line"}`}>Todas</Link>
          {ORDER.map((s) => <Link key={s} href={`/admin/vendedores?estado=${s}`} className={`rounded-full border px-3 py-1 ${estado === s ? "border-ink bg-ink text-paper" : "border-line"}`}>{SELLER_STATUS[s]}</Link>)}
        </div>
      </div>
      {!rows.length && <p className="text-sm text-muted">No hay solicitudes en este estado.</p>}
      {rows.map((a) => {
        const prof = one(a.profile) as { full_name: string; verification_status: string; city: string | null } | null;
        const mine = (docs ?? []).filter((d) => d.user_id === a.user_id);
        return (
          <article key={a.id} className="card grid gap-3 p-5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-base font-semibold">{a.legal_name}</h2><p className="text-muted">{a.doc_type} {a.doc_number} · {a.contact_phone} · {a.contact_email} · {prof?.city ?? "—"}</p></div>
              <div className="text-right"><span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">{SELLER_STATUS[a.status]}</span><p className="mt-1 text-xs text-muted">{dateTime(a.created_at)}</p></div>
            </div>
            <p><span className="text-muted">Verificación de identidad:</span> <strong>{VERIFICATION_LABEL[prof?.verification_status ?? "unverified"]}</strong></p>
            {a.company_info && <p><span className="text-muted">Empresa:</span> {a.company_info}</p>}
            <p><span className="text-muted">Activos a comercializar:</span> {a.assets_info}</p>
            {a.message && <p><span className="text-muted">Mensaje:</span> {a.message}</p>}
            {a.admin_note && <p className="rounded-lg bg-surface px-3 py-2"><span className="text-muted">Última nota:</span> {a.admin_note}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1">{mine.length ? mine.map((d) => <span key={d.id}>{DOC_LABEL[d.kind] ?? d.kind}: <SignedLink path={d.storage_path} label="ver" /></span>) : <span className="text-muted">Sin documentos cargados.</span>}</div>
            <ReviewSeller id={a.id} status={a.status} />
          </article>
        );
      })}
    </div>
  );
}

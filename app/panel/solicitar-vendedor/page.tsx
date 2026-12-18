import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { DOC_LABEL, SELLER_STATUS, VERIFICATION_LABEL } from "@/lib/legal";
import { dateTime } from "@/lib/format";
import { SellerRequestForm } from "@/components/SellerForms";

export const metadata: Metadata = { title: "Cuenta de vendedor" };

export default async function Page() {
  const me = (await getAccess())!;
  const sb = await createClient();
  const [{ data: apps }, { data: docs }, { data: company }] = await Promise.all([
    sb.from("seller_applications").select("*").eq("user_id", me.userId).order("created_at", { ascending: false }),
    sb.from("user_documents").select("id, kind, status").eq("user_id", me.userId),
    sb.from("companies").select("legal_name, nit").eq("owner_id", me.userId).maybeSingle(),
  ]);
  const cur = apps?.[0];
  const p = me.profile;
  const open = cur && ["pending", "needs_info", "approved", "suspended"].includes(cur.status);
  const verified = ["pending", "approved"].includes(p.verification_status);
  return (
    <div className="grid max-w-3xl gap-8">
      <div>
        <h1 className="text-2xl font-semibold">Cuenta de vendedor</h1>
        <p className="mt-1 text-sm text-muted">Todas las cuentas empiezan como comprador. Publicar maquinaria y crear subastas requiere que INGESERVE S.A.S. apruebe expresamente tu solicitud.</p>
      </div>

      {cur && (
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Estado de tu solicitud</h2><span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">{SELLER_STATUS[cur.status]}</span></div>
          <p className="mt-2 text-sm text-muted">Enviada el {dateTime(cur.created_at)}{cur.reviewed_at ? ` · última decisión ${dateTime(cur.reviewed_at)}` : ""}</p>
          {cur.admin_note && cur.status !== "approved" && <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-sm">Mensaje de INGESERVE: {cur.admin_note}</p>}
          {cur.status === "approved" && <p className="mt-3 text-sm">Ya puedes <Link href="/panel/activos/nuevo" className="font-medium text-brand underline">registrar activos</Link> y <Link href="/vender" className="font-medium text-brand underline">crear subastas</Link>.</p>}
          {cur.status === "suspended" && <p className="mt-3 text-sm text-hot">Tus permisos de publicación están suspendidos. No puedes crear ni editar publicaciones hasta que se reactiven.</p>}
        </section>
      )}

      {cur?.status === "needs_info" && (
        <section className="card p-5"><h2 className="mb-3 font-semibold">Información adicional</h2>
          <SellerRequestForm edit init={{ id: cur.id, legal_name: cur.legal_name, doc_type: cur.doc_type, doc_number: cur.doc_number, phone: cur.contact_phone, email: cur.contact_email, company: cur.company_info ?? "", assets: cur.assets_info, message: cur.message ?? "" }} />
        </section>
      )}

      {!open && (
        <section className="card p-5">
          <h2 className="mb-1 font-semibold">Solicitar cuenta de vendedor</h2>
          <div className="mb-5 rounded-lg bg-surface p-3.5 text-sm">
            <p className="font-medium">Documentos de verificación</p>
            <p className="mt-1 text-muted">Estado de tu verificación: <strong className="text-ink">{VERIFICATION_LABEL[p.verification_status]}</strong>. {docs?.length ? `Documentos cargados: ${docs.map((d) => DOC_LABEL[d.kind] ?? d.kind).join(", ")}.` : "Aún no has cargado documentos."}</p>
            {!verified && <p className="mt-2"><Link href="/panel/verificacion" className="font-medium text-brand underline">Carga y envía tus documentos</Link> antes de solicitar la cuenta de vendedor.</p>}
          </div>
          {verified ? (
            <SellerRequestForm init={{ legal_name: company?.legal_name ?? p.full_name, doc_type: p.document_type ?? "CC", doc_number: p.document_number ?? "", phone: p.phone ?? "", email: me.email, company: company ? `Empresa: ${company.legal_name} · NIT ${company.nit}` : "" }} />
          ) : <p className="text-sm text-muted">El formulario se habilita cuando envíes tu verificación.</p>}
        </section>
      )}

      {!!apps?.length && apps.length > 1 && (
        <section><h2 className="mb-2 font-semibold">Historial</h2>
          <ul className="card divide-y divide-line text-sm">{apps.map((a) => <li key={a.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5"><span>{SELLER_STATUS[a.status]}</span><span className="text-muted">{dateTime(a.created_at)}</span></li>)}</ul>
        </section>
      )}
    </div>
  );
}

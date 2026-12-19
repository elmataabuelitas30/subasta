import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AcceptForm } from "@/components/LegalCenterForms";
import { DraftNotice } from "@/components/LegalDraft";
import { shortHash, STATUS_LABEL, type LegalDocRow, type LegalVersionRow } from "@/lib/legalCenter";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const sb = await createClient();
  const { data } = await sb.from("legal_documents").select("title").eq("slug", (await params).slug).maybeSingle();
  return { title: data?.title ?? "Documento legal" };
}

export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params;
  const { v } = await searchParams;
  const sb = await createClient();
  const { data: doc } = await sb.from("legal_documents").select("*").eq("slug", slug).maybeSingle();
  if (!doc) notFound();
  const d = doc as LegalDocRow;
  const { data: versions } = await sb.from("legal_document_versions").select("*").eq("document_id", d.id).in("status", ["published", "retired"]).order("version", { ascending: false });
  const list = (versions as LegalVersionRow[] | null) ?? [];
  const ver = (v ? list.find((x) => x.version === Number(v)) : list.find((x) => x.id === d.current_version_id)) ?? null;
  if (!ver) notFound();
  const { data: u } = await sb.auth.getUser();
  const { data: mine } = u.user ? await sb.from("legal_acceptances").select("accepted_at").eq("user_id", u.user.id).eq("version_id", ver.id).is("related_entity", null).maybeSingle() : { data: null };
  const { data: intact } = await sb.rpc("legal_verify_version", { p_version: ver.id });
  const current = ver.id === d.current_version_id;
  return (
    <article className="container-x max-w-3xl py-12 leading-relaxed [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">
      <Link href="/legal" className="text-sm text-muted hover:text-ink">← Centro documental</Link>
      <h1 className="mt-2 text-3xl font-semibold">{ver.title}</h1>
      <p className="mb-4 mt-1 text-sm text-muted">Versión {ver.version} ({ver.label}) · {STATUS_LABEL[ver.status]}{ver.published_at ? ` · publicada el ${new Date(ver.published_at).toLocaleDateString("es-CO", { timeZone: "America/Bogota", dateStyle: "long" })}` : ""}</p>
      {!ver.reviewed_by && <DraftNotice />}
      {!current && <p role="note" className="mb-6 rounded-lg border border-line bg-surface px-4 py-3 text-sm">Esta es una versión anterior. <Link href={`/legal/d/${d.slug}`} className="font-semibold text-brand underline">Ver la versión vigente</Link>.</p>}
      <div className="mb-6 flex flex-wrap gap-3">
        <Link href={`/documento/legal/${d.slug}?v=${ver.version}`} className="btn-ghost">Ver y descargar en PDF</Link>
      </div>
      <dl className="mb-8 grid gap-1 rounded-lg bg-surface p-4 text-xs text-muted">
        <div>Identificador: <span className="font-mono">legal-{d.slug}-v{ver.version}</span></div>
        <div>Huella SHA-256: <span className="font-mono" title={ver.body_sha256 ?? ""}>{shortHash(ver.body_sha256)}</span> · integridad {intact ? "verificada" : "NO verificada"}</div>
        <div>Revisión jurídica: {ver.reviewed_by ? `declarada por ${ver.reviewed_by}${ver.reviewed_on ? ` (${ver.reviewed_on})` : ""}` : "sin revisión jurídica registrada"}</div>
      </dl>
      {ver.body.map((b, i) => b.t === "heading" ? <h2 key={i}>{b.text}</h2> : b.t === "bullets" ? <ul key={i} className="my-2">{b.items.map((it, j) => <li key={j}>{it}</li>)}</ul> : <p key={i} className="my-2">{b.text}</p>)}
      {d.requires_acceptance && current && (
        <section className="mt-10" aria-labelledby="acepta">
          <h2 id="acepta">Aceptación</h2>
          {!u.user ? <p className="text-sm text-muted"><Link href={`/login?next=/legal/d/${d.slug}`} className="font-semibold text-brand underline">Inicia sesión</Link> para aceptar este documento.</p>
            : mine ? <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm font-medium text-ok">Aceptaste esta versión el {new Date(mine.accepted_at).toLocaleString("es-CO", { timeZone: "America/Bogota" })}.</p>
            : <AcceptForm versionId={ver.id} slug={d.slug} />}
        </section>
      )}
      <section className="mt-12" aria-labelledby="hist">
        <h2 id="hist">Historial de versiones</h2>
        <ul className="!mt-2 text-sm">
          {list.map((x) => <li key={x.id} className="!ml-0 list-none py-1"><Link href={`/legal/d/${d.slug}?v=${x.version}`} className="text-brand hover:underline">Versión {x.version} ({x.label})</Link> — {STATUS_LABEL[x.status]}{x.published_at ? `, publicada ${new Date(x.published_at).toLocaleDateString("es-CO")}` : ""}</li>)}
        </ul>
      </section>
    </article>
  );
}

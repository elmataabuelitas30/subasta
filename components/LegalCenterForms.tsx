"use client";
import { useActionState } from "react";
import { acceptLegalVersion, createLegalDocument, discardLegalDraft, publishLegalVersion, saveLegalDraft, type LcResult } from "@/app/actions/legalCenter";
import { AUDIENCE_LABEL, KIND_LABEL } from "@/lib/legalCenter";

const Msg = ({ r }: { r: LcResult }) => r?.error ? <p role="alert" className="text-sm font-medium text-hot">{r.error}</p> : r?.ok ? <p role="status" className="text-sm font-medium text-ok">{r.ok}</p> : null;

export function CreateDocForm() {
  const [r, action, pending] = useActionState(createLegalDocument, undefined);
  return (
    <form action={action} className="card grid max-w-2xl gap-4 p-6 sm:grid-cols-2">
      <h2 className="text-lg font-bold sm:col-span-2">Nuevo documento</h2>
      <div><label className="label" htmlFor="title">Título</label><input id="title" name="title" required className="field" /></div>
      <div><label className="label" htmlFor="slug">Identificador (en la dirección)</label><input id="slug" name="slug" required placeholder="reglamento-subastas" className="field" /></div>
      <div><label className="label" htmlFor="kind">Tipo</label><select id="kind" name="kind" className="field" defaultValue="otro">{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div><label className="label" htmlFor="audience">Dirigido a</label><select id="audience" name="audience" className="field" defaultValue="all">{Object.entries(AUDIENCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <label className="flex items-start gap-2.5 text-sm sm:col-span-2"><input type="checkbox" name="requires" defaultChecked={false} className="mt-1 size-4 accent-brand-btn" /><span>Los usuarios deben aceptarlo (se les pedirá aceptación expresa).</span></label>
      <div className="sm:col-span-2"><Msg r={r} /></div>
      <button className="btn-primary justify-self-start" disabled={pending}>{pending ? "Creando…" : "Crear documento"}</button>
    </form>
  );
}

const FORMAT = "# Título de sección\n\nPárrafo de texto. Separa los párrafos con una línea en blanco.\n\n- Elemento de una lista\n- Otro elemento";

export function DraftEditor({ docId, init }: { docId: string; init: { title: string; label: string; body: string; reviewed_by: string; reviewed_on: string } }) {
  const [r, action, pending] = useActionState(saveLegalDraft.bind(null, docId), undefined);
  return (
    <form action={action} className="card grid gap-4 p-6">
      <h2 className="text-lg font-bold">Editar borrador</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="t">Título</label><input id="t" name="title" required defaultValue={init.title} className="field" /></div>
        <div><label className="label" htmlFor="l">Etiqueta de la versión</label><input id="l" name="label" defaultValue={init.label} placeholder="borrador-2" className="field" /></div>
      </div>
      <div>
        <label className="label" htmlFor="b">Contenido</label>
        <textarea id="b" name="body" required rows={18} defaultValue={init.body} placeholder={FORMAT} className="field font-mono text-sm" />
        <p className="mt-1 text-xs text-muted">Formato: <code># Título</code> para encabezados, <code>- ítem</code> para listas y una línea en blanco entre párrafos. Escribe «[Pendiente: …]» donde falte un dato; no lo inventes.</p>
      </div>
      <fieldset className="grid gap-4 rounded-lg border border-line p-4 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold">Revisión jurídica (opcional)</legend>
        <div><label className="label" htmlFor="rb">Revisado por (nombre del abogado)</label><input id="rb" name="reviewed_by" defaultValue={init.reviewed_by} className="field" /></div>
        <div><label className="label" htmlFor="ro">Fecha de revisión</label><input id="ro" name="reviewed_on" type="date" defaultValue={init.reviewed_on} className="field" /></div>
        <p className="text-xs text-muted sm:col-span-2">Es una declaración de quien administra: el sistema no la verifica. Si se deja vacía, el documento se muestra públicamente como BORRADOR sin revisión jurídica.</p>
      </fieldset>
      <Msg r={r} />
      <button className="btn-primary justify-self-start" disabled={pending}>{pending ? "Guardando…" : "Guardar borrador"}</button>
    </form>
  );
}

export function PublishBar({ docId, versionId }: { docId: string; versionId: string }) {
  const [r, pub, p1] = useActionState(publishLegalVersion.bind(null, docId, versionId), undefined);
  const [d, disc, p2] = useActionState(discardLegalDraft.bind(null, docId, versionId), undefined);
  return (
    <div className="card grid gap-3 border-amber-300 p-5">
      <p className="text-sm"><strong>Publicar es definitivo para esta versión.</strong> Se calcula su huella SHA-256, se retira la versión vigente y ya no podrá modificarse; los usuarios que acepten quedarán vinculados a este texto exacto.</p>
      <div className="flex flex-wrap gap-3">
        <form action={pub}><button className="btn-primary" disabled={p1}>{p1 ? "Publicando…" : "Publicar esta versión"}</button></form>
        <form action={disc}><button className="btn-ghost" disabled={p2}>Descartar borrador</button></form>
      </div>
      <Msg r={r} /><Msg r={d} />
    </div>
  );
}

export function AcceptForm({ versionId, slug }: { versionId: string; slug: string }) {
  const [r, action, pending] = useActionState(acceptLegalVersion.bind(null, versionId, slug), undefined);
  if (r?.ok) return <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm font-medium text-ok">{r.ok}</p>;
  return (
    <form action={action} className="grid gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
      <label className="flex items-start gap-2.5"><input type="checkbox" name="accept" required defaultChecked={false} className="mt-1 size-4 accent-brand-btn" /><span>He leído este documento y lo acepto. Entiendo que esta aceptación se registra con fecha, versión, IP y navegador; es una aceptación por clic, no una firma digital certificada.</span></label>
      <Msg r={r} />
      <button className="btn-primary justify-self-start" disabled={pending}>{pending ? "Registrando…" : "Aceptar documento"}</button>
    </form>
  );
}

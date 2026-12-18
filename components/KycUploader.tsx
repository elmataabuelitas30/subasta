"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { deleteDocument, submitVerification } from "@/app/actions/identity";
import { DOC_LABEL } from "@/lib/legal";

type Doc = { id: string; kind: string; file_name: string; storage_path: string; status: string; review_notes: string | null };
const STATUS: Record<string, string> = { pending: "En revisión", approved: "Aprobado", rejected: "Rechazado" };

export function SignedLink({ path, label = "Ver", bucket = "kyc-documents" }: { path: string; label?: string; bucket?: string }) {
  const [err, setErr] = useState("");
  return (
    <>
      <button type="button" className="text-sm font-semibold text-brand hover:underline" onClick={async () => {
        const { data, error } = await createClient().storage.from(bucket).createSignedUrl(path, 120);
        if (error || !data) setErr("No se pudo abrir"); else window.open(data.signedUrl, "_blank", "noopener");
      }}>{label}</button>
      {err && <span className="text-xs text-hot"> {err}</span>}
    </>
  );
}

export function KycUploader({ userId, docs, kinds, canEdit, canSubmit, status }: {
  userId: string; docs: Doc[]; kinds: { kind: string; label: string }[]; canEdit: boolean; canSubmit: boolean; status: string;
}) {
  const router = useRouter();
  const [kind, setKind] = useState(kinds[0].kind);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [pending, start] = useTransition();

  async function upload(file: File | undefined) {
    if (!file) return;
    setMsg({});
    if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type)) return setMsg({ e: "Sube un PDF o una imagen (JPG, PNG, WebP)." });
    if (file.size > 10 * 1024 * 1024) return setMsg({ e: "El archivo debe pesar menos de 10 MB." });
    setBusy(true);
    const sb = createClient();
    const safe = file.name.replace(/[^\w.-]+/g, "_").slice(-80);
    const path = `${userId}/${crypto.randomUUID()}-${safe}`;
    const up = await sb.storage.from("kyc-documents").upload(path, file, { contentType: file.type });
    if (up.error) { setBusy(false); return setMsg({ e: "No se pudo subir el archivo." }); }
    const ins = await sb.from("user_documents").insert({ user_id: userId, kind, storage_path: path, file_name: file.name.slice(0, 120) });
    setBusy(false);
    if (ins.error) { await sb.storage.from("kyc-documents").remove([path]); return setMsg({ e: "No se pudo registrar el documento." }); }
    router.refresh();
  }

  return (
    <div className="grid gap-5">
      {canEdit && (
        <div className="card grid gap-3 p-5 sm:grid-cols-[1fr_auto]">
          <div>
            <label className="label" htmlFor="kind">Tipo de documento</label>
            <select id="kind" className="field" value={kind} onChange={(e) => setKind(e.target.value)}>
              {kinds.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
              <option value="otro">Otro documento</option>
            </select>
          </div>
          <div className="self-end">
            <label className="btn-primary cursor-pointer">
              {busy ? "Subiendo…" : "Subir archivo"}
              <input type="file" className="sr-only" accept="application/pdf,image/*" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </div>
        </div>
      )}
      {msg.e && <p role="alert" className="text-sm font-medium text-hot">{msg.e}</p>}

      {docs.length > 0 && (
        <ul className="card divide-y divide-line">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
              <span><strong>{DOC_LABEL[d.kind] ?? d.kind}</strong> · <span className="text-muted">{d.file_name}</span>
                {d.review_notes && <span className="block text-hot">Observación: {d.review_notes}</span>}</span>
              <span className="flex items-center gap-4">
                <span className={`font-semibold ${d.status === "approved" ? "text-ok" : d.status === "rejected" ? "text-hot" : "text-muted"}`}>{STATUS[d.status]}</span>
                <SignedLink path={d.storage_path} />
                {canEdit && d.status === "pending" && <button className="text-hot hover:underline" onClick={() => start(() => deleteDocument(d.id, d.storage_path))}>Quitar</button>}
              </span>
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <div>
          <button className="btn-primary" disabled={!canSubmit || pending} onClick={() => start(async () => {
            const r = await submitVerification();
            setMsg({ e: r?.error, ok: r?.ok });
          })}>{status === "rejected" ? "Volver a enviar a verificación" : "Enviar a verificación"}</button>
          {!canSubmit && <p className="mt-2 text-sm text-muted">Sube todos los documentos obligatorios para poder enviar.</p>}
          {msg.ok && <p role="status" className="mt-2 text-sm font-medium text-ok">{msg.ok}</p>}
        </div>
      )}
    </div>
  );
}

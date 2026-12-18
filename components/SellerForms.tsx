"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { requestSeller, reviewSeller, updateSellerRequest, type Res } from "@/app/actions/sellers";
import { DOC_TYPES } from "@/lib/legal";

const Msg = ({ r }: { r: Res }) => r?.error ? <p role="alert" className="text-sm font-medium text-hot">{r.error}</p> : r?.ok ? <p role="status" className="text-sm font-medium text-ok">{r.ok}</p> : null;

export function SellerRequestForm({ init, edit }: { init: { legal_name: string; doc_type: string; doc_number: string; phone: string; email: string; company: string; assets?: string; message?: string; id?: string }; edit?: boolean }) {
  const [r, act, pending] = useActionState(edit ? updateSellerRequest : requestSeller, undefined as Res);
  return (
    <form action={act} className="grid gap-4">
      {edit && <input type="hidden" name="id" value={init.id} />}
      {!edit && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="sr-name">Nombre o razón social</label><input id="sr-name" name="legal_name" className="field" defaultValue={init.legal_name} required minLength={2} /></div>
            <div className="grid grid-cols-[8rem_1fr] gap-3">
              <div><label className="label" htmlFor="sr-dt">Tipo</label><select id="sr-dt" name="doc_type" className="field" defaultValue={init.doc_type}>{Object.keys(DOC_TYPES).map((k) => <option key={k} value={k}>{k}</option>)}</select></div>
              <div><label className="label" htmlFor="sr-dn">Número de identificación</label><input id="sr-dn" name="doc_number" className="field" defaultValue={init.doc_number} required /></div>
            </div>
            <div><label className="label" htmlFor="sr-ph">Teléfono de contacto</label><input id="sr-ph" name="phone" type="tel" className="field" defaultValue={init.phone} required /></div>
            <div><label className="label" htmlFor="sr-em">Correo de contacto</label><input id="sr-em" name="email" type="email" className="field" defaultValue={init.email} required /></div>
          </div>
        </>
      )}
      <div><label className="label" htmlFor="sr-co">Información empresarial (si corresponde)</label><textarea id="sr-co" name="company_info" className="field min-h-20 py-2" defaultValue={init.company} maxLength={2000} placeholder="Actividad, años de operación, sedes…" /></div>
      <div><label className="label" htmlFor="sr-as">Activos que deseas comercializar</label><textarea id="sr-as" name="assets_info" className="field min-h-28 py-2" defaultValue={init.assets} required minLength={10} maxLength={3000} placeholder="Tipo de maquinaria, marcas, cantidades aproximadas, ubicación…" /></div>
      <div><label className="label" htmlFor="sr-ms">Mensaje para el equipo (opcional)</label><textarea id="sr-ms" name="message" className="field min-h-16 py-2" defaultValue={init.message} maxLength={2000} /></div>
      {!edit && <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" name="confirm" className="mt-1 size-4 accent-[#2447d6]" required defaultChecked={false} /><span>Declaro que la información es verídica y autorizo su revisión por INGESERVE S.A.S.</span></label>}
      <div className="flex flex-wrap items-center gap-3"><button className="btn-primary" disabled={pending}>{pending ? "Enviando…" : edit ? "Enviar información adicional" : "Enviar solicitud"}</button><Msg r={r} /></div>
    </form>
  );
}

const ACTIONS: Record<string, { d: string; label: string; cls: string; note: boolean }[]> = {
  pending: [{ d: "approve", label: "Aprobar", cls: "btn-primary", note: false }, { d: "needs_info", label: "Pedir información", cls: "btn-ghost", note: true }, { d: "reject", label: "Rechazar", cls: "btn-danger", note: true }],
  needs_info: [{ d: "approve", label: "Aprobar", cls: "btn-primary", note: false }, { d: "reject", label: "Rechazar", cls: "btn-danger", note: true }],
  approved: [{ d: "suspend", label: "Suspender publicación", cls: "btn-ghost", note: true }, { d: "revoke", label: "Revocar rol", cls: "btn-danger", note: true }],
  suspended: [{ d: "reactivate", label: "Reactivar", cls: "btn-primary", note: false }, { d: "revoke", label: "Revocar rol", cls: "btn-danger", note: true }],
};

export function ReviewSeller({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [r, setR] = useState<Res>();
  const list = ACTIONS[status] ?? [];
  if (!list.length) return null;
  return (
    <div className="grid gap-2">
      <textarea aria-label="Motivo o nota para el usuario" className="field min-h-16 py-2" placeholder="Motivo o nota (obligatorio al rechazar, pedir información, suspender o revocar)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
      <div className="flex flex-wrap items-center gap-2">
        {list.map((a) => (
          <button key={a.d} type="button" className={`${a.cls} !min-h-9`} disabled={pending}
            onClick={() => { if (["revoke", "reject"].includes(a.d) && !confirm(`¿Confirmas: ${a.label}?`)) return; start(async () => { const x = await reviewSeller(id, a.d, note); setR(x); if (x?.ok) { setNote(""); router.refresh(); } }); }}>{a.label}</button>
        ))}
        <Msg r={r} />
      </div>
    </div>
  );
}

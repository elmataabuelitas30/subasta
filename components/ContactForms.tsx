"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { askSeller, cancelVisit, replyInquiry, requestVisit, respondVisit } from "@/app/actions/contact";

type R = { error?: string; ok?: string } | undefined;
const Msg = ({ r }: { r: R }) => r?.error ? <p role="alert" className="text-sm font-medium text-hot">{r.error}</p> : r?.ok ? <p role="status" className="text-sm font-medium text-ok">{r.ok}</p> : null;
const minLocal = () => { const d = new Date(Date.now() + 24 * 3600e3); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export function VisitForm({ auctionId }: { auctionId: string }) {
  const [when, setWhen] = useState(""); const [note, setNote] = useState(""); const [r, setR] = useState<R>(); const [p, start] = useTransition();
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const x = await requestVisit(auctionId, when, note); setR(x); if (x.ok) { setWhen(""); setNote(""); } }); }}>
      <div><label className="label" htmlFor="v-when">Fecha y hora propuestas</label><input id="v-when" type="datetime-local" required min={minLocal()} className="field" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
      <div><label className="label" htmlFor="v-note">Mensaje (opcional)</label><textarea id="v-note" rows={2} maxLength={500} className="field !py-2" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div className="flex items-center gap-3"><button className="btn-primary" disabled={p}>Solicitar visita</button><Msg r={r} /></div>
    </form>
  );
}

export function InquiryForm({ auctionId }: { auctionId: string }) {
  const [m, setM] = useState(""); const [r, setR] = useState<R>(); const [p, start] = useTransition();
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const x = await askSeller(auctionId, m); setR(x); if (x.ok) setM(""); }); }}>
      <div><label className="label" htmlFor="q-m">Tu pregunta al vendedor</label><textarea id="q-m" rows={3} required minLength={5} maxLength={1000} className="field !py-2" value={m} onChange={(e) => setM(e.target.value)} placeholder="Ej.: ¿Tiene mantenimiento al día? ¿Incluye transporte?" /></div>
      <p className="text-xs text-muted">La conversación pasa por INGESERVE: no compartas teléfonos, correos ni cuentas bancarias.</p>
      <div className="flex items-center gap-3"><button className="btn-primary" disabled={p}>Enviar consulta</button><Msg r={r} /></div>
    </form>
  );
}

export function ReplyForm({ id }: { id: string }) {
  const router = useRouter(); const [t, setT] = useState(""); const [r, setR] = useState<R>(); const [p, start] = useTransition();
  return (
    <form className="mt-2 flex flex-wrap items-start gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const x = await replyInquiry(id, t); setR(x); if (x.ok) router.refresh(); }); }}>
      <label className="sr-only" htmlFor={`r-${id}`}>Respuesta</label>
      <textarea id={`r-${id}`} rows={2} required className="field !py-2 flex-1" value={t} onChange={(e) => setT(e.target.value)} placeholder="Escribe tu respuesta" />
      <button className="btn-primary !min-h-9" disabled={p}>Responder</button><Msg r={r} />
    </form>
  );
}

export function VisitActions({ id, mode }: { id: string; mode: "seller" | "buyer" }) {
  const router = useRouter(); const [note, setNote] = useState(""); const [r, setR] = useState<R>(); const [p, start] = useTransition();
  const run = (f: () => Promise<R>) => start(async () => { const x = await f(); setR(x); if (x?.ok) router.refresh(); });
  return mode === "buyer" ? (
    <div className="flex items-center gap-3"><button className="btn-ghost !min-h-9" disabled={p} onClick={() => run(() => cancelVisit(id))}>Cancelar visita</button><Msg r={r} /></div>
  ) : (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`vn-${id}`}>Nota</label>
      <input id={`vn-${id}`} className="field !min-h-9 max-w-xs" placeholder="Nota (dirección, indicaciones…)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      <button className="btn-accent !min-h-9" disabled={p} onClick={() => run(() => respondVisit(id, "confirmed", note))}>Confirmar</button>
      <button className="btn-ghost !min-h-9" disabled={p} onClick={() => run(() => respondVisit(id, "declined", note))}>No puedo</button><Msg r={r} />
    </div>
  );
}

"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { orderTransition, refreshOrder } from "@/app/actions/orders";
import { ConfirmButton } from "./ConfirmButton";
import { ORDER_STATUS } from "@/lib/orderDoc";

export function OrderActions({ orderId, next, canDispute, canDefault, canRefresh, resolveTo }: {
  orderId: string; next: string | null; canDispute: boolean; canDefault: boolean; canRefresh: boolean; resolveTo: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const run = (fn: () => Promise<{ error?: string; ok?: string } | undefined>) => start(async () => { const r = await fn(); setMsg({ e: r?.error, ok: r?.ok }); if (r?.ok) { setNote(""); router.refresh(); } });
  const to = (s: string) => run(() => orderTransition(orderId, s, note));
  const needsNote = canDispute || canDefault || resolveTo.length > 0;
  if (!next && !canRefresh && !needsNote) return null;
  return (
    <div className="card grid gap-4 p-5">
      <h2 className="font-semibold">Acciones</h2>
      <div className="flex flex-wrap gap-2">
        {next && <ConfirmButton className="btn-accent" label={`Marcar: ${ORDER_STATUS[next]}`} confirmText="¿Confirmar el cambio de estado?" disabled={pending} onConfirm={() => to(next)} />}
        {canRefresh && <ConfirmButton className="btn-ghost" label="Generar versión nueva" confirmText="Las partes tendrán que aceptar de nuevo." disabled={pending} onConfirm={() => run(() => refreshOrder(orderId))} />}
        {resolveTo.map((s) => <ConfirmButton key={s} className="btn-ghost" label={`Resolver disputa → ${ORDER_STATUS[s]}`} confirmText="Requiere el motivo abajo." disabled={pending} onConfirm={() => to(s)} />)}
      </div>
      {needsNote && (
        <div className="grid gap-2">
          <label htmlFor="note" className="label !mb-0">Motivo (obligatorio para disputa, incumplimiento o resolución)</label>
          <textarea id="note" className="field min-h-20 py-2" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          <div className="flex flex-wrap gap-2">
            {canDispute && <ConfirmButton className="btn-danger" label="Abrir disputa" confirmText="¿Abrir una disputa?" disabled={pending} onConfirm={() => to("disputed")} />}
            {canDefault && <ConfirmButton className="btn-danger" label="Declarar incumplimiento" confirmText="¿Declarar incumplimiento?" disabled={pending} onConfirm={() => to("defaulted")} />}
          </div>
        </div>
      )}
      {msg.e && <p role="alert" className="text-sm font-medium text-hot">{msg.e}</p>}
      {msg.ok && <p role="status" className="text-sm font-medium text-ok">{msg.ok}</p>}
    </div>
  );
}

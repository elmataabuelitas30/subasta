"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptCommitment } from "@/app/actions/orders";
import { DECLARATION } from "@/lib/orderDoc";

export function CommitmentForm({ orderId, role }: { orderId: string; role: "buyer" | "seller" }) {
  const router = useRouter();
  const [checked, setChecked] = useState(false); // nunca premarcada
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const buyer = role === "buyer";
  return (
    <form className="card grid gap-4 border-brand/30 p-5" onSubmit={(e) => {
      e.preventDefault();
      start(async () => { const r = await acceptCommitment(orderId, role, checked); setMsg({ e: r?.error, ok: r?.ok }); if (r?.ok) router.refresh(); });
    }}>
      <div className="rounded-lg bg-brand-soft p-4 text-sm leading-relaxed">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand">Declaración expresa</p>
        {buyer ? DECLARATION : "Declaro que he leído el compromiso formal de compraventa y acepto las condiciones de esta operación como vendedor, comprometiéndome a entregar el activo conforme a lo descrito."}
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-btn" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        <span>He leído el documento completo y acepto sus condiciones{buyer ? " y me comprometo a comprar" : ""}.</span>
      </label>
      <button className="btn-accent !min-h-12 text-[15px]" disabled={!checked || pending} type="submit">
        {pending ? "Registrando y generando PDF…" : buyer ? "ACEPTO Y ME COMPROMETO A COMPRAR" : "ACEPTO Y CONFIRMO COMO VENDEDOR"}
      </button>
      <p className="text-xs text-muted">Se registrará tu identidad, la fecha y hora, y la versión exacta del documento. Esta aceptación no es una firma digital certificada.</p>
      {msg.e && <p role="alert" className="text-sm font-medium text-hot">{msg.e}</p>}
      {msg.ok && <p role="status" className="text-sm font-medium text-ok">{msg.ok}</p>}
    </form>
  );
}

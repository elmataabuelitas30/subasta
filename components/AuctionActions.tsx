"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { reportAuction, toggleFollow } from "@/app/actions/auctions";
import { createClient } from "@/lib/supabase/client";
import { useEffect } from "react";

export function FollowButton({ auctionId, initial, loggedIn }: { auctionId: string; initial: boolean; loggedIn: boolean }) {
  const [on, setOn] = useState(initial);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div>
      <button className="btn-ghost w-full" aria-pressed={on} disabled={pending}
        onClick={() => start(async () => {
          if (!loggedIn) { router.push(`/login?next=${location.pathname}`); return; }
          const r = await toggleFollow(auctionId, !on);
          if (r.error) setErr(r.error); else { setOn(!on); setErr(""); }
        })}>
        {on ? "★ Siguiendo" : "☆ Seguir subasta"}
      </button>
      {err && <p role="alert" className="mt-1 text-sm text-hot">{err}</p>}
    </div>
  );
}

export function ReportButton({ auctionId, loggedIn }: { auctionId: string; loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  if (!loggedIn) return null;
  return (
    <div>
      {!open ? (
        <button className="text-sm text-muted underline hover:text-hot" onClick={() => setOpen(true)}>Reportar esta publicación</button>
      ) : (
        <div className="card grid gap-2 p-4">
          <label htmlFor="reason" className="label !mb-0">¿Qué ocurre con esta publicación?</label>
          <textarea id="reason" className="field min-h-20 py-2" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          {msg.error && <p role="alert" className="text-sm text-hot">{msg.error}</p>}
          {msg.ok && <p role="status" className="text-sm text-ok">{msg.ok}</p>}
          <div className="flex gap-2">
            <button className="btn-danger !min-h-10" disabled={pending || !!msg.ok} onClick={() => start(async () => setMsg(await reportAuction(auctionId, reason)))}>Enviar reporte</button>
            <button className="btn-ghost !min-h-10" onClick={() => setOpen(false)}>Cerrar</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Cuenta una visita por sesión de navegador y alimenta las recomendaciones del usuario.
export function ViewTracker({ auctionId }: { auctionId: string }) {
  useEffect(() => {
    const key = `viewed:${auctionId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    createClient().rpc("record_view", { p_auction: auctionId });
  }, [auctionId]);
  return null;
}

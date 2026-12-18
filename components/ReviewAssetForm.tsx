"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reviewAsset } from "@/app/actions/assets";

export function ReviewAssetForm({ id }: { id: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const [notes, setNotes] = useState("");
  const go = (status: "approved" | "rejected") => start(async () => {
    setMsg("");
    const f = new FormData(); f.set("notes", notes);
    const r = await reviewAsset(id, status, f);
    if (r?.error) setMsg(r.error); else router.refresh();
  });
  return (
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <div className="min-w-60 flex-1"><label className="label" htmlFor={`n-${id}`}>Observaciones (obligatorias si se rechaza)</label>
        <input id={`n-${id}`} className="field" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      <button className="btn-primary" disabled={pending} onClick={() => go("approved")}>Aprobar activo</button>
      <button className="btn-danger" disabled={pending} onClick={() => go("rejected")}>Rechazar</button>
      {msg && <p role="alert" className="w-full text-sm font-medium text-hot">{msg}</p>}
    </div>
  );
}

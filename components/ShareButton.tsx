"use client";
import { useState } from "react";

export function ShareButton({ title }: { title: string }) {
  const [msg, setMsg] = useState("");
  const share = async () => {
    const url = location.href.split("#")[0];
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url); setMsg("Enlace copiado");
    } catch { setMsg("No se pudo compartir"); }
    setTimeout(() => setMsg(""), 2500);
  };
  return <button type="button" className="btn-ghost w-full" onClick={share} aria-live="polite">{msg || "Compartir"}</button>;
}

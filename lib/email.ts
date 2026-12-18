import "server-only";

// Arquitectura de correo: las notificaciones se guardan en la tabla "notifications" con emailed_at = null
// (bandeja de salida). /api/cron/tick las envía con el proveedor configurado y marca emailed_at.
// Para cambiar de proveedor (SES, Postmark…) basta con reemplazar esta función.
export function emailEnabled() {
  return !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendEmail(to: string, subject: string, text: string, link?: string) {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px"><h2 style="color:#5b3df5">Ingeserve S.A.S</h2><p>${esc(text)}</p>${
    link ? `<p><a href="${site}${link}" style="background:#5b3df5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Ver subasta</a></p>` : ""}</div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, html, text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
}

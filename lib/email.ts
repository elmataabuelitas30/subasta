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
  const button = link
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 0;"><tr><td style="background:#2447d6;border-radius:10px;"><a href="${site}${link}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">Ver subasta</a></td></tr></table>`
    : "";
  const html = `<!DOCTYPE html><html lang="es"><body style="margin:0;background:#f1f3f9;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px;"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e3e7f1;"><tr><td style="background:#1b2a6b;padding:20px 28px;color:#ffffff;font-size:19px;font-weight:700;">Ingeserve <span style="font-weight:400;opacity:.75;font-size:13px;">S.A.S</span></td></tr><tr><td style="padding:28px;"><p style="margin:0;font-size:16px;line-height:1.6;color:#1e293b;">${esc(text)}</p>${button}</td></tr><tr><td style="padding:0 28px 24px;font-size:12px;line-height:1.6;color:#94a3b8;">Recibes este aviso por una actividad en tu cuenta de Ingeserve. Correo automático: no respondas a esta dirección.</td></tr></table></td></tr></table></body></html>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, html, text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
}

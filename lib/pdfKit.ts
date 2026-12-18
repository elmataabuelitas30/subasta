import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";

// pdf-lib (fuentes estándar) solo codifica WinAnsi: se sustituye lo demás.
export const safe = (s: string) => s.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF–—‘’“”•€]/g, "?");

export type Block =
  | { t: "heading"; text: string }
  | { t: "rows"; rows: [string, string][] }
  | { t: "p"; text: string; small?: boolean }
  | { t: "bullets"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][] }
  | { t: "callout"; title: string; text: string }
  | { t: "images"; urls: string[] }
  | { t: "gap"; h?: number };

export type DocSpec = {
  title: string; subtitle?: string; docId: string; version: string; issuedAt: Date;
  note?: string;                       // aviso bajo el título (p. ej. «borrador»)
  qr?: { url: string; caption: string };
  blocks: Block[];
};

const W = 595, H = 842, M = 52, MAXW = W - M * 2;
const ink = rgb(0.06, 0.09, 0.16), grey = rgb(0.39, 0.45, 0.55), accent = rgb(0.14, 0.28, 0.84), line = rgb(0.9, 0.91, 0.94);

async function embedUrl(pdf: PDFDocument, url: string): Promise<PDFImage | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const type = r.headers.get("content-type") ?? "";
    const buf = new Uint8Array(await r.arrayBuffer());
    if (type.includes("png")) return await pdf.embedPng(buf);
    if (type.includes("jpeg") || type.includes("jpg")) return await pdf.embedJpg(buf);
    return null; // webp u otros: el PDF no los soporta
  } catch { return null; }
}

export const fmtDate = (d: Date) => d.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short" });

/** Documento formal con logo, identificador, versión, fecha de generación, QR opcional y numeración de páginas. */
export async function renderDocument(spec: DocSpec): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(safe(spec.title)); pdf.setProducer("INGESERVE S.A.S."); pdf.setCreator("INGESERVE S.A.S.");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = pdf.addPage([W, H]); let y = H - M;

  const ensure = (need: number) => { if (y - need < M + 24) { page = pdf.addPage([W, H]); y = H - M; } };
  const wrap = (text: string, f: PDFFont, size: number, width: number) => {
    const out: string[] = [];
    for (const para of safe(text).split("\n")) {
      let ln = "";
      for (const word of para.split(/\s+/)) {
        const t = ln ? ln + " " + word : word;
        if (f.widthOfTextAtSize(t, size) > width && ln) { out.push(ln); ln = word; } else ln = t;
      }
      out.push(ln);
    }
    return out;
  };
  const text = (t: string, o: { size?: number; b?: boolean; x?: number; color?: ReturnType<typeof rgb>; gap?: number; width?: number } = {}) => {
    const size = o.size ?? 10, f = o.b ? bold : font, x = o.x ?? M;
    for (const l of wrap(t, f, size, o.width ?? W - M - x)) { ensure(size + 4); page.drawText(l, { x, y: y - size, size, font: f, color: o.color ?? ink }); y -= size + 4; }
    y -= o.gap ?? 0;
  };

  // ── Encabezado con logo ──
  page.drawRectangle({ x: M, y: y - 26, width: 26, height: 26, color: ink });
  page.drawText("I", { x: M + 9, y: y - 20, size: 17, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Ingeserve", { x: M + 34, y: y - 14, size: 15, font: bold, color: ink });
  page.drawText("S.A.S.", { x: M + 34 + bold.widthOfTextAtSize("Ingeserve", 15) + 5, y: y - 14, size: 9, font, color: grey });
  page.drawText(safe(`Generado: ${fmtDate(spec.issuedAt)}`), { x: W - M - 190, y: y - 10, size: 8, font, color: grey, maxWidth: 190 });
  page.drawText(safe(`Documento ${spec.docId.slice(0, 36)}`), { x: W - M - 190, y: y - 21, size: 7, font, color: grey, maxWidth: 190 });
  y -= 40;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: line });
  y -= 18;

  text(spec.title.toUpperCase(), { size: 16, b: true, gap: 2 });
  if (spec.subtitle) text(spec.subtitle, { size: 10, color: grey });
  text(`Versión ${spec.version}`, { size: 9, color: grey, gap: spec.note ? 4 : 10 });
  if (spec.note) text(spec.note, { size: 8, color: rgb(0.57, 0.25, 0.05), gap: 10 });

  for (const b of spec.blocks) {
    if (b.t === "gap") { y -= b.h ?? 8; continue; }
    if (b.t === "heading") { ensure(40); y -= 4; text(b.text, { size: 12, b: true, gap: 3 }); continue; }
    if (b.t === "p") { text(b.text, { size: b.small ? 8 : 10, color: b.small ? grey : ink, gap: 4 }); continue; }
    if (b.t === "bullets") { for (const it of b.items) { ensure(16); page.drawText("•", { x: M + 4, y: y - 10, size: 10, font, color: ink }); text(it, { x: M + 16 }); } y -= 4; continue; }
    if (b.t === "rows") {
      for (const [k, v] of b.rows) {
        const lines = wrap(v, font, 10, MAXW - 190); ensure(lines.length * 14 + 2);
        page.drawText(safe(k), { x: M, y: y - 10, size: 9, font: bold, color: grey, maxWidth: 180 });
        for (const l of lines) { page.drawText(l, { x: M + 190, y: y - 10, size: 10, font, color: ink }); y -= 14; }
      }
      y -= 6; continue;
    }
    if (b.t === "table") {
      const cw = MAXW / b.head.length;
      ensure(30);
      b.head.forEach((h, i) => page.drawText(safe(h), { x: M + i * cw, y: y - 10, size: 9, font: bold, color: grey }));
      y -= 16; page.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.5, color: line });
      for (const r of b.rows) {
        const cols = r.map((c) => wrap(c, font, 8.5, cw - 8)); const n = Math.max(...cols.map((c) => c.length));
        ensure(n * 12 + 6);
        cols.forEach((c, i) => c.forEach((l, j) => page.drawText(l, { x: M + i * cw, y: y - 9 - j * 12, size: 8.5, font: i === 0 ? bold : font, color: ink })));
        y -= n * 12 + 6; page.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.3, color: line });
      }
      y -= 8; continue;
    }
    if (b.t === "callout") {
      const lines = wrap(b.text, font, 9, MAXW - 16); const h = lines.length * 13 + 30;
      ensure(h + 6);
      page.drawRectangle({ x: M, y: y - h, width: MAXW, height: h, color: rgb(0.94, 0.96, 1), borderColor: accent, borderWidth: 0.8 });
      page.drawText(safe(b.title), { x: M + 8, y: y - 16, size: 9, font: bold, color: accent });
      lines.forEach((l, i) => page.drawText(l, { x: M + 8, y: y - 31 - i * 13, size: 9, font, color: ink }));
      y -= h + 12; continue;
    }
    if (b.t === "images") {
      const imgs = (await Promise.all(b.urls.slice(0, 3).map((u) => embedUrl(pdf, u)))).filter(Boolean) as PDFImage[];
      if (imgs.length) {
        ensure(128); let x = M;
        for (const im of imgs) { const h = 110, w = Math.min(160, (im.width / im.height) * h); page.drawImage(im, { x, y: y - h, width: w, height: h }); x += w + 10; }
        y -= 122;
      }
      if (b.urls.length) text("Fotografías del activo (enlaces): " + b.urls.join("  "), { size: 7, color: grey, gap: 6 });
    }
  }

  // ── Código QR de verificación ──
  if (spec.qr) {
    const png = await QRCode.toBuffer(spec.qr.url, { margin: 1, width: 240, errorCorrectionLevel: "M" });
    const img = await pdf.embedPng(png);
    ensure(120); y -= 8;
    page.drawImage(img, { x: M, y: y - 90, width: 90, height: 90 });
    const lines = wrap(spec.qr.caption + "\n" + spec.qr.url, font, 8, MAXW - 106);
    lines.forEach((l, i) => page.drawText(l, { x: M + 102, y: y - 12 - i * 11, size: 8, font, color: grey }));
    y -= 100;
  }

  // ── Pie con numeración en todas las páginas ──
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.5, color: line });
    p.drawText(safe(`INGESERVE S.A.S. · ${spec.title} · v${spec.version} · ${spec.docId.slice(0, 8)}`), { x: M, y: 28, size: 7, font, color: grey, maxWidth: MAXW - 70 });
    p.drawText(`Página ${i + 1} de ${pages.length}`, { x: W - M - 62, y: 28, size: 7, font, color: grey });
  });
  return Buffer.from(await pdf.save());
}

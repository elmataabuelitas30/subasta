import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { buildSections, DECLARATION, type Snapshot } from "./orderDoc";

export type AcceptanceInfo = { role: "buyer" | "seller"; name: string; userId: string; at: Date };

// pdf-lib (fuentes estándar) solo codifica WinAnsi: se sustituye lo demás.
const safe = (s: string) => s.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC]/g, "?");

async function embed(pdf: PDFDocument, url: string) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const type = r.headers.get("content-type") ?? "";
    const buf = new Uint8Array(await r.arrayBuffer());
    if (type.includes("png")) return await pdf.embedPng(buf);
    if (type.includes("jpeg") || type.includes("jpg")) return await pdf.embedJpg(buf);
    return null; // webp u otros: no los soporta el PDF; la URL queda listada en el documento
  } catch { return null; }
}

/** Genera el PDF del compromiso con los datos de la instantánea y las aceptaciones registradas. */
export async function buildCommitmentPdf(args: {
  snapshot: Snapshot; orderId: string; version: number; snapshotHash: string;
  accepting: AcceptanceInfo; buyerAcceptance?: AcceptanceInfo | null;
}): Promise<Buffer> {
  const { snapshot, orderId, version, snapshotHash, accepting, buyerAcceptance } = args;
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 52, MAXW = W - M * 2;
  let page: PDFPage = pdf.addPage([W, H]); let y = H - M;
  const dark = rgb(0.06, 0.09, 0.16), grey = rgb(0.39, 0.45, 0.55);

  const ensure = (need: number) => { if (y - need < M + 20) { page = pdf.addPage([W, H]); y = H - M; } };
  const wrap = (text: string, f: PDFFont, size: number, width: number) => {
    const out: string[] = [];
    for (const para of safe(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const t = line ? line + " " + word : word;
        if (f.widthOfTextAtSize(t, size) > width && line) { out.push(line); line = word; } else line = t;
      }
      out.push(line);
    }
    return out;
  };
  const text = (t: string, o: { size?: number; b?: boolean; x?: number; color?: ReturnType<typeof rgb>; gap?: number } = {}) => {
    const size = o.size ?? 10, f = o.b ? bold : font, x = o.x ?? M;
    for (const l of wrap(t, f, size, W - M - x)) { ensure(size + 4); page.drawText(l, { x, y: y - size, size, font: f, color: o.color ?? dark }); y -= size + 4; }
    y -= o.gap ?? 0;
  };

  text("COMPROMISO FORMAL DE COMPRAVENTA", { size: 17, b: true, gap: 2 });
  text("Borrador sujeto a revision de un abogado colombiano. No equivale a una firma digital certificada.", { size: 8, color: grey, gap: 12 });

  for (const sec of buildSections(snapshot, { orderId, version, snapshotHash })) {
    ensure(40); text(sec.title, { size: 12, b: true, gap: 2 });
    for (const [k, val] of sec.rows ?? []) {
      const lines = wrap(val, font, 10, MAXW - 190);
      ensure(lines.length * 14 + 2);
      page.drawText(safe(k), { x: M, y: y - 10, size: 9, font: bold, color: grey, maxWidth: 180 });
      for (const l of lines) { page.drawText(l, { x: M + 190, y: y - 10, size: 10, font, color: dark }); y -= 14; }
      if (!lines.length) y -= 14;
    }
    for (const p of sec.paragraphs ?? []) text(p, { gap: 3 });
    y -= 8;
    if (sec.title.startsWith("4.")) {
      const imgs = [] as Awaited<ReturnType<typeof embed>>[];
      for (const u of snapshot.asset.images.slice(0, 3)) imgs.push(await embed(pdf, u));
      const got = imgs.filter(Boolean);
      if (got.length) {
        ensure(130); let x = M;
        for (const im of got) { const h = 110, w = Math.min(160, (im!.width / im!.height) * h); page.drawImage(im!, { x, y: y - h, width: w, height: h }); x += w + 10; }
        y -= 120;
      }
      if (snapshot.asset.images.length) text("Fotografias del activo (enlaces): " + snapshot.asset.images.join("  "), { size: 7, color: grey, gap: 6 });
    }
  }

  ensure(120);
  page.drawRectangle({ x: M - 8, y: y - 96, width: MAXW + 16, height: 100, color: rgb(0.94, 0.96, 1), borderColor: rgb(0.14, 0.28, 0.84), borderWidth: 1 });
  y -= 6; text("DECLARACION EXPRESA", { size: 10, b: true, x: M, color: rgb(0.14, 0.28, 0.84) });
  text(DECLARATION, { size: 9, x: M }); y -= 12;

  ensure(110);
  text("Constancia de aceptacion electronica", { size: 12, b: true, gap: 2 });
  const rows: [string, string][] = [
    ["Quien acepta", `${accepting.name} (${accepting.role === "buyer" ? "comprador" : "vendedor"})`],
    ["Identificador de usuario", accepting.userId],
    ["Fecha y hora de aceptacion", accepting.at.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "medium" }) + " (hora de Colombia)"],
    ["Identificador de la operacion", orderId],
    ["Version del documento", String(version)],
  ];
  if (buyerAcceptance && accepting.role === "seller")
    rows.push(["Aceptacion previa del comprador", `${buyerAcceptance.name}, ${buyerAcceptance.at.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "medium" })}`]);
  for (const [k, val] of rows) {
    const lines = wrap(val, font, 10, MAXW - 190); ensure(lines.length * 14 + 2);
    page.drawText(safe(k), { x: M, y: y - 10, size: 9, font: bold, color: grey });
    for (const l of lines) { page.drawText(l, { x: M + 190, y: y - 10, size: 10, font, color: dark }); y -= 14; }
  }
  y -= 6;
  text("La huella SHA-256 de este PDF queda registrada en el expediente de la operacion y en la auditoria inmutable. Registro en Blockchain: pendiente (no simulado).", { size: 8, color: grey });

  const pages = pdf.getPages();
  pages.forEach((p, i) => p.drawText(safe(`INGESERVE S.A.S. - Operacion ${orderId} - v${version} - pagina ${i + 1} de ${pages.length}`), { x: M, y: 28, size: 7, font, color: grey }));
  return Buffer.from(await pdf.save());
}

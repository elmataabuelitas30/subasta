import "server-only";
import { buildSections, DECLARATION, LEGAL_NOTE, type Snapshot } from "./orderDoc";
import { fmtDate, renderDocument, type Block } from "./pdfKit";

export type AcceptanceInfo = { role: "buyer" | "seller"; name: string; userId: string; at: Date };

/** Genera el PDF del compromiso con los datos de la instantánea y las aceptaciones registradas. */
export async function buildCommitmentPdf(args: {
  snapshot: Snapshot; orderId: string; version: number; snapshotHash: string; acceptanceId: string; verifyUrl: string;
  accepting: AcceptanceInfo; buyerAcceptance?: AcceptanceInfo | null;
}): Promise<Buffer> {
  const { snapshot, orderId, version, snapshotHash, acceptanceId, verifyUrl, accepting, buyerAcceptance } = args;
  const blocks: Block[] = [];
  for (const sec of buildSections(snapshot, { orderId, version, snapshotHash })) {
    blocks.push({ t: "heading", text: sec.title });
    if (sec.rows?.length) blocks.push({ t: "rows", rows: sec.rows });
    for (const p of sec.paragraphs ?? []) blocks.push({ t: "p", text: p });
    if (sec.title.startsWith("4.")) blocks.push({ t: "images", urls: snapshot.asset.images });
  }
  blocks.push({ t: "callout", title: "DECLARACION EXPRESA", text: DECLARATION });
  blocks.push({ t: "heading", text: "Constancia de aceptación electrónica" });
  const rows: [string, string][] = [
    ["Quien acepta", `${accepting.name} (${accepting.role === "buyer" ? "comprador" : "vendedor"})`],
    ["Identificador de usuario", accepting.userId],
    ["Fecha y hora de aceptación", fmtDate(accepting.at) + " (hora de Colombia)"],
    ["Identificador de la operación", orderId],
    ["Identificador de la aceptación", acceptanceId],
    ["Versión del documento", String(version)],
    ["Huella de la instantánea", snapshotHash],
  ];
  if (buyerAcceptance && accepting.role === "seller") rows.push(["Aceptación previa del comprador", `${buyerAcceptance.name}, ${fmtDate(buyerAcceptance.at)}`]);
  blocks.push({ t: "rows", rows });
  blocks.push({ t: "p", small: true, text: "La huella SHA-256 de este PDF queda registrada en el expediente de la operación y en la auditoría inmutable; puede comprobarse escaneando el código QR. Registro en Blockchain: pendiente (no simulado). " + LEGAL_NOTE });
  return renderDocument({
    title: "Compromiso formal de compraventa", subtitle: snapshot.auction.title, docId: acceptanceId, version: String(version), issuedAt: accepting.at,
    note: "Borrador sujeto a revisión de un abogado colombiano. No equivale a una firma digital certificada.",
    qr: { url: verifyUrl, caption: "Verifica esta aceptación y su huella SHA-256 escaneando el código." },
    blocks,
  });
}

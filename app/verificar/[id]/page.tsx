import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { dateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Verificación de documento" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type V = { role: string; accepted_at: string; version: number; order_id: string; pdf_sha256: string; snapshot_hash: string; chain_status: string; chain_tx: string | null };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await createClient();
  const { data } = UUID.test(id) ? await sb.rpc("verify_acceptance", { p_id: id }) : { data: null };
  const v = data as V | null;
  return (
    <div className="container-x max-w-2xl py-14">
      <h1 className="text-2xl font-semibold">Verificación de documento</h1>
      {!v ? (
        <p role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-hot">No existe una aceptación registrada con este identificador. El documento no puede verificarse.</p>
      ) : (
        <div className="card mt-6 p-6">
          <p role="status" className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-ok">Aceptación registrada en la plataforma.</p>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[11rem_1fr]">
            <dt className="text-muted">Documento</dt><dd className="font-medium">Compromiso formal de compraventa · versión {v.version}</dd>
            <dt className="text-muted">Quién aceptó</dt><dd className="font-medium">{v.role === "buyer" ? "Comprador" : "Vendedor"}</dd>
            <dt className="text-muted">Fecha de aceptación</dt><dd className="font-medium">{dateTime(v.accepted_at)}</dd>
            <dt className="text-muted">Huella SHA-256 del PDF</dt><dd className="break-all font-mono text-xs">{v.pdf_sha256}</dd>
            <dt className="text-muted">Huella de la instantánea</dt><dd className="break-all font-mono text-xs">{v.snapshot_hash}</dd>
            <dt className="text-muted">Registro Blockchain</dt><dd className="font-medium">{v.chain_tx ? `Transacción ${v.chain_tx}` : "Pendiente (aún no registrado)"}</dd>
          </dl>
          <p className="mt-5 text-xs text-muted">Para comprobar que tu copia es la original, calcula su SHA-256 y compáralo con la huella de arriba. Esta página no muestra datos personales. La aceptación electrónica no equivale a una firma digital certificada.</p>
        </div>
      )}
    </div>
  );
}

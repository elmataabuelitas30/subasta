import { createClient } from "@/lib/supabase/server";

export async function getCompany() {
  const sb = await createClient();
  const { data } = await sb.from("company_public").select("*").maybeSingle();
  return (data ?? {}) as { legal_name?: string | null; nit?: string | null; address?: string | null; city?: string | null; email?: string | null; phone?: string | null };
}

export function DraftNotice() {
  return (
    <p role="note" className="mb-8 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
      BORRADOR: este documento aún no ha sido revisado por un abogado colombiano y no debe considerarse definitivo. Debe ser aprobado antes de operar comercialmente.
    </p>
  );
}

export const Pending = ({ v, label }: { v?: string | null; label: string }) =>
  v ? <>{v}</> : <span className="rounded bg-amber-50 px-1.5 text-amber-900">[Pendiente: {label}]</span>;

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { CompanyForm } from "@/components/CompanyForm";

export const metadata: Metadata = { title: "Datos de la empresa" };

export default async function Page() {
  const me = await getAccess();
  if (!me?.isSuper) notFound();
  const sb = await createClient();
  const { data } = await sb.from("platform_settings").select("*").eq("id", 1).single();
  return (
    <div>
      <h1 className="text-2xl font-semibold">Datos de la empresa</h1>
      <p className="mb-6 mt-1 max-w-2xl text-sm text-muted">Estos datos se muestran en el sitio y en los documentos. Ningún dato viene precargado salvo la razón social y la ciudad indicadas: completa el resto con información real y verificada.</p>
      <CompanyForm s={(data ?? {}) as Record<string, string | null>} />
    </div>
  );
}

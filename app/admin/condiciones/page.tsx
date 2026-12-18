import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAccess } from "@/lib/access";
import { TermsForm } from "@/components/TermsForm";

export const metadata: Metadata = { title: "Condiciones de compraventa" };

export default async function Page() {
  const me = await getAccess();
  if (!me?.isSuper) notFound();
  const sb = await createClient();
  const { data } = await sb.from("platform_settings").select("commission_percent, commission_payer, tax_note, payment_terms, delivery_terms, default_terms, dispute_terms").eq("id", 1).single();
  return (
    <div>
      <h1 className="text-2xl font-semibold">Condiciones de compraventa</h1>
      <p className="mb-6 mt-1 max-w-2xl text-sm text-muted">Estas condiciones alimentan el documento «Compromiso formal de compraventa». Cada operación guarda una copia exacta al crearse; si cambias algo, genera una versión nueva desde la operación para que las partes acepten otra vez. No inventes cifras: lo que dejes vacío se mostrará como pendiente.</p>
      <TermsForm s={(data ?? {}) as Record<string, string | number | null>} />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { RegisterForm } from "@/components/AuthForms";
import { getCompany } from "@/components/LegalDraft";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function Page() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (user) redirect("/panel");
  const company = await getCompany();
  return (
    <div className="container-x flex justify-center py-14">
      <div className="card w-full max-w-2xl p-8">
        <h1 className="text-2xl font-bold">Crea tu cuenta</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Tu cuenta nace como comprador. Verificaremos tu identidad antes de que puedas vender.</p>
        <RegisterForm company={company} />
        <p className="mt-6 text-center text-sm text-muted">¿Ya tienes cuenta? <Link href="/login" className="font-semibold text-brand hover:underline">Ingresa</Link></p>
      </div>
    </div>
  );
}

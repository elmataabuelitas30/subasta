import type { Metadata } from "next";
import Link from "next/link";
import { getProfile, getUser } from "@/lib/queries";
import { ProfileForm } from "@/components/ProfileForm";

export const metadata: Metadata = { title: "Mi perfil" };

export default async function Page() {
  const [profile, user] = await Promise.all([getProfile(), getUser()]);
  if (!profile || !user) return null;
  return (
    <div className="grid gap-6">
      <ProfileForm profile={profile} email={user.email ?? ""} />
      <p className="text-sm text-muted">¿Quieres cambiar tu contraseña? <Link href="/recuperar" className="font-semibold text-brand hover:underline">Te enviamos un enlace por correo</Link>.</p>
    </div>
  );
}

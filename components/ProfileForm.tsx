"use client";
import { useActionState, useState } from "react";
import { updateProfile } from "@/app/actions/auctions";
import { ImageUploader } from "./ImageUploader";
import type { Profile } from "@/lib/types";

export function ProfileForm({ profile, email }: { profile: Profile; email: string }) {
  const [s, action, pending] = useActionState(updateProfile, undefined);
  const [avatar, setAvatar] = useState<string[]>(profile.avatar_url ? [profile.avatar_url] : []);
  return (
    <form action={action} className="card grid max-w-xl gap-5 p-6">
      <div>
        <span className="label">Fotografía de perfil</span>
        <ImageUploader userId={profile.id} bucket="avatars" urls={avatar} onChange={(u) => setAvatar(u.slice(-1))} max={1} />
        <input type="hidden" name="avatar_url" value={avatar[0] ?? ""} />
      </div>
      <div><label className="label" htmlFor="email">Correo</label><input id="email" className="field bg-surface" value={email} disabled readOnly /></div>
      <div><label className="label" htmlFor="full_name">Nombre completo</label><input id="full_name" name="full_name" className="field" defaultValue={profile.full_name} required minLength={2} /></div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><label className="label" htmlFor="phone">Teléfono</label><input id="phone" name="phone" type="tel" className="field" defaultValue={profile.phone ?? ""} /></div>
        <div><label className="label" htmlFor="city">Ciudad</label><input id="city" name="city" className="field" defaultValue={profile.city ?? ""} /></div>
      </div>
      {s?.error && <p role="alert" className="text-sm font-medium text-hot">{s.error}</p>}
      {s?.ok && <p role="status" className="text-sm font-medium text-ok">{s.ok}</p>}
      <button className="btn-primary justify-self-start" disabled={pending} type="submit">{pending ? "Guardando…" : "Guardar cambios"}</button>
    </form>
  );
}

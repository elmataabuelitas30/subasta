"use client";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const OK = ["image/jpeg", "image/png", "image/webp"];

export function ImageUploader({ userId, bucket, urls, onChange, max = 6 }: {
  userId: string; bucket: "auction-images" | "avatars"; urls: string[]; onChange: (u: string[]) => void; max?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setErr(""); setBusy(true);
    const sb = createClient();
    const next = [...urls];
    for (const file of Array.from(files)) {
      if (next.length >= max) { setErr(`Máximo ${max} fotos.`); break; }
      if (!OK.includes(file.type)) { setErr("Solo JPG, PNG o WebP."); continue; }
      if (file.size > 5 * 1024 * 1024) { setErr("Cada foto debe pesar menos de 5 MB."); continue; }
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from(bucket).upload(path, file, { contentType: file.type });
      if (error) { setErr("No se pudo subir una de las fotos."); continue; }
      next.push(sb.storage.from(bucket).getPublicUrl(path).data.publicUrl);
    }
    onChange(next); setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {urls.map((u, i) => (
          <div key={u} className="relative h-24 w-24 overflow-hidden rounded-lg border border-line">
            <img src={u} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" aria-label={`Quitar foto ${i + 1}`} onClick={() => onChange(urls.filter((x) => x !== u))}
              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-xs text-white">✕</button>
          </div>
        ))}
        {urls.length < max && (
          <button type="button" disabled={busy} onClick={() => input.current?.click()}
            className="flex h-24 w-24 items-center justify-center rounded-lg border-2 border-dashed border-line text-sm font-semibold text-muted hover:border-brand hover:text-brand disabled:opacity-50">
            {busy ? "Subiendo…" : "+ Foto"}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept={OK.join(",")} multiple={max > 1} className="sr-only" aria-label="Elegir fotos" onChange={(e) => pick(e.target.files)} />
      {err && <p role="alert" className="mt-2 text-sm font-medium text-hot">{err}</p>}
    </div>
  );
}

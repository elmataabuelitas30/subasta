"use client";
import { useState } from "react";

export function Gallery({ images, title }: { images: string[]; title: string }) {
  const [i, setI] = useState(0);
  if (!images.length) return <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-surface text-muted">Sin fotos</div>;
  return (
    <div className="grid gap-3">
      <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-surface">
        <img src={images[i]} alt={`${title} · foto ${i + 1}`} className="h-full w-full object-contain" />
      </div>
      {images.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {images.map((u, k) => (
            <button key={u} onClick={() => setI(k)} aria-label={`Ver foto ${k + 1}`} aria-current={k === i}
              className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${k === i ? "border-brand" : "border-line"}`}>
              <img src={u} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

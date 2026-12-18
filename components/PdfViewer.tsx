"use client";
import { useEffect, useRef, useState } from "react";

// Visor PDF integrado (pdf.js): páginas, zoom y descarga. El archivo se pide al servidor con la sesión del usuario.
export function PdfViewer({ src, downloadHref, filename }: { src: string; downloadHref: string; filename: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1.2);
  const [state, setState] = useState<{ loading: boolean; error: string | null; pages: number }>({ loading: true, error: null, pages: 0 });

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const res = await fetch(src, { cache: "no-store" });
        if (!res.ok) throw new Error(res.status === 401 ? "Inicia sesión para ver este documento." : "No se pudo cargar el documento.");
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await res.arrayBuffer()) }).promise;
        if (dead || !host.current) return;
        host.current.replaceChildren();
        const dpr = window.devicePixelRatio || 1;
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const vp = page.getViewport({ scale: zoom });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(vp.width * dpr); canvas.height = Math.floor(vp.height * dpr);
          canvas.style.width = `${vp.width}px`; canvas.style.height = `${vp.height}px`;
          canvas.className = "mx-auto mb-4 block max-w-none rounded border border-line bg-white shadow-sm";
          canvas.setAttribute("aria-label", `Página ${n} de ${doc.numPages}`);
          if (dead) return;
          host.current.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined, canvas }).promise;
        }
        if (!dead) setState({ loading: false, error: null, pages: doc.numPages });
      } catch (e) {
        if (!dead) setState({ loading: false, error: e instanceof Error ? e.message : "No se pudo mostrar el documento.", pages: 0 });
      }
    })();
    return () => { dead = true; };
  }, [src, zoom]);

  return (
    <div>
      <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2" role="group" aria-label="Zoom">
          <button type="button" className="btn-ghost !min-h-9 !px-3" aria-label="Alejar" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(1)))}>−</button>
          <span className="w-12 text-center text-sm tabular-nums">{Math.round(zoom * 100 / 1.2)}%</span>
          <button type="button" className="btn-ghost !min-h-9 !px-3" aria-label="Acercar" onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(1)))}>+</button>
          {state.pages > 0 && <span className="ml-2 text-sm text-muted">{state.pages} {state.pages === 1 ? "página" : "páginas"}</span>}
        </div>
        <a href={downloadHref} download={filename} className="btn-primary !min-h-10">DESCARGAR DOCUMENTO PDF</a>
      </div>
      {state.loading && <p role="status" className="py-10 text-center text-sm text-muted">Cargando documento…</p>}
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-hot">{state.error} <a href={downloadHref} className="font-semibold underline">Intenta descargarlo.</a></p>}
      <div ref={host} className="overflow-x-auto" />
    </div>
  );
}

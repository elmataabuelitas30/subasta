"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Menú desplegable para pantallas pequeñas: reúne los enlaces que no caben en la barra. */
export function MobileMenu({ links, signOut }: { links: { href: string; label: string }[]; signOut?: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useEffect(() => { ref.current?.removeAttribute("open"); }, [path]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.removeAttribute("open"); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <details ref={ref} className="relative md:hidden">
      <summary aria-label="Abrir menú" className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink [&::-webkit-details-marker]:hidden">
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </summary>
      <div className="absolute right-0 top-11 z-50 grid w-52 gap-1 rounded-xl border border-line bg-paper p-2 shadow-lg">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-surface">{l.label}</Link>
        ))}
        {signOut && <div className="mt-1 border-t border-line pt-1 sm:hidden">{signOut}</div>}
      </div>
    </details>
  );
}

import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-line bg-surface">
      <div className="container-x flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-muted">
        <span className="font-semibold text-ink">Ingeserve S.A.S</span>
        <nav className="flex flex-wrap gap-5">
          <Link href="/subastas" className="hover:text-brand">Explorar</Link>
          <Link href="/vender" className="hover:text-brand">Vender</Link>
          <Link href="/panel" className="hover:text-brand">Mi panel</Link>
        </nav>
        <span>Las ofertas son vinculantes. Puja con responsabilidad.</span>
      </div>
    </footer>
  );
}

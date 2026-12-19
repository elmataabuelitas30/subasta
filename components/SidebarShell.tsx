"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; exact?: boolean };
export type NavGroup = { label?: string; items: NavItem[] };

export function SidebarShell({ title, subtitle, groups, action, children }: {
  title: string; subtitle?: string; groups: NavGroup[]; action?: { href: string; label: string }; children: React.ReactNode;
}) {
  const path = usePathname();
  const active = (i: NavItem) => (i.exact || i.href === "/panel" || i.href === "/admin" ? path === i.href : path === i.href || path.startsWith(i.href + "/"));
  return (
    <div className="container-x py-8 lg:py-10">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <div className="mb-4 hidden lg:block">
            <p className="text-sm font-semibold">{title}</p>
            {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
          </div>
          {action && <Link href={action.href} className="btn-accent mb-4 hidden w-full lg:inline-flex">{action.label}</Link>}
          <nav aria-label={title} className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:gap-5 lg:overflow-visible lg:px-0">
            {groups.map((g, gi) => (
              <div key={gi} className="flex gap-1 lg:grid">
                {g.label && <p className="mb-1 mt-1 hidden px-3 text-[11px] font-semibold uppercase tracking-wider text-muted lg:block">{g.label}</p>}
                {g.items.map((i) => (
                  <Link key={i.href} href={i.href} aria-current={active(i) ? "page" : undefined}
                    className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${active(i) ? "bg-ink text-paper" : "text-muted hover:bg-surface hover:text-ink"}`}>{i.label}</Link>
                ))}
              </div>
            ))}
          </nav>
          {action && <Link href={action.href} className="btn-accent mt-3 w-full lg:hidden">{action.label}</Link>}
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

export function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

// Iconos de línea simples (trazo), uno por categoría.
const P: Record<string, React.ReactNode> = {
  "maquinaria-pesada": <><path d="M3 18h11M5 18v-3h7v3" /><circle cx="7" cy="18" r="1" /><circle cx="12" cy="18" r="1" /><path d="M12 15V9l4-5 3 2-2 4h-3" /><path d="m17 10 3 6h-3" /></>,
  "vehiculos-carga": <><path d="M2 6h11v10H2zM13 9h4l3 3v4h-7" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="16.5" cy="17.5" r="1.8" /></>,
  "generacion-energia": <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  "equipos-industriales": <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></>,
  "equipos-construccion": <><path d="M3 16h18M5 16a7 7 0 0 1 14 0M12 5v4M3 20h18" /></>,
  "herramientas-taller": <path d="M14.7 6.3a4 4 0 0 0-5 5L3 18l3 3 6.7-6.7a4 4 0 0 0 5-5l-2.5 2.5-2.2-.5-.5-2.2z" />,
  "otros-activos": <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
};

export function CategoryIcon({ slug, className = "h-6 w-6" }: { slug: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {P[slug] ?? P["otros-activos"]}
    </svg>
  );
}

// Comprensión de preguntas del asistente. Es una interpretación por reglas (categoría, marca, precio, «próximas», recomendar, comparar):
// NO es un modelo de lenguaje. Los resultados salen siempre de la base de datos real; si no hay coincidencias, se dice.
const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Las palabras se asocian a las categorías REALES de la plataforma (slugs de la tabla categories).
const CATEGORY_WORDS: Record<string, string[]> = {
  "maquinaria-pesada": ["excavadora", "retroexcavadora", "cargador", "minicargador", "bulldozer", "tractor", "pala", "motoniveladora", "grua", "montacarga", "orugas"],
  "vehiculos-carga": ["camion", "camioneta", "volqueta", "tractomula", "tractocamion", "furgon", "vehiculo", "bus", "remolque"],
  "generacion-energia": ["generador", "planta", "electrica", "kva", "transformador", "energia"],
  "equipos-industriales": ["compresor", "soldadora", "industrial", "bomba", "torno", "prensa"],
  "equipos-construccion": ["compactador", "mezcladora", "andamio", "vibrocompactador", "rodillo", "concreto"],
  "herramientas-taller": ["herramienta", "taladro", "taller", "llave", "elevador"],
};
const STOP = new Set(["busco", "quiero", "muestrame", "muestra", "mostrar", "tienes", "tienen", "hay", "alguna", "algun", "disponible", "disponibles", "subasta", "subastas", "proxima", "proximas", "proximo", "menos", "hasta", "maximo", "millones", "millon", "para", "por", "que", "cual", "cuales", "como", "recomiendame", "recomienda", "recomendar", "sugiere", "sugiereme", "con", "una", "uno", "unos", "unas", "los", "las", "del", "de", "la", "el", "en", "y", "o", "me", "mi", "mis", "sus", "este", "esta", "estos", "estas", "equipo", "equipos", "producto", "productos", "diferencias", "diferencia", "entre", "comparar", "compara", "tipo", "algo", "pesos", "cop", "precio", "valor", "costo", "barato", "baratos", "mas", "mayor", "menor", "debajo", "bajo", "presupuesto", "puedo", "puede", "ver", "dame", "dime", "necesito"]);

export type Intent = {
  category?: string; maxPrice?: number; minPrice?: number; brand?: string;
  upcoming: boolean; reco: boolean; compare: boolean; seller: boolean; terms: string[]; categoryWords: string[];
};

function money(m: RegExpMatchArray | null): number | undefined {
  if (!m) return undefined;
  let n = Number(m[1].replace(/\./g, "").replace(/,/g, "."));
  if (!Number.isFinite(n)) return undefined;
  const unit = (m[2] ?? "").toLowerCase();
  if (/mill/.test(unit)) n *= 1_000_000; else if (/^(mil|k)$/.test(unit)) n *= 1_000;
  return n;
}

export function parseIntent(message: string, knownBrands: string[]): Intent {
  const t = strip(message);
  const max = money(t.match(/(?:menos de|hasta|maximo|por debajo de|bajo|no mas de)\s*\$?\s*([\d.,]+)\s*(millones|millon|mil|k)?/));
  const min = money(t.match(/(?:mas de|desde|minimo|por encima de)\s*\$?\s*([\d.,]+)\s*(millones|millon|mil|k)?/));
  const words = t.replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  let category: string | undefined; const categoryWords: string[] = [];
  for (const [slug, list] of Object.entries(CATEGORY_WORDS)) for (const w of words) if (list.some((x) => w === x || w === x + "s" || w === x + "es")) { category ??= slug; categoryWords.push(w); }
  const brand = knownBrands.find((b) => b.length >= 3 && t.includes(strip(b)));
  // Singular aproximado («excavadoras» → «excavadora», «camiones» → «camion») para que la búsqueda coincida con el texto de las fichas.
  const stem = (w: string) => (/[^aeiou]es$/.test(w) && w.length > 5 ? w.slice(0, -2) : /s$/.test(w) && w.length > 4 ? w.slice(0, -1) : w);
  const terms = words.filter((w) => w.length >= 4 && !STOP.has(w) && !/^\d+$/.test(w) && !(brand && strip(brand).split(/\s+/).includes(w))).map(stem);
  return {
    category, maxPrice: max, minPrice: min, brand,
    upcoming: /proxim|programad|pronto empiez|van a empezar/.test(t),
    reco: /recomiend|recomienda|sugier|sugiere|para mi|me convien/.test(t),
    compare: /diferenc|compar/.test(t),
    seller: /vender|publicar|mis ventas|mi publicacion|mis publicaciones|descripcion tecnica|redactar/.test(t),
    terms, categoryWords,
  };
}

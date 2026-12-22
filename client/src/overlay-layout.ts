export type OverlayLayoutKey = "brand" | "hero" | "question" | "card" | "response" | "ticker" | "fanTicker" | "footer";

export type OverlayLayoutItem = {
  label: string;
  visible: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  rotation: number;
  tone: number;
};

export type OverlayLayout = Record<OverlayLayoutKey, OverlayLayoutItem>;

export const overlayLayoutStorageKey = "lirien-overlay-layout-v1";

export const defaultOverlayLayout: OverlayLayout = {
  brand: { label: "Logo y encabezado", visible: true, x: 5, y: 2, width: 90, height: 8, opacity: 1, rotation: 0, tone: 0 },
  hero: { label: "Holograma de LIRIEN", visible: true, x: 5, y: 9, width: 90, height: 45, opacity: 1, rotation: 0, tone: 0 },
  question: { label: "Pregunta", visible: true, x: 54, y: 29, width: 41, height: 6, opacity: 1, rotation: 0, tone: 0 },
  card: { label: "Carta", visible: true, x: 68, y: 36, width: 22, height: 16, opacity: 1, rotation: 0, tone: 0 },
  response: { label: "Respuesta", visible: true, x: 54, y: 53, width: 42, height: 15, opacity: 1, rotation: 0, tone: 0 },
  ticker: { label: "Ticker de eventos", visible: true, x: 5, y: 36.5, width: 90, height: 3.2, opacity: 1, rotation: 0, tone: 0 },
  fanTicker: { label: "Ticker Fan Club", visible: true, x: 5, y: 40, width: 90, height: 3.2, opacity: 1, rotation: 0, tone: 0 },
  footer: { label: "Cuaderno y fila", visible: true, x: 54, y: 70, width: 42, height: 20, opacity: 1, rotation: 0, tone: 0 },
};

export function readOverlayLayout(): OverlayLayout {
  if (typeof window === "undefined") return defaultOverlayLayout;
  try {
    const saved = JSON.parse(window.localStorage.getItem(overlayLayoutStorageKey) || "null") as Partial<OverlayLayout> | null;
    if (!saved) return defaultOverlayLayout;
    return Object.fromEntries(Object.entries(defaultOverlayLayout).map(([key, item]) => [key, { ...item, ...(saved[key as OverlayLayoutKey] || {}) }])) as OverlayLayout;
  } catch {
    return defaultOverlayLayout;
  }
}

export function saveOverlayLayout(layout: OverlayLayout) {
  if (typeof window !== "undefined") window.localStorage.setItem(overlayLayoutStorageKey, JSON.stringify(layout));
}

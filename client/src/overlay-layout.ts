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
  scale: number;
  animationEnabled: boolean;
  animationSpeed: number;
  textAlign: "left" | "center" | "right";
  fontSize: number;
};

export type OverlayLayout = Record<OverlayLayoutKey, OverlayLayoutItem>;

export const overlayLayoutStorageKey = "lirien-overlay-layout-v2";

const item = (label: string, x: number, y: number, width: number, height: number): OverlayLayoutItem => ({
  label,
  visible: true,
  x,
  y,
  width,
  height,
  opacity: 1,
  rotation: 0,
  tone: 0,
  scale: 1,
  animationEnabled: true,
  animationSpeed: 1,
  textAlign: "center",
  fontSize: 100,
});

export const defaultOverlayLayout: OverlayLayout = {
  brand: item("Logo y encabezado", 5, 2, 90, 8),
  hero: item("Holograma de LIRIEN", 5, 9, 90, 45),
  question: item("Pregunta", 54, 29, 41, 6),
  card: item("Carta", 68, 36, 22, 16),
  response: item("Respuesta", 54, 53, 42, 15),
  ticker: item("Ticker de eventos", 5, 36.5, 90, 3.2),
  fanTicker: item("Ticker Fan Club", 5, 40, 90, 3.2),
  footer: item("Cuaderno y fila", 54, 70, 42, 20),
};

export function mergeOverlayLayout(saved: unknown): OverlayLayout {
  const record = saved && typeof saved === "object" ? saved as Record<string, unknown> : {};
  return Object.fromEntries(Object.entries(defaultOverlayLayout).map(([key, value]) => [
    key,
    { ...value, ...(record[key] && typeof record[key] === "object" ? record[key] : {}) },
  ])) as OverlayLayout;
}

export function readOverlayLayout(): OverlayLayout {
  if (typeof window === "undefined") return defaultOverlayLayout;
  try {
    const saved = JSON.parse(window.localStorage.getItem(overlayLayoutStorageKey) || "null");
    return saved ? mergeOverlayLayout(saved) : defaultOverlayLayout;
  } catch {
    return defaultOverlayLayout;
  }
}

export function saveOverlayLayout(layout: OverlayLayout) {
  if (typeof window !== "undefined") window.localStorage.setItem(overlayLayoutStorageKey, JSON.stringify(layout));
}

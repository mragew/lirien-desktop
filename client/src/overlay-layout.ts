export type OverlayLayoutKey = "brand" | "hero" | "question" | "card" | "response" | "ticker" | "fanTicker" | "footer";

type NumericLimit = { min: number; max: number };
export type OverlayLayoutLimits = {
  x: NumericLimit;
  y: NumericLimit;
  width: NumericLimit;
  height: NumericLimit;
  opacity: NumericLimit;
  rotation: NumericLimit;
  scale: NumericLimit;
  fontSize: NumericLimit;
  lineHeight: NumericLimit;
  animationSpeed: NumericLimit;
  backgroundOpacity: NumericLimit;
};

export type OverlayLayoutItem = {
  label: string;
  visible: boolean;
  active: boolean;
  locked: boolean;
  critical: boolean;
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
  verticalAlign: "top" | "center" | "bottom";
  fontSize: number;
  lineHeight: number;
  background: "transparent" | "panel" | "violet" | "cyan";
  backgroundOpacity: number;
  limits: OverlayLayoutLimits;
};

export type OverlayLayout = Record<OverlayLayoutKey, OverlayLayoutItem>;
export const overlayLayoutStorageKey = "lirien-overlay-layout-v4";

const commonLimits: OverlayLayoutLimits = {
  x: { min: 0, max: 94 },
  y: { min: 0, max: 94 },
  width: { min: 4, max: 95 },
  height: { min: 2, max: 50 },
  opacity: { min: 0, max: 1 },
  rotation: { min: -12, max: 12 },
  scale: { min: 0.25, max: 2 },
  fontSize: { min: 70, max: 220 },
  lineHeight: { min: 0.9, max: 1.8 },
  animationSpeed: { min: 0.25, max: 3 },
  backgroundOpacity: { min: 0, max: 1 },
};

const limitsFor = (key: OverlayLayoutKey): OverlayLayoutLimits => {
  const limits = structuredClone(commonLimits);
  if (key === "brand") { limits.width = { min: 60, max: 95 }; limits.height = { min: 5, max: 14 }; limits.fontSize = { min: 90, max: 130 }; }
  if (key === "hero") { limits.width = { min: 24, max: 85 }; limits.height = { min: 15, max: 55 }; }
  if (key === "question") { limits.height = { min: 4, max: 14 }; limits.fontSize = { min: 85, max: 180 }; }
  if (key === "card") { limits.width = { min: 60, max: 95 }; limits.height = { min: 12, max: 30 }; }
  if (key === "response") { limits.height = { min: 10, max: 28 }; limits.fontSize = { min: 85, max: 180 }; }
  if (key === "ticker" || key === "fanTicker") { limits.height = { min: 2, max: key === "fanTicker" ? 12 : 8 }; limits.fontSize = { min: 80, max: 150 }; }
  if (key === "footer") { limits.height = { min: 8, max: 30 }; }
  return limits;
};

const item = (key: OverlayLayoutKey, label: string, x: number, y: number, width: number, height: number, options: Partial<OverlayLayoutItem> = {}): OverlayLayoutItem => ({
  label,
  visible: true,
  active: true,
  locked: false,
  critical: false,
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
  verticalAlign: "center",
  fontSize: 100,
  lineHeight: 1.35,
  background: "transparent",
  backgroundOpacity: 0.9,
  limits: limitsFor(key),
  ...options,
});

export const defaultOverlayLayout: OverlayLayout = {
  brand: item("brand", "Logo y encabezado", 2.1, 6.8, 93.8, 8.1, { locked: true, critical: true, fontSize: 105, lineHeight: 1.1, background: "panel" }),
  hero: item("hero", "Holograma de LIRIEN", 5.5, 16.7, 34, 21.4, { locked: true, critical: true }),
  question: item("question", "Usuario y preguntas", 40.8, 17.6, 34, 8.6, { fontSize: 115, lineHeight: 1.15, background: "panel", textAlign: "left" }),
  card: item("card", "Tres cartas horizontales", 9.3, 39.3, 62.2, 17.9, { fontSize: 115, lineHeight: 1.1, background: "transparent" }),
  response: item("response", "Respuesta LIRIEN", 40.8, 27.3, 34, 10, { fontSize: 125, lineHeight: 1.4, background: "panel", textAlign: "left" }),
  ticker: item("ticker", "Actividad reciente", 0, 70.6, 100, 3.2, { fontSize: 105, lineHeight: 1.1, background: "panel" }),
  fanTicker: item("fanTicker", "Próximas consultas", 0, 74.3, 100, 8.9, { fontSize: 105, lineHeight: 1.1, background: "panel" }),
  footer: item("footer", "Regalos y reglas", 43.3, 58.6, 31.7, 10.5, { fontSize: 105, lineHeight: 1.25, background: "panel", textAlign: "right" }),
};

const previousDefaultGeometry: Partial<Record<OverlayLayoutKey, Pick<OverlayLayoutItem, "x" | "y" | "width" | "height">>> = {
  brand: { x: 5, y: 2, width: 90, height: 8 },
  hero: { x: 5, y: 9, width: 90, height: 45 },
  question: { x: 54, y: 29, width: 41, height: 6 },
  card: { x: 68, y: 36, width: 22, height: 16 },
  response: { x: 54, y: 53, width: 42, height: 15 },
  ticker: { x: 5, y: 36.5, width: 90, height: 3.2 },
  fanTicker: { x: 5, y: 40, width: 90, height: 3.2 },
  footer: { x: 54, y: 70, width: 42, height: 20 },
};

export const OVERLAY_CANVAS_WIDTH = 1080;
export const OVERLAY_CANVAS_HEIGHT = 1920;

export function fitOverlayCanvas(containerWidth: number, containerHeight: number) {
  const width = Math.max(0, Number.isFinite(containerWidth) ? containerWidth : 0);
  const height = Math.max(0, Number.isFinite(containerHeight) ? containerHeight : 0);
  const scale = Math.min(width / OVERLAY_CANVAS_WIDTH, height / OVERLAY_CANVAS_HEIGHT);
  return { width: OVERLAY_CANVAS_WIDTH * scale, height: OVERLAY_CANVAS_HEIGHT * scale, scale };
}

const clamp = (value: unknown, limits: NumericLimit, fallback: number) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(limits.min, Math.min(limits.max, numeric)) : fallback;
};

export function normalizeOverlayLayoutItem(key: OverlayLayoutKey, saved: unknown): OverlayLayoutItem {
  const base = defaultOverlayLayout[key];
  const source = saved && typeof saved === "object" ? saved as Partial<OverlayLayoutItem> : {};
  const limits = base.limits;
  const previous = previousDefaultGeometry[key];
  const isPreviousDefault = Boolean(previous && (["x", "y", "width", "height"] as const).every((field) => Number(source[field]) === previous[field]));
  return {
    ...base,
    ...source,
    limits,
    x: isPreviousDefault ? base.x : clamp(source.x, limits.x, base.x),
    y: isPreviousDefault ? base.y : clamp(source.y, limits.y, base.y),
    width: isPreviousDefault ? base.width : clamp(source.width, limits.width, base.width),
    height: isPreviousDefault ? base.height : clamp(source.height, limits.height, base.height),
    opacity: clamp(source.opacity, limits.opacity, base.opacity),
    rotation: clamp(source.rotation, limits.rotation, base.rotation),
    scale: clamp(source.scale, limits.scale, base.scale),
    fontSize: clamp(source.fontSize, limits.fontSize, base.fontSize),
    lineHeight: clamp(source.lineHeight, limits.lineHeight, base.lineHeight),
    animationSpeed: clamp(source.animationSpeed, limits.animationSpeed, base.animationSpeed),
    backgroundOpacity: clamp(source.backgroundOpacity, limits.backgroundOpacity, base.backgroundOpacity),
    locked: base.critical ? true : source.locked ?? base.locked,
    critical: base.critical,
  };
}

export function mergeOverlayLayout(saved: unknown): OverlayLayout {
  const record = saved && typeof saved === "object" ? saved as Record<string, unknown> : {};
  return Object.fromEntries(Object.keys(defaultOverlayLayout).map((key) => [key, normalizeOverlayLayoutItem(key as OverlayLayoutKey, record[key])])) as OverlayLayout;
}

export function readOverlayLayout(): OverlayLayout {
  if (typeof window === "undefined") return defaultOverlayLayout;
  try {
    const saved = JSON.parse(window.localStorage.getItem(overlayLayoutStorageKey) || "null");
    return saved ? mergeOverlayLayout(saved) : defaultOverlayLayout;
  } catch { return defaultOverlayLayout; }
}

export function saveOverlayLayout(layout: OverlayLayout) {
  if (typeof window !== "undefined") window.localStorage.setItem(overlayLayoutStorageKey, JSON.stringify(mergeOverlayLayout(layout)));
}

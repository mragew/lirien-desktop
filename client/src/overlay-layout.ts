export type OverlayLayoutKey = "brand" | "hero" | "question" | "response" | "cardOne" | "cardTwo" | "cardThree" | "giftRules" | "lastEvent" | "queue";

type NumericLimit = { min: number; max: number };
export type OverlayLayoutLimits = {
  x: NumericLimit; y: NumericLimit; width: NumericLimit; height: NumericLimit;
  opacity: NumericLimit; rotation: NumericLimit; scale: NumericLimit;
  fontSize: NumericLimit; fontWeight: NumericLimit; letterSpacing: NumericLimit; lineHeight: NumericLimit; animationSpeed: NumericLimit; backgroundOpacity: NumericLimit;
};
export type OverlayLayoutItem = {
  label: string; visible: boolean; active: boolean; locked: boolean; critical: boolean;
  x: number; y: number; width: number; height: number; opacity: number; rotation: number; tone: number; scale: number;
  animationEnabled: boolean; animationSpeed: number; textAlign: "left" | "center" | "right";
  verticalAlign: "top" | "center" | "bottom"; fontSize: number; fontWeight: number; letterSpacing: number; lineHeight: number;
  fontFamily: "Inter" | "Georgia" | "system"; textColor: string;
  background: "transparent" | "panel" | "violet" | "cyan"; backgroundOpacity: number; limits: OverlayLayoutLimits;
};
export type OverlayLayout = Record<OverlayLayoutKey, OverlayLayoutItem>;
export const overlayLayoutStorageKey = "lirien-overlay-layout-v5";

const commonLimits: OverlayLayoutLimits = {
  x: { min: 0, max: 94 }, y: { min: 0, max: 94 }, width: { min: 4, max: 95 }, height: { min: 2, max: 50 },
  opacity: { min: 0, max: 1 }, rotation: { min: -12, max: 12 }, scale: { min: 0.25, max: 2 },
  fontSize: { min: 80, max: 240 }, fontWeight: { min: 300, max: 900 }, letterSpacing: { min: -0.08, max: 0.3 }, lineHeight: { min: 0.9, max: 1.8 }, animationSpeed: { min: 0.25, max: 3 }, backgroundOpacity: { min: 0, max: 1 },
};
const limitsFor = (key: OverlayLayoutKey): OverlayLayoutLimits => {
  const limits = structuredClone(commonLimits);
  if (key === "brand") { limits.width = { min: 70, max: 97 }; limits.height = { min: 5, max: 14 }; limits.fontSize = { min: 95, max: 150 }; }
  if (key === "hero") { limits.width = { min: 25, max: 50 }; limits.height = { min: 20, max: 38 }; }
  if (key === "question") { limits.width = { min: 35, max: 48 }; limits.height = { min: 8, max: 18 }; limits.fontSize = { min: 95, max: 220 }; }
  if (key === "response") { limits.width = { min: 35, max: 48 }; limits.height = { min: 10, max: 24 }; limits.fontSize = { min: 95, max: 220 }; }
  if (key === "cardOne" || key === "cardTwo" || key === "cardThree") { limits.width = { min: 18, max: 31 }; limits.height = { min: 16, max: 28 }; limits.fontSize = { min: 95, max: 210 }; }
  if (key === "giftRules") { limits.width = { min: 30, max: 48 }; limits.height = { min: 7, max: 15 }; }
  if (key === "lastEvent") { limits.height = { min: 3, max: 8 }; }
  if (key === "queue") { limits.height = { min: 5, max: 12 }; }
  return limits;
};
const item = (key: OverlayLayoutKey, label: string, x: number, y: number, width: number, height: number, options: Partial<OverlayLayoutItem> = {}): OverlayLayoutItem => ({
  label, visible: true, active: true, locked: false, critical: false, x, y, width, height, opacity: 1, rotation: 0, tone: 0, scale: 1,
  animationEnabled: true, animationSpeed: 1, textAlign: "center", verticalAlign: "center", fontSize: 100, fontWeight: 600, letterSpacing: 0, lineHeight: 1.35,
  fontFamily: "Inter", textColor: "#f7efff", background: "panel", backgroundOpacity: 0.9, limits: limitsFor(key), ...options,
});
export const defaultOverlayLayout: OverlayLayout = {
  brand: item("brand", "Título y logo", 3, 3, 94, 8, { locked: true, critical: true, fontSize: 115, lineHeight: 1.1 }),
  hero: item("hero", "Holograma sin textos", 5, 12, 43, 29, { locked: true, critical: true, background: "transparent" }),
  question: item("question", "Usuario y pregunta", 51, 12, 44, 12, { fontSize: 125, lineHeight: 1.15 }),
  response: item("response", "Respuesta LIRIEN / IA", 51, 26, 44, 15, { fontSize: 125, lineHeight: 1.35 }),
  cardOne: item("cardOne", "Carta 1", 8, 43, 25, 22, { fontSize: 110, lineHeight: 1.1 }),
  cardTwo: item("cardTwo", "Carta 2", 37, 43, 25, 22, { fontSize: 110, lineHeight: 1.1 }),
  cardThree: item("cardThree", "Carta 3", 66, 43, 25, 22, { fontSize: 110, lineHeight: 1.1 }),
  giftRules: item("giftRules", "Reglas de regalos", 52, 67, 40, 10, { fontSize: 100, lineHeight: 1.25 }),
  lastEvent: item("lastEvent", "Último seguidor / regalo", 3, 81, 94, 5, { fontSize: 110, lineHeight: 1.1 }),
  queue: item("queue", "Próximas consultas", 3, 87, 94, 9, { fontSize: 105, lineHeight: 1.2 }),
};
const clamp = (value: unknown, limits: NumericLimit, fallback: number) => { const numeric = Number(value); return Number.isFinite(numeric) ? Math.max(limits.min, Math.min(limits.max, numeric)) : fallback; };
export function normalizeOverlayLayoutItem(key: OverlayLayoutKey, saved: unknown): OverlayLayoutItem {
  const base = defaultOverlayLayout[key]; const source = saved && typeof saved === "object" ? saved as Partial<OverlayLayoutItem> : {}; const limits = base.limits;
  return { ...base, ...source, limits, x: clamp(source.x, limits.x, base.x), y: clamp(source.y, limits.y, base.y), width: clamp(source.width, limits.width, base.width), height: clamp(source.height, limits.height, base.height), opacity: clamp(source.opacity, limits.opacity, base.opacity), rotation: clamp(source.rotation, limits.rotation, base.rotation), scale: clamp(source.scale, limits.scale, base.scale), fontSize: clamp(source.fontSize, limits.fontSize, base.fontSize), fontWeight: clamp(source.fontWeight, limits.fontWeight, base.fontWeight), letterSpacing: clamp(source.letterSpacing, limits.letterSpacing, base.letterSpacing), lineHeight: clamp(source.lineHeight, limits.lineHeight, base.lineHeight), animationSpeed: clamp(source.animationSpeed, limits.animationSpeed, base.animationSpeed), backgroundOpacity: clamp(source.backgroundOpacity, limits.backgroundOpacity, base.backgroundOpacity), locked: base.critical ? true : source.locked ?? base.locked, critical: base.critical };
}
function migrateLegacy(record: Record<string, unknown>) {
  const migrated = { ...record };
  if (migrated.card && !migrated.cardOne) { migrated.cardOne = migrated.card; migrated.cardTwo = migrated.card; migrated.cardThree = migrated.card; }
  if (migrated.footer && !migrated.giftRules) migrated.giftRules = migrated.footer;
  if (migrated.ticker && !migrated.lastEvent) migrated.lastEvent = migrated.ticker;
  if (migrated.fanTicker && !migrated.queue) migrated.queue = migrated.fanTicker;
  return migrated;
}
export function mergeOverlayLayout(saved: unknown): OverlayLayout {
  const record = migrateLegacy(saved && typeof saved === "object" ? saved as Record<string, unknown> : {});
  return Object.fromEntries(Object.keys(defaultOverlayLayout).map((key) => [key, normalizeOverlayLayoutItem(key as OverlayLayoutKey, record[key])])) as OverlayLayout;
}
export function readOverlayLayout(): OverlayLayout {
  if (typeof window === "undefined") return defaultOverlayLayout;
  try { const saved = JSON.parse(window.localStorage.getItem(overlayLayoutStorageKey) || "null"); return saved ? mergeOverlayLayout(saved) : defaultOverlayLayout; } catch { return defaultOverlayLayout; }
}
export function saveOverlayLayout(layout: OverlayLayout) { if (typeof window !== "undefined") window.localStorage.setItem(overlayLayoutStorageKey, JSON.stringify(mergeOverlayLayout(layout))); }

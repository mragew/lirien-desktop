import { describe, expect, it } from "vitest";
import { defaultOverlayLayout, fitOverlayCanvas, mergeOverlayLayout, normalizeOverlayLayoutItem } from "./overlay-layout";

describe("overlay layout", () => {
  it("completa layouts antiguos con propiedades nuevas", () => {
    const layout = mergeOverlayLayout({ question: { x: 999, fontSize: 40 } });
    expect(layout.question.verticalAlign).toBe("center");
    expect(layout.question.lineHeight).toBe(1.15);
    expect(layout.question.background).toBe("panel");
    expect(layout.question.x).toBe(layout.question.limits.x.max);
    expect(layout.question.fontSize).toBe(layout.question.limits.fontSize.min);
  });

  it("mantiene la identidad crítica bloqueada", () => {
    const layout = mergeOverlayLayout({ brand: { locked: false, critical: false, visible: false } });
    expect(layout.brand.critical).toBe(true);
    expect(layout.brand.locked).toBe(true);
    expect(layout.brand.visible).toBe(false);
  });

  it("limita tamaño, posición, escala y opacidad por elemento", () => {
    const item = normalizeOverlayLayoutItem("card", { width: 100, height: -2, scale: 9, opacity: -1, backgroundOpacity: 4 });
    expect(item.width).toBe(defaultOverlayLayout.card.limits.width.max);
    expect(item.height).toBe(defaultOverlayLayout.card.limits.height.min);
    expect(item.scale).toBe(defaultOverlayLayout.card.limits.scale.max);
    expect(item.opacity).toBe(defaultOverlayLayout.card.limits.opacity.min);
    expect(item.backgroundOpacity).toBe(defaultOverlayLayout.card.limits.backgroundOpacity.max);
  });

  it("mantiene los seis módulos de la referencia dentro de una escena vertical", () => {
    expect(defaultOverlayLayout.brand.y).toBeCloseTo(6.8);
    expect(defaultOverlayLayout.hero).toMatchObject({ x: 5.5, y: 16.7, width: 34, height: 21.4 });
    expect(defaultOverlayLayout.hero.x).toBeLessThan(defaultOverlayLayout.question.x);
    expect(defaultOverlayLayout.question).toMatchObject({ x: 40.8, y: 17.6, width: 34, height: 8.6 });
    expect(defaultOverlayLayout.question.y).toBeLessThan(defaultOverlayLayout.response.y);
    expect(defaultOverlayLayout.response.y + defaultOverlayLayout.response.height).toBeLessThan(defaultOverlayLayout.card.y);
    expect(defaultOverlayLayout.card).toMatchObject({ x: 9.3, y: 39.3, width: 62.2, height: 17.9 });
    expect(defaultOverlayLayout.footer.x).toBeGreaterThan(40);
    expect(defaultOverlayLayout.card.y + defaultOverlayLayout.card.height).toBeLessThan(defaultOverlayLayout.footer.y);
    expect(defaultOverlayLayout.footer.y + defaultOverlayLayout.footer.height).toBeLessThan(defaultOverlayLayout.ticker.y);
    expect(defaultOverlayLayout.fanTicker.y).toBeGreaterThan(defaultOverlayLayout.ticker.y);
    expect(defaultOverlayLayout.fanTicker.y + defaultOverlayLayout.fanTicker.height).toBeLessThan(90);
    expect(defaultOverlayLayout.ticker.width).toBe(100);
    expect(defaultOverlayLayout.fanTicker.width).toBe(100);
  });

  it("escala el lienzo completo con contain en 1080×1920 y 1920×1080", () => {
    expect(fitOverlayCanvas(1080, 1920)).toEqual({ width: 1080, height: 1920, scale: 1 });
    const landscape = fitOverlayCanvas(1920, 1080);
    expect(landscape.width).toBeCloseTo(607.5);
    expect(landscape.height).toBeCloseTo(1080);
    expect(landscape.width / landscape.height).toBeCloseTo(9 / 16);
    expect(fitOverlayCanvas(500, 1000).width).toBe(500);
  });

  it("mueve solo defaults heredados a la composición aprobada y conserva geometría personalizada", () => {
    const migrated = mergeOverlayLayout({
      hero: { x: 5, y: 9, width: 90, height: 45 },
      card: { x: 68, y: 36, width: 22, height: 16 },
      question: { x: 60, y: 27, width: 30, height: 8 },
    });
    expect(migrated.hero).toMatchObject({ x: defaultOverlayLayout.hero.x, y: defaultOverlayLayout.hero.y, width: defaultOverlayLayout.hero.width, height: defaultOverlayLayout.hero.height });
    expect(migrated.card).toMatchObject({ x: defaultOverlayLayout.card.x, y: defaultOverlayLayout.card.y, width: defaultOverlayLayout.card.width, height: defaultOverlayLayout.card.height });
    expect(migrated.question).toMatchObject({ x: 60, y: 27, width: 30, height: 8 });
  });
});

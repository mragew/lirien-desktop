import { describe, expect, it } from "vitest";
import { defaultOverlayLayout, mergeOverlayLayout, normalizeOverlayLayoutItem } from "./overlay-layout";

describe("overlay layout", () => {
  it("migra layouts antiguos y conserva las propiedades nuevas", () => {
    const layout = mergeOverlayLayout({ question: { x: 999, fontSize: 40 }, card: { width: 20 } });
    expect(layout.question.verticalAlign).toBe("center");
    expect(layout.question.x).toBe(layout.question.limits.x.max);
    expect(layout.question.fontSize).toBe(layout.question.limits.fontSize.min);
    expect(layout.cardOne.width).toBe(20);
    expect(layout.cardTwo.width).toBe(20);
    expect(layout.cardThree.width).toBe(20);
  });

  it("mantiene la identidad crítica bloqueada y el holograma limpio", () => {
    const layout = mergeOverlayLayout({ hero: { locked: false, critical: false, visible: false } });
    expect(layout.hero.critical).toBe(true);
    expect(layout.hero.locked).toBe(true);
    expect(layout.hero.visible).toBe(false);
    expect(layout.hero.label).toContain("sin textos");
  });

  it("define la distribución vertical de referencia", () => {
    expect(defaultOverlayLayout.hero.x).toBe(5);
    expect(defaultOverlayLayout.question.x).toBe(51);
    expect(defaultOverlayLayout.cardOne.y).toBe(defaultOverlayLayout.cardTwo.y);
    expect(defaultOverlayLayout.cardTwo.y).toBe(defaultOverlayLayout.cardThree.y);
    expect(defaultOverlayLayout.lastEvent.y).toBeGreaterThan(defaultOverlayLayout.giftRules.y);
    expect(defaultOverlayLayout.queue.y).toBeGreaterThan(defaultOverlayLayout.lastEvent.y);
  });

  it("limita tamaño, posición, escala y opacidad por elemento", () => {
    const item = normalizeOverlayLayoutItem("cardOne", { width: 100, height: -2, scale: 9, opacity: -1, backgroundOpacity: 4 });
    expect(item.width).toBe(defaultOverlayLayout.cardOne.limits.width.max);
    expect(item.height).toBe(defaultOverlayLayout.cardOne.limits.height.min);
    expect(item.scale).toBe(defaultOverlayLayout.cardOne.limits.scale.max);
    expect(item.opacity).toBe(defaultOverlayLayout.cardOne.limits.opacity.min);
    expect(item.backgroundOpacity).toBe(defaultOverlayLayout.cardOne.limits.backgroundOpacity.max);
  });

  it("conserva propiedades visuales WYSIWYG nuevas al migrar un layout", () => {
    const layout = mergeOverlayLayout({ response: { fontFamily: "Georgia", textColor: "#8ce8ff", fontWeight: 800, letterSpacing: 0.12 } });
    expect(layout.response.fontFamily).toBe("Georgia");
    expect(layout.response.textColor).toBe("#8ce8ff");
    expect(layout.response.fontWeight).toBe(800);
    expect(layout.response.letterSpacing).toBe(0.12);
    expect(layout.cardOne.fontFamily).toBe("Inter");
    expect(layout.cardOne.textColor).toBe("#f7efff");
  });

  it("limita peso y espaciado para impedir tipografía ilegible", () => {
    const item = normalizeOverlayLayoutItem("response", { fontWeight: 1200, letterSpacing: -1 });
    expect(item.fontWeight).toBe(item.limits.fontWeight.max);
    expect(item.letterSpacing).toBe(item.limits.letterSpacing.min);
  });
});

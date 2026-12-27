import { describe, expect, it } from "vitest";
import { defaultOverlayLayout, firstEditableOverlayKey, isOverlayLayoutApplySuccess, mergeOverlayLayout, normalizeOverlayLayoutItem } from "./overlay-layout";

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

  it("abre el editor en el primer elemento editable y no en el holograma bloqueado", () => {
    const selected = firstEditableOverlayKey();
    expect(selected).toBe("question");
    expect(defaultOverlayLayout[selected].locked).toBe(false);
  });

  it("solo acepta como aplicado un layout confirmado por IPC con respuesta válida", () => {
    expect(isOverlayLayoutApplySuccess({ ok: true, layout: { question: { x: 40 } } })).toBe(true);
    expect(isOverlayLayoutApplySuccess(undefined)).toBe(false);
    expect(isOverlayLayoutApplySuccess({ ok: false, layout: { question: { x: 40 } } })).toBe(false);
    expect(isOverlayLayoutApplySuccess({ ok: true })).toBe(false);
  });
});

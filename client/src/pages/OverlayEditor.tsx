import { useEffect, useMemo, useState } from "react";
import { Check, Eye, EyeOff, RotateCcw, Redo2, Save, Sparkles, Undo2 } from "lucide-react";
import Overlay from "./Overlay";
import { initialMaraOverlayState } from "../mara-state";
import { defaultOverlayLayout, type OverlayLayout, type OverlayLayoutKey, saveOverlayLayout } from "../overlay-layout";

const keys: OverlayLayoutKey[] = ["brand", "hero", "question", "card", "response", "ticker", "fanTicker", "footer"];

function clone(layout: OverlayLayout): OverlayLayout {
  return JSON.parse(JSON.stringify(layout)) as OverlayLayout;
}

export default function OverlayEditor() {
  const [layout, setLayout] = useState<OverlayLayout>(clone(defaultOverlayLayout));
  const [history, setHistory] = useState<OverlayLayout[]>([]);
  const [future, setFuture] = useState<OverlayLayout[]>([]);
  const [selected, setSelected] = useState<OverlayLayoutKey>("hero");
  const [applied, setApplied] = useState(false);
  const item = layout[selected];
  useEffect(() => { window.maraDesktop?.getOverlayLayout?.().then((saved) => { if (saved && typeof saved === "object") setLayout((current) => Object.fromEntries(Object.entries(defaultOverlayLayout).map(([key, value]) => [key, { ...value, ...((saved as Record<string, unknown>)[key] as object || {}) }])) as OverlayLayout); }); }, []);

  const update = (field: keyof typeof item, value: number | boolean) => {
    setHistory((previous) => [...previous.slice(-19), clone(layout)]);
    setFuture([]);
    setLayout((previous) => ({ ...previous, [selected]: { ...previous[selected], [field]: value } }));
    setApplied(false);
  };
  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setFuture((current) => [clone(layout), ...current]);
    setLayout(previous);
    setHistory((current) => current.slice(0, -1));
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    setHistory((current) => [...current, clone(layout)]);
    setLayout(next);
    setFuture((current) => current.slice(1));
  };
  const resetSelected = () => {
    setHistory((previous) => [...previous.slice(-19), clone(layout)]);
    setFuture([]);
    setLayout((previous) => ({ ...previous, [selected]: { ...defaultOverlayLayout[selected] } }));
    setApplied(false);
  };
  const apply = async () => { saveOverlayLayout(layout); await window.maraDesktop?.setOverlayLayout?.(layout); setApplied(true); };
  const editorState = useMemo(() => ({ ...initialMaraOverlayState, activeEvent: "EDITOR DEL OVERLAY", readingTitle: "PREVISUALIZACIÓN", readingText: "Los ajustes del editor se aplican únicamente a la composición visual del overlay.", timestamp: Date.now() }), []);

  return <main className="overlay-editor-page">
    <header className="editor-header">
      <div><span className="eyebrow">LIRIEN DESKTOP · 1.0.4</span><h1>Editor del overlay</h1><p>Ajusta la composición sin editar código ni reconstruir el EXE.</p></div>
      <div className="editor-header-status"><span className="editor-status-dot" /> {applied ? "CAMBIOS APLICADOS" : "CAMBIOS LOCALES"}</div>
    </header>
    <div className="editor-notice"><Sparkles size={15} /> Los cambios se guardan localmente en este equipo y afectan la vista previa del overlay. Puedes restaurar cada elemento cuando quieras.</div>
    <div className="editor-layout">
      <aside className="editor-sidebar">
        <div className="editor-panel-title"><div><span className="eyebrow">EDITOR DEL OVERLAY</span><h2>Elementos</h2></div><Eye size={17} /></div>
        <div className="editor-element-list">{keys.map((key) => <button key={key} className={`editor-element-row ${selected === key ? "selected" : ""}`} onClick={() => setSelected(key)}><span>{layout[key].visible ? <Eye size={13} /> : <EyeOff size={13} />}</span><b>{layout[key].label}</b><small>{layout[key].visible ? "visible" : "oculto"}</small></button>)}</div>
        <div className="editor-divider" />
        <div className="editor-panel-title compact"><div><span className="eyebrow">PROPIEDADES</span><h2>{item.label}</h2></div><button className="editor-icon-button" onClick={resetSelected} title="Restaurar elemento"><RotateCcw size={14} /></button></div>
        <label className="editor-toggle"><span>Mostrar elemento</span><input type="checkbox" checked={item.visible} onChange={(event) => update("visible", event.target.checked)} /></label>
        <div className="editor-fields">{(["x", "y", "width", "height"] as const).map((field) => <label key={field}><span>{field === "x" ? "POSICIÓN X" : field === "y" ? "POSICIÓN Y" : field === "width" ? "ANCHO" : "ALTO"}<b>{item[field]}%</b></span><input type="range" min="0" max="100" step="0.1" value={item[field]} onChange={(event) => update(field, Number(event.target.value))} /></label>)}
          <label><span>ROTACIÓN <b>{item.rotation}°</b></span><input type="range" min="-12" max="12" step="1" value={item.rotation} onChange={(event) => update("rotation", Number(event.target.value))} /></label>
          <label><span>OPACIDAD <b>{Math.round(item.opacity * 100)}%</b></span><input type="range" min="0" max="1" step="0.01" value={item.opacity} onChange={(event) => update("opacity", Number(event.target.value))} /></label>
          <label><span>TONO <b>{item.tone}°</b></span><input type="range" min="-90" max="90" step="1" value={item.tone} onChange={(event) => update("tone", Number(event.target.value))} /></label>
        </div>
        <div className="editor-actions"><button onClick={undo} disabled={!history.length}><Undo2 size={14} /> DESHACER</button><button onClick={redo} disabled={!future.length}><Redo2 size={14} /> REHACER</button></div>
        <button className="editor-apply" onClick={apply}>{applied ? <Check size={15} /> : <Save size={15} />} {applied ? "CAMBIOS APLICADOS" : "APLICAR CAMBIOS"}</button>
        <a className="editor-back" href="#/">← Volver al centro de control</a>
      </aside>
      <section className="editor-canvas"><div className="editor-canvas-toolbar"><div><span className="eyebrow">VISTA PREVIA INTERACTIVA</span><h2>Overlay vertical aprobado · 9:16</h2></div><span className="editor-canvas-badge">SELECCIONADO: {item.label.toUpperCase()}</span></div><div className="editor-preview-stage"><Overlay preview stateOverride={editorState} layout={layout} onSelectElement={setSelected} selectedElement={selected} /></div></section>
      <aside className="editor-inspector"><span className="eyebrow">GUÍA DE CORRECCIÓN</span><h2>Así se edita</h2><p>Selecciona un elemento en la lista o directamente sobre la vista previa. Ajusta su posición, tamaño o visibilidad.</p><div className="editor-guide-step"><b>01</b><span>Corrige logos, paneles, carta, pregunta y holograma.</span></div><div className="editor-guide-step"><b>02</b><span>Previsualiza la composición antes de aplicarla.</span></div><div className="editor-guide-step"><b>03</b><span>Aplica y el layout quedará guardado para el overlay.</span></div><div className="editor-safe-note"><Sparkles size={14} /><span>La identidad de LIRIEN y la versión 1.0.4 se mantienen fijas.</span></div></aside>
    </div>
  </main>;
}

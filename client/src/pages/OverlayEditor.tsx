import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { Check, Eye, EyeOff, Gauge, Lock, Maximize2, RotateCcw, Save, Sparkles, Undo2, Redo2, ZoomIn, ZoomOut } from "lucide-react";
import Overlay from "./Overlay";
import { initialMaraOverlayState, type MaraOverlayState } from "../mara-state";
import { defaultOverlayLayout, mergeOverlayLayout, type OverlayLayout, type OverlayLayoutItem, type OverlayLayoutKey, saveOverlayLayout } from "../overlay-layout";

const keys: OverlayLayoutKey[] = ["brand", "hero", "question", "response", "cardOne", "cardTwo", "cardThree", "giftRules", "lastEvent", "queue"];
const zoomPresets = [25, 50, 75, 100];
function clone(layout: OverlayLayout) { return JSON.parse(JSON.stringify(layout)) as OverlayLayout; }

export default function OverlayEditor({ embedded = false, stateOverride }: { embedded?: boolean; stateOverride?: MaraOverlayState }) {
  const [layout, setLayout] = useState<OverlayLayout>(clone(defaultOverlayLayout));
  const [history, setHistory] = useState<OverlayLayout[]>([]);
  const [future, setFuture] = useState<OverlayLayout[]>([]);
  const [selected, setSelected] = useState<OverlayLayoutKey>("hero");
  const [applied, setApplied] = useState(false);
  const [zoom, setZoom] = useState(50);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; panX: number; panY: number } | null>(null);
  const elementDragRef = useRef<{ pointerId: number; key: OverlayLayoutKey; x: number; y: number; left: number; top: number; width: number; height: number } | null>(null);
  const item = layout[selected];

  useEffect(() => { window.maraDesktop?.getOverlayLayout?.().then((saved) => { if (saved) setLayout(mergeOverlayLayout(saved)); }); }, []);

  const update = (field: keyof OverlayLayoutItem, value: number | boolean | string) => {
    if (item.locked && field !== "locked") return;
    setHistory((previous) => [...previous.slice(-29), clone(layout)]);
    setFuture([]);
    setLayout((previous) => ({ ...previous, [selected]: { ...previous[selected], [field]: value } }));
    setApplied(false);
  };
  const undo = () => { const previous = history.at(-1); if (!previous) return; setFuture((current) => [clone(layout), ...current]); setLayout(previous); setHistory((current) => current.slice(0, -1)); setApplied(false); };
  const redo = () => { const next = future[0]; if (!next) return; setHistory((current) => [...current, clone(layout)]); setLayout(next); setFuture((current) => current.slice(1)); setApplied(false); };
  const resetSelected = () => { if (item.locked) return; setHistory((previous) => [...previous.slice(-29), clone(layout)]); setFuture([]); setLayout((previous) => ({ ...previous, [selected]: { ...defaultOverlayLayout[selected] } })); setApplied(false); };
  const apply = async () => { saveOverlayLayout(layout); const result = await window.maraDesktop?.setOverlayLayout?.(layout); if (result?.layout) setLayout(mergeOverlayLayout(result.layout)); setApplied(true); };
  const fitToScreen = () => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const padding = 48;
    const availableWidth = Math.max(240, viewport.clientWidth - padding);
    const availableHeight = Math.max(360, viewport.clientHeight - padding);
    const fit = Math.min((availableWidth / 1080) * 100, (availableHeight / 1920) * 100);
    setZoom(Math.max(25, Math.min(100, Math.floor(fit))));
    setPan({ x: 0, y: 0 });
  };
  const center = () => setPan({ x: 0, y: 0 });
  const restoreView = () => { setZoom(50); setPan({ x: 0, y: 0 }); };
  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    setZoom((value) => Math.max(25, Math.min(100, value + (event.deltaY < 0 ? 5 : -5))));
  };
  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest("[data-editor-key]"))) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  };
  const startElementDrag = (event: PointerEvent, key: OverlayLayoutKey) => {
    const target = event.currentTarget as HTMLElement;
    if (event.button !== 0 || layout[key].locked) return;
    const rect = target.getBoundingClientRect();
    setHistory((previous) => [...previous.slice(-29), clone(layout)]);
    setFuture([]);
    elementDragRef.current = { pointerId: event.pointerId, key, x: event.clientX, y: event.clientY, left: layout[key].x, top: layout[key].y, width: rect.width, height: rect.height };
    target.setPointerCapture?.(event.pointerId);
    setSelected(key);
    event.stopPropagation();
  };
  const movePan = (event: PointerEvent<HTMLDivElement>) => {
    const elementDrag = elementDragRef.current;
    if (elementDrag && elementDrag.pointerId === event.pointerId) {
      const frame = event.currentTarget.querySelector<HTMLElement>(".editor-preview-frame");
      if (!frame) return;
      const frameRect = frame.getBoundingClientRect();
      const dx = (event.clientX - elementDrag.x) / frameRect.width * 100;
      const dy = (event.clientY - elementDrag.y) / frameRect.height * 100;
      setLayout((previous) => ({ ...previous, [elementDrag.key]: { ...previous[elementDrag.key], x: Math.max(previous[elementDrag.key].limits.x.min, Math.min(previous[elementDrag.key].limits.x.max, elementDrag.left + dx)), y: Math.max(previous[elementDrag.key].limits.y.min, Math.min(previous[elementDrag.key].limits.y.max, elementDrag.top + dy)) } }));
      setApplied(false);
      return;
    }
    const drag = dragRef.current; if (!drag || drag.pointerId !== event.pointerId) return; setPan({ x: drag.panX + event.clientX - drag.x, y: drag.panY + event.clientY - drag.y });
  };
  const endPan = (event: PointerEvent<HTMLDivElement>) => { if (elementDragRef.current?.pointerId === event.pointerId) elementDragRef.current = null; if (dragRef.current?.pointerId === event.pointerId) { dragRef.current = null; event.currentTarget.releasePointerCapture?.(event.pointerId); } };
  const editorState = stateOverride || initialMaraOverlayState;
  const fields = (["x", "y", "width", "height"] as const);
  const disabled = item.locked;

  return <main className={`overlay-editor-page ${embedded ? "overlay-editor-embedded" : ""}`}>
    <header className="editor-header"><div><span className="eyebrow">LIRIEN DESKTOP · 1.0.4</span><h1>Editor visual del overlay</h1><p>La composición de referencia aplicada a la misma escena 1080 × 1920 de Control Room, Browser Source y TikTok LIVE Studio.</p></div><div className="editor-header-status"><span className="editor-status-dot" /> {applied ? "CAMBIOS APLICADOS" : "CAMBIOS LOCALES"}</div></header>
    <div className="editor-notice"><Sparkles size={15} /> Selecciona un elemento, ajusta sus propiedades y aplica el layout. La identidad AGEW MARK/LIRIEN y los elementos críticos permanecen protegidos. {stateOverride ? "La escena refleja el estado actual del LIVE." : "La escena está en estado de espera."}</div>
    <div className="editor-layout">
      <aside className="editor-sidebar">
        <div className="editor-panel-title"><div><span className="eyebrow">EDITOR DEL OVERLAY</span><h2>Elementos</h2></div><Eye size={17} /></div>
        <div className="editor-element-list">{keys.map((key) => <button key={key} className={`editor-element-row ${selected === key ? "selected" : ""}`} onClick={() => setSelected(key)}><span>{layout[key].locked ? <Lock size={13} /> : layout[key].visible ? <Eye size={13} /> : <EyeOff size={13} />}</span><b>{layout[key].label}</b><small>{layout[key].locked ? "protegido" : layout[key].visible ? "visible" : "oculto"}</small></button>)}</div>
        <div className="editor-divider" />
        <div className="editor-panel-title compact"><div><span className="eyebrow">PROPIEDADES DEL ELEMENTO</span><h2>{item.label}</h2></div><button className="editor-icon-button" onClick={resetSelected} disabled={disabled} title={disabled ? "Elemento protegido" : "Restaurar valores"}><RotateCcw size={14} /></button></div>
        {disabled && <div className="editor-locked-note"><Lock size={13} /> Elemento crítico protegido por LIRIEN.</div>}
        <label className="editor-toggle"><span><Lock size={13} /> Bloquear elemento</span><input type="checkbox" checked={item.locked} disabled={item.critical} onChange={(event) => update("locked", event.target.checked)} /></label>
        <label className="editor-toggle"><span>Mostrar elemento</span><input type="checkbox" checked={item.visible} disabled={disabled} onChange={(event) => update("visible", event.target.checked)} /></label>
        <div className="editor-fields">
          {fields.map((field) => <label key={field}><span>{field === "x" ? "POSICIÓN X" : field === "y" ? "POSICIÓN Y" : field === "width" ? "ANCHO" : "ALTO"}<b>{item[field]}%</b></span><input disabled={disabled} type="range" min={item.limits[field].min} max={item.limits[field].max} step="0.1" value={item[field]} onChange={(event) => update(field, Number(event.target.value))} /></label>)}
          <label><span>ALINEACIÓN HORIZONTAL <b>{item.textAlign}</b></span><select disabled={disabled} value={item.textAlign} onChange={(event) => update("textAlign", event.target.value)}><option value="left">Izquierda</option><option value="center">Centrada</option><option value="right">Derecha</option></select></label>
          <label><span>ALINEACIÓN VERTICAL <b>{item.verticalAlign}</b></span><select disabled={disabled} value={item.verticalAlign} onChange={(event) => update("verticalAlign", event.target.value)}><option value="top">Arriba</option><option value="center">Centro</option><option value="bottom">Abajo</option></select></label>
          <label><span>TIPOGRAFÍA <b>{item.fontFamily}</b></span><select disabled={disabled} value={item.fontFamily} onChange={(event) => update("fontFamily", event.target.value)}><option value="Inter">Inter tecnológica</option><option value="Georgia">Georgia editorial</option><option value="system">Sistema</option></select></label>
          <label><span>COLOR DEL TEXTO <b>{item.textColor}</b></span><input disabled={disabled} type="color" value={item.textColor} onChange={(event) => update("textColor", event.target.value)} /></label>
          <label><span>TAMAÑO DE TEXTO <b>{item.fontSize}%</b></span><input disabled={disabled} type="range" min={item.limits.fontSize.min} max={item.limits.fontSize.max} step="1" value={item.fontSize} onChange={(event) => update("fontSize", Number(event.target.value))} /></label>
          <label><span>PESO / GROSOR <b>{item.fontWeight}</b></span><input disabled={disabled} type="range" min={item.limits.fontWeight.min} max={item.limits.fontWeight.max} step="100" value={item.fontWeight} onChange={(event) => update("fontWeight", Number(event.target.value))} /></label>
          <label><span>ESPACIADO <b>{item.letterSpacing.toFixed(2)}em</b></span><input disabled={disabled} type="range" min={item.limits.letterSpacing.min} max={item.limits.letterSpacing.max} step="0.01" value={item.letterSpacing} onChange={(event) => update("letterSpacing", Number(event.target.value))} /></label>
          <label><span>INTERLINEADO <b>{item.lineHeight.toFixed(2)}</b></span><input disabled={disabled} type="range" min={item.limits.lineHeight.min} max={item.limits.lineHeight.max} step="0.05" value={item.lineHeight} onChange={(event) => update("lineHeight", Number(event.target.value))} /></label>
          <label><span>ESCALA <b>{Math.round((item.scale ?? 1) * 100)}%</b></span><input disabled={disabled} type="range" min={item.limits.scale.min} max={item.limits.scale.max} step="0.01" value={item.scale ?? 1} onChange={(event) => update("scale", Number(event.target.value))} /></label>
          <label><span>ROTACIÓN <b>{item.rotation}°</b></span><input disabled={disabled} type="range" min={item.limits.rotation.min} max={item.limits.rotation.max} step="1" value={item.rotation} onChange={(event) => update("rotation", Number(event.target.value))} /></label>
          <label><span>OPACIDAD <b>{Math.round(item.opacity * 100)}%</b></span><input disabled={disabled} type="range" min={item.limits.opacity.min} max={item.limits.opacity.max} step="0.01" value={item.opacity} onChange={(event) => update("opacity", Number(event.target.value))} /></label>
          <label><span>FONDO</span><select disabled={disabled} value={item.background} onChange={(event) => update("background", event.target.value)}><option value="transparent">Transparente</option><option value="panel">Panel LIRIEN</option><option value="violet">Violeta holográfico</option><option value="cyan">Cian tecnológico</option></select></label>
          <label><span>OPACIDAD DEL FONDO <b>{Math.round(item.backgroundOpacity * 100)}%</b></span><input disabled={disabled} type="range" min={item.limits.backgroundOpacity.min} max={item.limits.backgroundOpacity.max} step="0.01" value={item.backgroundOpacity} onChange={(event) => update("backgroundOpacity", Number(event.target.value))} /></label>
          <label className="editor-toggle"><span><Gauge size={13} /> Animación activa</span><input type="checkbox" disabled={disabled} checked={item.animationEnabled !== false} onChange={(event) => update("animationEnabled", event.target.checked)} /></label>
          <label><span>VELOCIDAD <b>{(item.animationSpeed ?? 1).toFixed(2)}×</b></span><input disabled={disabled} type="range" min={item.limits.animationSpeed.min} max={item.limits.animationSpeed.max} step="0.05" value={item.animationSpeed ?? 1} onChange={(event) => update("animationSpeed", Number(event.target.value))} /></label>
          <label className="editor-toggle"><span>Estado activo</span><input type="checkbox" disabled={disabled} checked={item.active !== false} onChange={(event) => update("active", event.target.checked)} /></label>
        </div>
        <div className="editor-actions"><button onClick={undo} disabled={!history.length}><Undo2 size={14} /> DESHACER</button><button onClick={redo} disabled={!future.length}><Redo2 size={14} /> REHACER</button></div>
        <button className="editor-apply" onClick={apply}>{applied ? <Check size={15} /> : <Save size={15} />} {applied ? "CAMBIOS APLICADOS" : "APLICAR CAMBIOS"}</button><a className="editor-back" href="#/">← Volver al centro de control</a>
      </aside>
      <section className="editor-canvas"><div className="editor-canvas-toolbar"><div><span className="eyebrow">VISTA PREVIA REAL COMPARTIDA</span><h2>Escenario vertical · 1080 × 1920</h2></div><div className="editor-zoom-controls"><button onClick={() => setZoom((value) => Math.max(25, value - 5))} title="Alejar"><ZoomOut size={14} /></button><b>{zoom}%</b><button onClick={() => setZoom((value) => Math.min(100, value + 5))} title="Acercar"><ZoomIn size={14} /></button>{zoomPresets.map((preset) => <button key={preset} className={zoom === preset ? "active" : ""} onClick={() => setZoom(preset)}>{preset}%</button>)}<button onClick={fitToScreen} title="Ajustar a pantalla"><Maximize2 size={14} /> AJUSTAR</button><button onClick={center}>CENTRAR</button><button onClick={restoreView} title="Restaurar vista"><RotateCcw size={14} /> RESTAURAR</button></div></div><div ref={viewportRef} className="editor-preview-viewport" onWheel={handleWheel} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan} title="Arrastra un elemento para moverlo. Arrastra el fondo para mover la mesa. Usa la rueda para acercar"><div className="editor-preview-frame" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom / 100})` }}><Overlay preview stateOverride={editorState} layout={layout} onSelectElement={setSelected} onElementPointerDown={startElementDrag} selectedElement={selected} /></div></div></section>
      <aside className="editor-inspector"><span className="eyebrow">GUÍA DE PRODUCCIÓN</span><h2>Composición LIRIEN</h2><p>La mesa es la escena real compartida. El holograma permanece limpio; la información vive en pregunta, respuesta, cartas, reglas y barras inferiores.</p><div className="editor-guide-step"><b>01</b><span>Encabezado y holograma protegido, sin textos dentro de la imagen holográfica.</span></div><div className="editor-guide-step"><b>02</b><span>Usuario/pregunta y respuesta a la derecha; tres slots de cartas en la fila central.</span></div><div className="editor-guide-step"><b>03</b><span>Reglas de regalos y actividad inferior se editan como bloques independientes.</span></div><div className="editor-guide-step"><b>04</b><span>El zoom solo cambia la vista del editor; la salida conserva 1080 × 1920 y 9:16.</span></div><div className="editor-safe-note"><Lock size={14} /><span>AGEW MARK, LIRIEN, el holograma oficial y la proporción 9:16 permanecen protegidos.</span></div></aside>
    </div>
  </main>;
}

import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { Heart, Sparkles, Users } from "lucide-react";
import { initialMaraOverlayState, type MaraOverlayState } from "../mara-state";
import { oracleGiftRules, oracleIdentity } from "../oracle/OracleIdentity";
import { publicAsset } from "../asset-url";
import { mergeOverlayLayout, readOverlayLayout, type OverlayLayout, type OverlayLayoutKey } from "../overlay-layout";

export type OverlayCardDefinition = { title: string; image: string; aliases: string[] };
export const cardCatalog: OverlayCardDefinition[] = [
  ["El Origen", "01-el-origen.jpg", ["EL ORIGEN", "ORIGEN"]], ["La Visión", "02-la-vision.jpg", ["LA VISIÓN", "LA VISION", "VISION"]],
  ["La Esencia", "03-la-esencia.jpg", ["LA ESENCIA", "ESENCIA"]], ["La Voz", "04-la-voz.jpg", ["LA VOZ", "VOZ"]],
  ["El Cliente", "05-el-cliente.jpg", ["EL CLIENTE", "CLIENTE"]], ["El Camino", "06-el-camino.jpg", ["EL CAMINO", "CAMINO"]],
  ["La Presencia", "07-la-presencia.jpg", ["LA PRESENCIA", "PRESENCIA"]], ["La Conexión", "08-la-conexion.jpg", ["LA CONEXIÓN", "LA CONEXION", "CONEXION"]],
  ["La Comunidad", "09-la-comunidad.jpg", ["LA COMUNIDAD", "COMUNIDAD"]], ["La Señal", "10-la-senal.jpg", ["LA SEÑAL", "LA SENAL", "SEÑAL", "SENAL"]],
  ["La Forma", "11-la-forma.jpg", ["LA FORMA", "FORMA"]], ["La Materia", "12-la-materia.jpg", ["LA MATERIA", "MATERIA"]],
  ["La Experiencia", "13-la-experiencia.jpg", ["LA EXPERIENCIA", "EXPERIENCIA"]], ["El Detalle", "14-el-detalle.jpg", ["EL DETALLE", "DETALLE"]],
  ["La Huella", "15-la-huella.jpg", ["LA HUELLA", "HUELLA"]], ["El Impulso", "16-el-impulso.jpg", ["EL IMPULSO", "IMPULSO"]],
  ["El Riesgo", "17-el-riesgo.jpg", ["EL RIESGO", "RIESGO"]], ["La Oportunidad", "18-la-oportunidad.jpg", ["LA OPORTUNIDAD", "OPORTUNIDAD"]],
  ["La Expansión", "19-la-expansion.jpg", ["LA EXPANSIÓN", "LA EXPANSION", "EXPANSION"]], ["El Reconocimiento", "20-el-reconocimiento.jpg", ["EL RECONOCIMIENTO", "RECONOCIMIENTO"]],
].map(([title, image, aliases]) => ({ title: title as string, image: image as string, aliases: aliases as string[] }));

function useOverlayState(livePreview: boolean) {
  const [state, setState] = useState<MaraOverlayState>(initialMaraOverlayState);
  useEffect(() => {
    if (livePreview) return;
    let active = true; let source: EventSource | undefined;
    const load = async () => { try { const response = await fetch("/api/lirien/state", { cache: "no-store" }); if (response.ok && active) setState(await response.json()); } catch { /* conserva el último estado */ } };
    load();
    if (typeof EventSource !== "undefined") {
      source = new EventSource("/api/lirien/events");
      const applyEvent = (event: MessageEvent) => { try { const payload = JSON.parse(event.data); const nextState = payload?.data?.state || payload?.data; if (nextState && active) setState((previous) => ({ ...previous, ...nextState })); } catch { /* ignora eventos inválidos */ } };
      source.onmessage = applyEvent;
      ["ready", "reading", "readingEnd", "chat", "gift", "follow", "like", "share", "member", "viewers", "connection", "disconnect", "streamEnd"].forEach((eventName) => source?.addEventListener(eventName, applyEvent));
      source.onerror = load;
    }
    const timer = window.setInterval(load, 3000);
    return () => { active = false; window.clearInterval(timer); source?.close(); };
  }, [livePreview]);
  return state;
}
function useOverlayLayout(preview: boolean) {
  const [layout, setLayout] = useState<OverlayLayout>(readOverlayLayout);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const saved = preview ? await window.maraDesktop?.getOverlayLayout?.() : undefined;
        if (saved && active) { setLayout(mergeOverlayLayout(saved)); return; }
        const response = await fetch("/api/lirien/layout", { cache: "no-store" });
        if (response.ok && active) setLayout(mergeOverlayLayout(await response.json()));
      } catch { if (active) setLayout(readOverlayLayout()); }
    };
    refresh(); const timer = window.setInterval(refresh, preview ? 1200 : 1200); window.addEventListener("storage", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("storage", refresh); };
  }, [preview]);
  return layout;
}
function layoutStyle(item: OverlayLayout[OverlayLayoutKey]): CSSProperties {
  const alpha = Math.max(0, Math.min(1, item.backgroundOpacity ?? 0.9));
  const backgrounds: Record<string, string> = { transparent: "transparent", panel: `rgba(20, 10, 31, ${alpha})`, violet: `rgba(94, 45, 137, ${alpha})`, cyan: `rgba(24, 75, 91, ${alpha})` };
  const fontFamilies = { Inter: "Inter, ui-sans-serif, system-ui, sans-serif", Georgia: "Georgia, serif", system: "system-ui, sans-serif" };
  return { left: `${item.x}%`, top: `${item.y}%`, width: `${item.width}%`, height: `${item.height}%`, opacity: item.visible ? item.opacity : 0, display: item.visible ? undefined : "none", transform: `${item.rotation ? `rotate(${item.rotation}deg)` : ""} scale(${item.scale ?? 1})`, filter: item.tone ? `hue-rotate(${item.tone}deg)` : undefined, animationPlayState: item.animationEnabled === false ? "paused" : "running", pointerEvents: item.active === false ? "none" : undefined, ["--overlay-speed" as string]: String(Math.max(0.25, Math.min(3, item.animationSpeed ?? 1))), ["--overlay-font-scale" as string]: String(Math.max(0.8, Math.min(2.4, (item.fontSize ?? 100) / 100))), textAlign: item.textAlign || "center", color: item.textColor || "#f7efff", fontFamily: fontFamilies[item.fontFamily || "Inter"], fontWeight: item.fontWeight ?? 600, letterSpacing: `${item.letterSpacing ?? 0}em`, alignItems: item.verticalAlign === "top" ? "flex-start" : item.verticalAlign === "bottom" ? "flex-end" : "center", lineHeight: item.lineHeight || 1.35, background: backgrounds[item.background || "transparent"] } as CSSProperties;
}
export function cardForName(name = "") { const normalized = name.toUpperCase(); return cardCatalog.find((card) => card.aliases.some((alias) => normalized.includes(alias))) || cardCatalog[0]; }
export function cardForState(state: MaraOverlayState) { const key = `${state.cardNames?.[0] || ""} ${state.activeGift || ""} ${state.readingTitle || ""}`.toUpperCase(); const matched = cardForName(key); if (matched !== cardCatalog[0] || key.includes(cardCatalog[0].aliases[0])) return matched; return cardCatalog[Math.max(0, Number(state.timestamp || 0) / 1000 | 0) % cardCatalog.length]; }

function CardSlot({ index, layoutKey, layout, selectedElement, select, onElementPointerDown, card, name, position, requested, revealed }: { index: number; layoutKey: OverlayLayoutKey; layout: OverlayLayout[OverlayLayoutKey]; selectedElement?: OverlayLayoutKey; select: (event: MouseEvent, key: OverlayLayoutKey) => void; onElementPointerDown?: (event: PointerEvent, key: OverlayLayoutKey) => void; card: OverlayCardDefinition; name?: string; position?: string; requested: boolean; revealed: boolean }) {
  if (!requested) return null;
  const faceUp = revealed && Boolean(name);
  return <div className={`overlay-card ${selectedElement === layoutKey ? "editor-selected" : ""} ${faceUp ? "is-revealed" : "is-hidden"}`} data-editor-key={layoutKey} style={layoutStyle(layout)} onPointerDown={(event) => onElementPointerDown?.(event, layoutKey)} onClick={(event) => select(event, layoutKey)}><div className={`overlay-card-flip ${faceUp ? "is-flipped" : ""}`}><div className="overlay-card-face overlay-card-back" aria-label={`Reverso original de carta ${index + 1}`}><img className="overlay-card-back-image" src={publicAsset("assets/cards/card-back.jpg")} alt="Reverso original de las cartas LIRIEN" /></div><div className="overlay-card-face overlay-card-front"><img className="overlay-card-image" src={publicAsset(`assets/cards/${card.image}`)} alt={`Carta ${index + 1}: ${name || card.title}`} /></div></div><span>{faceUp ? (position || `CARTA ${index + 1}`) : `CARTA ${index + 1} · EN ESPERA`}</span><b>{faceUp ? (name || card.title) : "Revelación pendiente"}</b></div>;
}
export default function Overlay({ preview = false, stateOverride, layout: layoutOverride, onSelectElement, onElementPointerDown, selectedElement }: { preview?: boolean; stateOverride?: MaraOverlayState; layout?: OverlayLayout; onSelectElement?: (key: OverlayLayoutKey) => void; onElementPointerDown?: (event: PointerEvent, key: OverlayLayoutKey) => void; selectedElement?: OverlayLayoutKey }) {
  const remoteState = useOverlayState(preview); const state = stateOverride || remoteState; const savedLayout = useOverlayLayout(preview); const layout = layoutOverride || savedLayout;
  const requestedCount = Math.max(0, Math.min(3, Number(state.cards || 0)));
  const readingToken = state.readingId || `${state.activeUser}|${state.activeEvent}|${state.timestamp}`;
  const [revealedCount, setRevealedCount] = useState(preview ? requestedCount : 0);
  useEffect(() => {
    if (preview) { setRevealedCount(requestedCount); return undefined; }
    if (!state.readingActive || requestedCount === 0) { setRevealedCount((previous) => Math.min(previous, requestedCount)); return undefined; }
    setRevealedCount(0);
    const timers = Array.from({ length: requestedCount }, (_, index) => window.setTimeout(() => setRevealedCount(index + 1), 900 + index * 1200));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [preview, readingToken, requestedCount, state.readingActive]);
  const fallbackCard = useMemo(() => cardForState(state), [state.activeGift, state.readingTitle, state.timestamp]);
  const segments = state.cardSegments || []; const names = state.cardNames || [];
  const cards = [0, 1, 2].map((index) => { const segment = segments[index]; const name = segment?.name || names[index]; return { segment, name, card: name ? cardForName(name) : fallbackCard }; });
  const responseBody = state.readingSynthesis || state.readingAdvice || state.readingText;
  const select = (event: MouseEvent, key: OverlayLayoutKey) => { if (!onSelectElement) return; event.stopPropagation(); onSelectElement(key); };
  const idle = state.activeEvent === "idle" && !state.readingActive;
  const displayUser = idle ? "Esperando usuario" : (state.activeUser || state.username || "Esperando usuario");
  return <main className={`mara-overlay-scene ${preview ? "mara-overlay-preview" : "mara-overlay-standalone"} animation-${state.animation} reading-cards-${requestedCount} ${state.readingActive ? "reading-active" : "reading-idle"}`}>
    <div className="overlay-noise" /><div className="overlay-scanline" />
    <header className={`overlay-brand ${selectedElement === "brand" ? "editor-selected" : ""}`} data-editor-key="brand" style={layoutStyle(layout.brand)} onPointerDown={(event) => onElementPointerDown?.(event, "brand")} onClick={(event) => select(event, "brand")}><img src={publicAsset("assets/branding/agew-mark-logo-reference.png")} alt="AGEW MARK" /><div><span>{oracleIdentity.publicName} · {oracleIdentity.descriptor}</span><small>{oracleIdentity.sourceCompany} · {oracleIdentity.publicName} EN VIVO</small></div></header>
    <section className={`overlay-hero ${selectedElement === "hero" ? "editor-selected" : ""}`} data-editor-key="hero" style={layoutStyle(layout.hero)} onPointerDown={(event) => onElementPointerDown?.(event, "hero")} onClick={(event) => select(event, "hero")}><div className="overlay-aura" /><div className="overlay-orbit orbit-a" /><div className="overlay-orbit orbit-b" /><div className="mara-hologram" aria-label={oracleIdentity.hologramAlt}><div className="mara-hologram-particles" /><div className="mara-hologram-scan" /><img className="overlay-mara" src={publicAsset("assets/lirien-hologram-approved.png")} alt={oracleIdentity.hologramAlt} /><div className="mara-hologram-core" /></div></section>
    <section className={`overlay-question ${selectedElement === "question" ? "editor-selected" : ""}`} data-editor-key="question" style={layoutStyle(layout.question)} onPointerDown={(event) => onElementPointerDown?.(event, "question")} onClick={(event) => select(event, "question")}><small>USUARIO · PREGUNTA</small><strong>{displayUser}</strong><span>{idle ? "Esperando consulta" : state.activeEvent}</span></section>
    <section className={`overlay-response ${selectedElement === "response" ? "editor-selected" : ""}`} data-editor-key="response" style={layoutStyle(layout.response)} onPointerDown={(event) => onElementPointerDown?.(event, "response")} onClick={(event) => select(event, "response")}><h2>{oracleIdentity.responseLabel}</h2><p>{responseBody}</p>{state.gratitude && <small className="overlay-gratitude">{state.gratitude}</small>}</section>
    <CardSlot index={0} layoutKey="cardOne" layout={layout.cardOne} selectedElement={selectedElement} select={select} onElementPointerDown={onElementPointerDown} card={cards[0].card} name={cards[0].name} position={cards[0].segment?.position} requested={requestedCount >= 1} revealed={revealedCount >= 1} /><CardSlot index={1} layoutKey="cardTwo" layout={layout.cardTwo} selectedElement={selectedElement} select={select} onElementPointerDown={onElementPointerDown} card={cards[1].card} name={cards[1].name} position={cards[1].segment?.position} requested={requestedCount >= 2} revealed={revealedCount >= 2} /><CardSlot index={2} layoutKey="cardThree" layout={layout.cardThree} selectedElement={selectedElement} select={select} onElementPointerDown={onElementPointerDown} card={cards[2].card} name={cards[2].name} position={cards[2].segment?.position} requested={requestedCount >= 3} revealed={revealedCount >= 3} />
    <section className={`overlay-gift-rules ${selectedElement === "giftRules" ? "editor-selected" : ""}`} data-editor-key="giftRules" style={layoutStyle(layout.giftRules)} onPointerDown={(event) => onElementPointerDown?.(event, "giftRules")} onClick={(event) => select(event, "giftRules")}><div className="overlay-section-title"><Sparkles size={13} /> REGLAS DE REGALOS</div>{oracleGiftRules.slice(0, 4).map((rule) => <span key={rule.gift}>✦ {rule.gift} · {rule.reading}</span>)}</section>
    <div className={`overlay-last-event ${selectedElement === "lastEvent" ? "editor-selected" : ""}`} data-editor-key="lastEvent" style={layoutStyle(layout.lastEvent)} onPointerDown={(event) => onElementPointerDown?.(event, "lastEvent")} onClick={(event) => select(event, "lastEvent")}><Sparkles size={14} /><span>{state.ticker || "ÚLTIMO SEGUIDOR / ÚLTIMO REGALO / ÚLTIMO QUIÉREME"}</span><i>EN VIVO</i></div>
    <footer className={`overlay-queue ${selectedElement === "queue" ? "editor-selected" : ""}`} data-editor-key="queue" style={layoutStyle(layout.queue)} onPointerDown={(event) => onElementPointerDown?.(event, "queue")} onClick={(event) => select(event, "queue")}><div className="overlay-section-title"><Users size={13} /> PRÓXIMAS CONSULTAS</div><div className="overlay-queue-list">{state.queue.slice(0, 6).map((user, index) => <span key={`${user}-${index}`}><b>{index + 1}.</b>{user}</span>)}</div></footer>
  </main>;
}

import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import { Heart, Sparkles, Users } from "lucide-react";
import { initialMaraOverlayState, type MaraOverlayState } from "../mara-state";
import { oracleGiftRules, oracleIdentity } from "../oracle/OracleIdentity";
import { publicAsset } from "../asset-url";
import { readOverlayLayout, type OverlayLayout, type OverlayLayoutKey } from "../overlay-layout";

export type OverlayCardDefinition = { title: string; image: string; aliases: string[] };

export const cardCatalog: OverlayCardDefinition[] = [
  ["El Origen", "01-el-origen.jpg", ["EL ORIGEN", "ORIGEN"]],
  ["La Visión", "02-la-vision.jpg", ["LA VISIÓN", "LA VISION", "VISION"]],
  ["La Esencia", "03-la-esencia.jpg", ["LA ESENCIA", "ESENCIA"]],
  ["La Voz", "04-la-voz.jpg", ["LA VOZ", "VOZ"]],
  ["El Cliente", "05-el-cliente.jpg", ["EL CLIENTE", "CLIENTE"]],
  ["El Camino", "06-el-camino.jpg", ["EL CAMINO", "CAMINO"]],
  ["La Presencia", "07-la-presencia.jpg", ["LA PRESENCIA", "PRESENCIA"]],
  ["La Conexión", "08-la-conexion.jpg", ["LA CONEXIÓN", "LA CONEXION", "CONEXION"]],
  ["La Comunidad", "09-la-comunidad.jpg", ["LA COMUNIDAD", "COMUNIDAD"]],
  ["La Señal", "10-la-senal.jpg", ["LA SEÑAL", "LA SENAL", "SEÑAL", "SENAL"]],
  ["La Forma", "11-la-forma.jpg", ["LA FORMA", "FORMA"]],
  ["La Materia", "12-la-materia.jpg", ["LA MATERIA", "MATERIA"]],
  ["La Experiencia", "13-la-experiencia.jpg", ["LA EXPERIENCIA", "EXPERIENCIA"]],
  ["El Detalle", "14-el-detalle.jpg", ["EL DETALLE", "DETALLE"]],
  ["La Huella", "15-la-huella.jpg", ["LA HUELLA", "HUELLA"]],
  ["El Impulso", "16-el-impulso.jpg", ["EL IMPULSO", "IMPULSO"]],
  ["El Riesgo", "17-el-riesgo.jpg", ["EL RIESGO", "RIESGO"]],
  ["La Oportunidad", "18-la-oportunidad.jpg", ["LA OPORTUNIDAD", "OPORTUNIDAD"]],
  ["La Expansión", "19-la-expansion.jpg", ["LA EXPANSIÓN", "LA EXPANSION", "EXPANSION"]],
  ["El Reconocimiento", "20-el-reconocimiento.jpg", ["EL RECONOCIMIENTO", "RECONOCIMIENTO"]],
].map(([title, image, aliases]) => ({ title: title as string, image: image as string, aliases: aliases as string[] }));

function useOverlayState(livePreview: boolean) {
  const [state, setState] = useState<MaraOverlayState>(initialMaraOverlayState);
  useEffect(() => {
    if (livePreview) return;
    let active = true;
    let source: EventSource | undefined;
    const load = async () => {
      try {
        const response = await fetch("/api/lirien/state", { cache: "no-store" });
        if (response.ok && active) setState(await response.json());
      } catch { /* mantiene el último estado durante el arranque */ }
    };
    load();
    if (typeof EventSource !== "undefined") {
      source = new EventSource("/api/lirien/events");
      const applyEvent = (event: MessageEvent) => {
        try {
          const payload = JSON.parse(event.data);
          const nextState = payload?.data?.state || payload?.data;
          if (nextState && active) setState((previous) => ({ ...previous, ...nextState }));
        } catch { /* un evento inválido no debe romper el overlay */ }
      };
      source.onmessage = applyEvent;
      ["ready", "reading", "readingEnd", "readingPresentationEnd", "chat", "gift", "follow", "like", "share", "member", "viewers", "connection", "disconnect", "streamEnd"].forEach((eventName) => source?.addEventListener(eventName, applyEvent));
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
    if (preview) return;
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/lirien/layout", { cache: "no-store" });
        if (response.ok && active) setLayout(await response.json());
      } catch { if (active) setLayout(readOverlayLayout()); }
    };
    refresh();
    const timer = window.setInterval(refresh, 1200);
    window.addEventListener("storage", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("storage", refresh); };
  }, [preview]);
  return layout;
}

function layoutStyle(item: OverlayLayout[OverlayLayoutKey]): CSSProperties {
  const alpha = Math.max(0, Math.min(1, item.backgroundOpacity ?? 0.9));
  const backgrounds: Record<string, string> = {
    transparent: "transparent",
    panel: `rgba(20, 10, 31, ${alpha})`,
    violet: `rgba(94, 45, 137, ${alpha})`,
    cyan: `rgba(24, 75, 91, ${alpha})`,
  };
  return {
    left: `${item.x}%`, top: `${item.y}%`, width: `${item.width}%`, height: `${item.height}%`,
    opacity: item.visible ? item.opacity : 0,
    display: item.visible ? undefined : "none",
    transform: `${item.rotation ? `rotate(${item.rotation}deg)` : ""} scale(${item.scale ?? 1})`,
    filter: item.tone ? `hue-rotate(${item.tone}deg)` : undefined,
    animationPlayState: item.animationEnabled === false ? "paused" : "running",
    pointerEvents: item.active === false ? "none" : undefined,
    ["--overlay-speed" as string]: String(Math.max(0.25, Math.min(3, item.animationSpeed ?? 1))),
    textAlign: item.textAlign || "center",
    alignItems: item.verticalAlign === "top" ? "flex-start" : item.verticalAlign === "bottom" ? "flex-end" : "center",
    lineHeight: item.lineHeight || 1.35,
    background: backgrounds[item.background || "transparent"],
    ["--overlay-font-scale" as string]: String(Math.max(0.7, Math.min(2.2, (item.fontSize ?? 100) / 100))),
  } as CSSProperties;
}

export function cardForName(name = "") {
  const normalized = name.toUpperCase();
  return cardCatalog.find((card) => card.aliases.some((alias) => normalized.includes(alias))) || cardCatalog[0];
}

export function cardForState(state: MaraOverlayState) {
  const key = `${state.cardNames?.[0] || ""} ${state.activeGift || ""} ${state.readingTitle || ""}`.toUpperCase();
  const matched = cardForName(key);
  if (matched !== cardCatalog[0] || key.includes(cardCatalog[0].aliases[0])) return matched;
  const seed = Math.max(0, Number(state.timestamp || 0));
  return cardCatalog[Math.floor(seed / 1000) % cardCatalog.length];
}

export default function Overlay({ preview = false, stateOverride, layout: layoutOverride, onSelectElement, selectedElement }: { preview?: boolean; stateOverride?: MaraOverlayState; layout?: OverlayLayout; onSelectElement?: (key: OverlayLayoutKey) => void; selectedElement?: OverlayLayoutKey }) {
  const remoteState = useOverlayState(preview);
  const state = stateOverride || remoteState;
  const savedLayout = useOverlayLayout(preview);
  const layout = layoutOverride || savedLayout;
  const card = useMemo(() => cardForState(state), [state.activeGift, state.readingTitle, state.timestamp]);
  const segments = state.cardSegments || [];
  const presentationActive = state.presentationActive ?? state.readingActive ?? false;
  const [readingStep, setReadingStep] = useState(0);
  useEffect(() => {
    setReadingStep(0);
    if (!presentationActive || segments.length === 0) return;
    let shown = 0;
    let timer = 0;
    const advance = () => {
      const cardDurationMs = Math.max(0, Number(state.cardDurationMs ?? 1100));
      const intervalMs = shown < segments.length - 1 ? Math.max(0, Number(state.cardIntervalMs ?? 0)) : 0;
      timer = window.setTimeout(() => {
        shown += 1;
        setReadingStep(Math.min(shown, segments.length));
        if (shown < segments.length) advance();
      }, cardDurationMs + intervalMs);
    };
    advance();
    return () => window.clearTimeout(timer);
  }, [presentationActive, state.readingSequence, state.cardDurationMs, state.cardIntervalMs, segments.length]);
  const activeSegment = segments[Math.min(readingStep, Math.max(segments.length - 1, 0))];
  const showingSummary = segments.length > 0 && (!presentationActive || readingStep >= segments.length);
  const responseHeading = activeSegment && !showingSummary
    ? `CARTA ${Math.min(readingStep + 1, segments.length)} DE ${segments.length}`
    : oracleIdentity.responseLabel;
  const responseBody = activeSegment && !showingSummary
    ? `${activeSegment.position ? `${activeSegment.position}: ` : ""}${activeSegment.meaning} ${activeSegment.advice}`
    : state.readingSynthesis || state.readingAdvice || state.readingText;
  const select = (event: MouseEvent, key: OverlayLayoutKey) => { if (!onSelectElement) return; event.stopPropagation(); onSelectElement(key); };
  return (
    <main className={`mara-overlay-scene ${preview ? "mara-overlay-preview" : "mara-overlay-standalone"} animation-${state.animation}`}>
      <div className="overlay-noise" /><div className="overlay-scanline" />
      <header className={`overlay-brand ${selectedElement === "brand" ? "editor-selected" : ""}`} data-editor-key="brand" style={layoutStyle(layout.brand)} onClick={(event) => select(event, "brand")}>
        <img src={publicAsset("assets/branding/agew-mark-logo-reference.png")} alt="AGEW MARK" />
        <div><span>{oracleIdentity.publicName} : {oracleIdentity.descriptor}</span><small>de {oracleIdentity.sourceCompany} · {oracleIdentity.publicName} EN VIVO · {state.username} · {state.followerCount || "—"} seguidores</small></div>
      </header>
      <section className={`overlay-hero ${selectedElement === "hero" ? "editor-selected" : ""}`} data-editor-key="hero" style={layoutStyle(layout.hero)} onClick={(event) => select(event, "hero")}>
        <div className="overlay-aura" /><div className="overlay-orbit orbit-a" /><div className="overlay-orbit orbit-b" />
        <div className="mara-hologram" aria-label={oracleIdentity.hologramAlt}><div className="mara-hologram-particles" /><div className="mara-hologram-scan" /><img className="overlay-mara" src={publicAsset("assets/lirien-hologram-approved.png")} alt={oracleIdentity.hologramAlt} /><div className="mara-hologram-core" /></div>
        <div className="overlay-user"><span>{state.username}</span><small>{state.viewerCount || "—"} espectadores</small></div>
      </section>
      <section className="overlay-reading">
        <div className={`overlay-question ${selectedElement === "question" ? "editor-selected" : ""}`} data-editor-key="question" style={layoutStyle(layout.question)} onClick={(event) => select(event, "question")}><small>RESPONDIENDO A</small><strong>{state.activeUser}</strong><span>{state.activeEvent === "idle" ? "Vista previa del LIVE" : state.activeEvent}</span></div>
        <div className={`overlay-card ${selectedElement === "card" ? "editor-selected" : ""}`} data-editor-key="card" style={layoutStyle(layout.card)} onClick={(event) => select(event, "card")}>
          {!(presentationActive && state.cards === 0) && <img className="overlay-card-image" src={publicAsset(`assets/cards/${activeSegment?.name ? cardCatalog.find((item) => item.aliases.some((alias) => activeSegment.name.toUpperCase().includes(alias)))?.image || card.image : card.image}`)} alt={`Carta ${activeSegment?.name || card.title}`} onError={(event) => { event.currentTarget.src = publicAsset("assets/cards/01-el-origen.jpg"); }} />}
          <span>{presentationActive && state.cards === 0 ? "SIN CARTAS" : activeSegment ? (activeSegment.position || `CARTA ${Math.min(readingStep + 1, segments.length)}`) : state.cards ? `${state.cards} ${state.cards === 1 ? "CARTA" : "CARTAS"}` : "CARTA EN ESPERA"}</span>
          <b>{presentationActive && state.cards === 0 ? "MENSAJE" : activeSegment?.name || (state.cards ? card.title : "Se activa con un regalo")}</b>
        </div>
        <div className={`overlay-response ${selectedElement === "response" ? "editor-selected" : ""}`} data-editor-key="response" style={layoutStyle(layout.response)} onClick={(event) => select(event, "response")}><h2>{responseHeading}:</h2><p>{responseBody}</p>{showingSummary && state.gratitude && <small className="overlay-gratitude">{state.gratitude}</small>}</div>
      </section>
      <div className={`overlay-ticker ${selectedElement === "ticker" ? "editor-selected" : ""}`} data-editor-key="ticker" style={layoutStyle(layout.ticker)} onClick={(event) => select(event, "ticker")}><Sparkles size={14} /><span>{state.ticker}</span><i>EN VIVO</i></div>
      <div className={`overlay-fan-ticker ${selectedElement === "fanTicker" ? "editor-selected" : ""}`} data-editor-key="fanTicker" style={layoutStyle(layout.fanTicker)} onClick={(event) => select(event, "fanTicker")}><Heart size={14} fill="currentColor" /><span>{state.fanTicker}</span></div>
      <footer className={`overlay-footer ${selectedElement === "footer" ? "editor-selected" : ""}`} data-editor-key="footer" style={layoutStyle(layout.footer)} onClick={(event) => select(event, "footer")}><div className="overlay-rules"><div className="overlay-section-title"><Sparkles size={13} /> CUADERNO DE RESONANCIA</div>{oracleGiftRules.map((rule) => <span key={rule.gift}>✦ {rule.gift} · {rule.reading}</span>)}</div><div className="overlay-queue"><div className="overlay-section-title"><Users size={13} /> EN FILA</div>{state.queue.slice(0, 6).map((user, index) => <span key={`${user}-${index}`}><b>{index + 1}</b>{user}</span>)}</div></footer>
    </main>
  );
}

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
  const [readingStep, setReadingStep] = useState(0);
  useEffect(() => {
    if (preview) return;
    document.documentElement.classList.add("overlay-transparent-document");
    document.body.classList.add("overlay-transparent-document");
    return () => {
      document.documentElement.classList.remove("overlay-transparent-document");
      document.body.classList.remove("overlay-transparent-document");
    };
  }, [preview]);
  useEffect(() => {
    setReadingStep(0);
    if (!state.readingActive || segments.length <= 1) return;
    const timer = window.setInterval(() => setReadingStep((step) => Math.min(step + 1, segments.length)), 1100);
    return () => window.clearInterval(timer);
  }, [state.readingActive, state.timestamp, segments.length]);
  const activeSegment = segments[Math.min(readingStep, Math.max(segments.length - 1, 0))];
  const showingSummary = segments.length > 0 && (!state.readingActive || readingStep >= segments.length);
  const responseHeading = activeSegment && !showingSummary
    ? `CARTA ${Math.min(readingStep + 1, segments.length)} DE ${segments.length}`
    : oracleIdentity.responseLabel;
  const responseBody = activeSegment && !showingSummary
    ? `${activeSegment.position ? `${activeSegment.position}: ` : ""}${activeSegment.meaning} ${activeSegment.advice}`
    : state.readingSynthesis || state.readingAdvice || state.readingText;
  const latestQuestion = state.chat[0];
  const recentActivity = state.activity?.[0];
  const lastFollower = state.activity?.find((event) => event.type === "follow");
  const lastGift = state.activity?.find((event) => event.type === "gift");
  const lastQuiéreme = state.activity?.find((event) => event.type === "member" || /qui[eé]reme|fan club/i.test(event.gift || ""));
  const recentActivityText = [
    `ÚLTIMO SEGUIDOR · ${lastFollower?.user || "—"}`,
    `ÚLTIMO REGALO · ${lastGift?.gift || lastGift?.user || "—"}`,
    `ÚLTIMO QUIÉREME · ${lastQuiéreme?.user || "—"}`,
  ].join("   /   ");
  const upcomingConsultations = state.queue.length
    ? `PRÓXIMAS CONSULTAS · ${state.queue.slice(0, 4).map((user, index) => `${index + 1}. ${user}`).join(" · ")}`
    : state.fanTicker;
  const cardSlots = Array.from({ length: 3 }, (_, index) => {
    const name = state.cardNames?.[index] || segments[index]?.name || (index === 0 && state.cards ? card.title : "");
    return { name, card: name ? cardForName(name) : undefined };
  });
  const select = (event: MouseEvent, key: OverlayLayoutKey) => { if (!onSelectElement) return; event.stopPropagation(); onSelectElement(key); };
  return (
    <main className={`mara-overlay-scene ${preview ? "mara-overlay-preview" : "mara-overlay-standalone"} animation-${state.animation}`}>
      <div className="mara-overlay-canvas">
        <div className="overlay-noise" /><div className="overlay-scanline" />
        <header className={`overlay-brand ${selectedElement === "brand" ? "editor-selected" : ""}`} data-editor-key="brand" style={layoutStyle(layout.brand)} onClick={(event) => select(event, "brand")}>
          <img src={publicAsset("assets/branding/agew-mark-logo-reference.png")} alt="AGEW MARK" />
          <div><span>{oracleIdentity.publicName} : {oracleIdentity.descriptor}</span><small>de {oracleIdentity.sourceCompany} · {oracleIdentity.publicName} EN VIVO · {state.username} · {state.followerCount || "—"} seguidores</small></div>
        </header>
        <section className={`overlay-hero ${selectedElement === "hero" ? "editor-selected" : ""}`} data-editor-key="hero" style={layoutStyle(layout.hero)} onClick={(event) => select(event, "hero")} aria-label={oracleIdentity.hologramAlt}>
          <div className="overlay-aura" /><div className="overlay-orbit orbit-a" /><div className="overlay-orbit orbit-b" />
          <div className="mara-hologram"><div className="mara-hologram-particles" /><div className="mara-hologram-scan" /><img className="overlay-mara" src={publicAsset("assets/lirien-hologram-approved.png")} alt={oracleIdentity.hologramAlt} /><div className="mara-hologram-core" /></div>
        </section>
        <section className={`overlay-question ${selectedElement === "question" ? "editor-selected" : ""}`} data-editor-key="question" style={layoutStyle(layout.question)} onClick={(event) => select(event, "question")}>
          <small>USUARIO</small><strong>{state.activeUser || state.username}</strong>
          <span><b>PREGUNTAS</b> · {latestQuestion?.comment || (state.activeEvent === "idle" ? "Esperando consulta del LIVE" : state.activeEvent)}</span>
          <span><b>MODELO DE PREGUNTA</b> · {state.domain || state.spread || "Lectura LIRIEN"}</span>
        </section>
        <section className={`overlay-response ${selectedElement === "response" ? "editor-selected" : ""}`} data-editor-key="response" style={layoutStyle(layout.response)} onClick={(event) => select(event, "response")}>
          <h2>{responseHeading}</h2><small className="overlay-response-recipient">PARA {state.activeUser || state.username}</small><p>{responseBody}</p>{showingSummary && state.gratitude && <small className="overlay-gratitude">{state.gratitude}</small>}
        </section>
        <div className={`overlay-card-row ${selectedElement === "card" ? "editor-selected" : ""}`} data-editor-key="card" style={layoutStyle(layout.card)} onClick={(event) => select(event, "card")}>
          {cardSlots.map((slot, index) => <div className="overlay-card-slot" key={index}><span className="overlay-card-number">{index + 1}</span>{slot.card && <img className="overlay-card-image" src={publicAsset(`assets/cards/${slot.card.image}`)} alt={`Carta ${slot.name}`} onError={(event) => { event.currentTarget.src = publicAsset("assets/cards/01-el-origen.jpg"); }} />}<b>{slot.name || "CARTA EN ESPERA"}</b></div>)}
        </div>
        <footer className={`overlay-footer overlay-rules-panel ${selectedElement === "footer" ? "editor-selected" : ""}`} data-editor-key="footer" style={layoutStyle(layout.footer)} onClick={(event) => select(event, "footer")}>
          <div className="overlay-section-title"><Sparkles size={13} /> CUADERNO DE RESONANCIA · REGLAS DE REGALOS</div>
          <div className="overlay-rules">{oracleGiftRules.map((rule) => <span key={rule.gift}>✦ {rule.gift} = {rule.reading}</span>)}</div>
        </footer>
        <div className={`overlay-ticker ${selectedElement === "ticker" ? "editor-selected" : ""}`} data-editor-key="ticker" style={layoutStyle(layout.ticker)} onClick={(event) => select(event, "ticker")}><Sparkles size={14} /><span>{recentActivity ? `ACTIVIDAD RECIENTE · ${recentActivityText}` : recentActivityText}</span><i>EN VIVO</i></div>
        <div className={`overlay-fan-ticker ${selectedElement === "fanTicker" ? "editor-selected" : ""}`} data-editor-key="fanTicker" style={layoutStyle(layout.fanTicker)} onClick={(event) => select(event, "fanTicker")}><Users size={14} /><span>{upcomingConsultations}</span></div>
      </div>
    </main>
  );
}

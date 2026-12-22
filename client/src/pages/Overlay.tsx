import { useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { Heart, Radio, Sparkles, Users } from "lucide-react";
import { connectionLabel, initialMaraOverlayState, type MaraOverlayState } from "../mara-state";
import { oracleGiftRules, oracleIdentity } from "../oracle/OracleIdentity";
import { readOverlayLayout, type OverlayLayout, type OverlayLayoutKey } from "../overlay-layout";

const cardCatalog: Record<string, { title: string; image: string }> = {
  "EL ORIGEN": { title: "El Origen", image: "/assets/cards/01-el-origen.jpg" },
  "LA VISIÓN": { title: "La Visión", image: "/assets/cards/02-la-vision.jpg" },
  "LA ESENCIA": { title: "La Esencia", image: "/assets/cards/03-la-esencia.jpg" },
  "LA VOZ": { title: "La Voz", image: "/assets/cards/04-la-voz.jpg" },
};

function useOverlayState(livePreview: boolean) {
  const [state, setState] = useState<MaraOverlayState>(initialMaraOverlayState);
  useEffect(() => {
    if (livePreview) return;
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/lirien/state", { cache: "no-store" });
        if (response.ok && active) setState(await response.json());
      } catch { /* conserva el último estado durante el arranque */ }
    };
    load();
    const timer = window.setInterval(load, 700);
    return () => { active = false; window.clearInterval(timer); };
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
  return { left: `${item.x}%`, top: `${item.y}%`, width: `${item.width}%`, height: `${item.height}%`, opacity: item.visible ? item.opacity : 0, display: item.visible ? undefined : "none", transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined, filter: item.tone ? `hue-rotate(${item.tone}deg)` : undefined };
}

function cardForState(state: MaraOverlayState) {
  const key = String(state.activeGift || state.readingTitle || "EL ORIGEN").toUpperCase();
  return Object.entries(cardCatalog).find(([title]) => key.includes(title))?.[1] || cardCatalog["EL ORIGEN"];
}

export default function Overlay({ preview = false, stateOverride, layout: layoutOverride, onSelectElement, selectedElement }: { preview?: boolean; stateOverride?: MaraOverlayState; layout?: OverlayLayout; onSelectElement?: (key: OverlayLayoutKey) => void; selectedElement?: OverlayLayoutKey }) {
  const remoteState = useOverlayState(preview);
  const state = stateOverride || remoteState;
  const savedLayout = useOverlayLayout(preview);
  const layout = layoutOverride || savedLayout;
  const connected = state.connection === "connected";
  const card = cardForState(state);
  const select = (event: MouseEvent, key: OverlayLayoutKey) => { if (!onSelectElement) return; event.stopPropagation(); onSelectElement(key); };
  return (
    <main className={`mara-overlay-scene ${preview ? "mara-overlay-preview" : "mara-overlay-standalone"} animation-${state.animation}`}>
      <div className="overlay-noise" /><div className="overlay-scanline" />
      <header className={`overlay-brand ${selectedElement === "brand" ? "editor-selected" : ""}`} data-editor-key="brand" style={layoutStyle(layout.brand)} onClick={(event) => select(event, "brand")}>
        <img src="/assets/branding/agew-mark-logo-reference.png" alt="AGEW MARK" />
        <div><span>{oracleIdentity.publicName} : {oracleIdentity.descriptor}</span><small>de {oracleIdentity.sourceCompany} · {oracleIdentity.publicName} EN VIVO · TikTok LIVE · {state.username}</small></div>
        <div className={`overlay-live-state ${connected ? "is-connected" : ""}`}><Radio size={14} /> {connectionLabel(state.connection)}</div>
      </header>
      <section className={`overlay-hero ${selectedElement === "hero" ? "editor-selected" : ""}`} data-editor-key="hero" style={layoutStyle(layout.hero)} onClick={(event) => select(event, "hero")}>
        <div className="overlay-aura" /><div className="overlay-orbit orbit-a" /><div className="overlay-orbit orbit-b" /><div className="overlay-chip"><Sparkles size={13} /> HOLOGRAMA ACTIVO</div>
        <div className="mara-hologram" aria-label={oracleIdentity.hologramAlt}><div className="mara-hologram-particles" /><div className="mara-hologram-scan" /><img className="overlay-mara" src={oracleIdentity.hologramAsset} alt={oracleIdentity.hologramAlt} /><div className="mara-hologram-core" /></div>
        <div className="overlay-user"><span>{state.username}</span><small>{state.viewerCount || "—"} espectadores</small></div>
      </section>
      <section className="overlay-reading">
        <div className={`overlay-question ${selectedElement === "question" ? "editor-selected" : ""}`} data-editor-key="question" style={layoutStyle(layout.question)} onClick={(event) => select(event, "question")}><small>RESPONDIENDO A</small><strong>{state.activeUser}</strong><span>{state.activeEvent === "idle" ? "Vista previa del LIVE" : state.activeEvent}</span></div>
        <div className={`overlay-card ${selectedElement === "card" ? "editor-selected" : ""}`} data-editor-key="card" style={layoutStyle(layout.card)} onClick={(event) => select(event, "card")}><img className="overlay-card-image" src={card.image} alt={`Carta ${card.title}`} /><span>{state.cards ? `${state.cards} ${state.cards === 1 ? "CARTA" : "CARTAS"}` : "LECTURA"}</span><b>{state.readingTitle}</b></div>
        <div className={`overlay-response ${selectedElement === "response" ? "editor-selected" : ""}`} data-editor-key="response" style={layoutStyle(layout.response)} onClick={(event) => select(event, "response")}><h2>{oracleIdentity.responseLabel}:</h2><p>{state.readingText}</p></div>
      </section>
      <div className={`overlay-ticker ${selectedElement === "ticker" ? "editor-selected" : ""}`} data-editor-key="ticker" style={layoutStyle(layout.ticker)} onClick={(event) => select(event, "ticker")}><Sparkles size={14} /><span>{state.ticker}</span><i>EN VIVO</i></div>
      <div className={`overlay-fan-ticker ${selectedElement === "fanTicker" ? "editor-selected" : ""}`} data-editor-key="fanTicker" style={layoutStyle(layout.fanTicker)} onClick={(event) => select(event, "fanTicker")}><Heart size={14} fill="currentColor" /><span>{state.fanTicker}</span></div>
      <footer className={`overlay-footer ${selectedElement === "footer" ? "editor-selected" : ""}`} data-editor-key="footer" style={layoutStyle(layout.footer)} onClick={(event) => select(event, "footer")}><div className="overlay-rules"><div className="overlay-section-title"><Sparkles size={13} /> CUADERNO DE RESONANCIA</div>{oracleGiftRules.map((rule) => <span key={rule.gift}>✦ {rule.gift} · {rule.reading}</span>)}</div><div className="overlay-queue"><div className="overlay-section-title"><Users size={13} /> EN FILA</div>{state.queue.slice(0, 6).map((user, index) => <span key={`${user}-${index}`}><b>{index + 1}</b>{user}</span>)}</div></footer>
    </main>
  );
}

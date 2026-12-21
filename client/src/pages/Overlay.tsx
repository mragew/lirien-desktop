import { useEffect, useState } from "react";
import { Heart, Radio, Sparkles, Users } from "lucide-react";
import { connectionLabel, initialMaraOverlayState, type MaraOverlayState } from "../mara-state";

function useOverlayState(livePreview: boolean) {
  const [state, setState] = useState<MaraOverlayState>(initialMaraOverlayState);

  useEffect(() => {
    if (livePreview) return;
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/mara/state", { cache: "no-store" });
        if (response.ok && active) setState(await response.json());
      } catch {
        // El overlay conserva el último estado si MARA todavía está iniciando.
      }
    };
    load();
    const timer = window.setInterval(load, 700);
    return () => { active = false; window.clearInterval(timer); };
  }, [livePreview]);

  return [state, setState] as const;
}

export default function Overlay({ preview = false, stateOverride }: { preview?: boolean; stateOverride?: MaraOverlayState }) {
  const [remoteState] = useOverlayState(preview);
  const state = stateOverride || remoteState;
  const connected = state.connection === "connected";
  return (
    <main className={`mara-overlay-scene animation-${state.animation}`}>
      <div className="overlay-noise" />
      <div className="overlay-scanline" />
      <header className="overlay-brand">
        <img src="./assets/branding/mara-logo-final.jpg" alt="AGEW MARK" />
        <div><span>MARA : El Oráculo Digital</span><small>de AGEW MARK · MARA EN VIVO · TikTok LIVE · {state.username}</small></div>
        <div className={`overlay-live-state ${connected ? "is-connected" : ""}`}><Radio size={14} /> {connectionLabel(state.connection)}</div>
      </header>

      <section className="overlay-hero">
        <div className="overlay-aura" />
        <div className="overlay-orbit orbit-a" /><div className="overlay-orbit orbit-b" />
        <div className="overlay-chip"><Sparkles size={13} /> HOLOGRAMA ACTIVO</div>
        <img className="overlay-mara" src="./assets/references/mara-character-reference.png" alt="MARA holograma" />
        <div className="overlay-user"><span>{state.username}</span><small>{state.viewerCount || "—"} espectadores</small></div>
      </section>

      <section className="overlay-reading">
        <div className="overlay-question"><small>RESPONDIENDO A</small><strong>{state.activeUser}</strong><span>{state.activeEvent === "idle" ? "Vista previa del LIVE" : state.activeEvent}</span></div>
        <div className="overlay-card"><div className="overlay-card-glyph">◇</div><span>{state.cards ? `${state.cards} ${state.cards === 1 ? "CARTA" : "CARTAS"}` : "LECTURA"}</span><b>{state.readingTitle}</b></div>
        <div className="overlay-response"><h2>MARA RESPONDE:</h2><p>{state.readingText}</p></div>
      </section>

      <div className="overlay-ticker"><Sparkles size={14} /><span>{state.ticker}</span><i>EN VIVO</i></div>
      <div className="overlay-fan-ticker"><Heart size={14} fill="currentColor" /><span>{state.fanTicker}</span></div>

      <footer className="overlay-footer">
        <div className="overlay-rules"><div className="overlay-section-title"><Sparkles size={13} /> CUADRO DE LECTURAS</div><span>👤 SEGUIDOR · consejo breve</span><span>💗 1.000 TAPS · 1 carta</span><span>🌹 ROSITA · 1 carta</span><span>🫶 QUIÉREME · 2 cartas + Fan Club</span><span>❤️ CORAZÓN COREANO · 1 carta + 1 posición</span><span>🍩 ROSQUILLA · 2 cartas + 3 posiciones</span><span>💖 CORAZÓN CON LAS MANOS · 3 cartas + respuesta</span></div>
        <div className="overlay-queue"><div className="overlay-section-title"><Users size={13} /> EN FILA</div>{state.queue.slice(0, 6).map((user, index) => <span key={`${user}-${index}`}><b>{index + 1}</b>{user}</span>)}</div>
      </footer>
    </main>
  );
}

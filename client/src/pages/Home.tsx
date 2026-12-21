import { useEffect, useMemo, useState } from "react";
import { Activity, Check, Clipboard, ExternalLink, Eye, Info, Link2, LoaderCircle, Play, Radio, RefreshCw, Settings, Sparkles, Users, Wifi, WifiOff, Zap } from "lucide-react";
import Overlay from "./Overlay";
import { connectionLabel, initialMaraOverlayState, type MaraConnectionState, type MaraOverlayState } from "../mara-state";

type MaraStatus = {
  version: string;
  platform: string;
  voice: string;
  overlayUrl: string;
  overlayRunning?: boolean;
  tiktokConnected?: boolean;
  liveUsername?: string;
  connection?: MaraConnectionState;
  overlayPort?: number;
};
type GiftRule = { action: string; cards: number; queueMove: number; animation: string; response: boolean };
type GiftOption = { id: string; name: string; icon?: string; diamondCount?: number };

const defaultStatus: MaraStatus = { version: "1.0.4", platform: "Windows", voice: "Motor local preparado", overlayUrl: "http://127.0.0.1:8790/mara-overlay/index.html", overlayRunning: false, tiktokConnected: false, liveUsername: "@mragew.games", connection: "waiting", overlayPort: 8790 };

const testLabels: Record<string, string> = { chat: "chat", follow: "seguidor", taps: "1.000 taps", rosita: "Rosita", quiereMe: "Quiéreme", corazonCoreano: "Corazón coreano", rosquilla: "Rosquilla", corazonManos: "Corazón con las manos" };
const defaultGiftRules: Record<string, GiftRule> = { follow: { action: "preguntas simples ilimitadas", cards: 0, queueMove: 0, animation: "violet", response: true }, taps1000: { action: "persona activa aleatoria", cards: 1, queueMove: 0, animation: "scan", response: false }, rosita: { action: "lectura", cards: 1, queueMove: 0, animation: "rose", response: false }, quiereMe: { action: "lectura + Fan Club", cards: 2, queueMove: 0, animation: "heart", response: false }, corazonCoreano: { action: "lectura", cards: 1, queueMove: 1, animation: "rise", response: false }, rosquilla: { action: "lectura", cards: 2, queueMove: 3, animation: "gold", response: false }, corazonManos: { action: "lectura completa", cards: 3, queueMove: 0, animation: "burst", response: true } };

function localTestState(kind: string, previous: MaraOverlayState): MaraOverlayState {
  const data: Record<string, Partial<MaraOverlayState>> = {
    chat: { activeEvent: "NUEVA CONSULTA", activeUser: "@sofi.yang", ticker: "NUEVA CONSULTA · @sofi.yang · ¿Cómo va mi empresa?", cards: 0, readingTitle: "CONSEJO BREVE", readingText: "Tu pregunta queda recibida. Observa el siguiente paso que puedes ordenar hoy y avanza con calma, claridad y propósito.", animation: "scan" },
    follow: { activeEvent: "NUEVO SEGUIDOR", activeUser: "@nuevo.seguidor", ticker: "NUEVO SEGUIDOR · @nuevo.seguidor · MARA le da la bienvenida", cards: 0, readingTitle: "CONSEJO BREVE", readingText: "Gracias por acompañar el LIVE. Puedes hacer preguntas generales y recibir una orientación clara y amable.", animation: "violet" },
    taps: { activeEvent: "1.000 TAPS", activeUser: "@usuario.activo", ticker: "1.000 TAPS · MARA elige a @usuario.activo", cards: 1, readingTitle: "CARTA ALEATORIA", readingText: "MARA eligió una carta para esta persona activa del chat. La lectura abre una posibilidad para observar el siguiente paso.", animation: "scan" },
    rosita: { activeEvent: "ROSITA", activeUser: "@carlosm", activeGift: "Rosita", ticker: "ROSITA · @carlosm · 1 carta", cards: 1, readingTitle: "EL ORIGEN", readingText: "Esta carta invita a volver a la raíz de tu pregunta y reconocer qué intención merece más atención en este momento.", animation: "rose" },
    quiereMe: { activeEvent: "QUIÉREME · FAN CLUB", activeUser: "@sofi.yang", activeGift: "Quiéreme", ticker: "QUIÉREME · @sofi.yang · 2 cartas + Fan Club", fanTicker: "NUEVO MIEMBRO FAN CLUB · @sofi.yang · NIVEL 1", cards: 2, readingTitle: "DOS CARTAS", readingText: "La primera carta muestra el movimiento presente y la segunda señala la actitud que puede ayudarte a interpretar lo que viene.", animation: "heart" },
    corazonCoreano: { activeEvent: "CORAZÓN COREANO", activeUser: "@luisortiz", activeGift: "Corazón coreano", ticker: "CORAZÓN COREANO · @luisortiz · 1 carta · sube 1 posición", cards: 1, readingTitle: "UNA CARTA", readingText: "El movimiento de esta carta sugiere avanzar una posición con paciencia, sin forzar el resultado ni perder tu dirección.", animation: "rise" },
    rosquilla: { activeEvent: "ROSQUILLA", activeUser: "@mariana", activeGift: "Rosquilla", ticker: "ROSQUILLA · @mariana · 2 cartas · sube 3 posiciones", cards: 2, readingTitle: "DOS CARTAS", readingText: "Dos cartas muestran la tensión entre lo que estás dejando atrás y la decisión que puede abrir un camino más ordenado.", animation: "gold" },
    corazonManos: { activeEvent: "CORAZÓN CON LAS MANOS", activeUser: "@valentina", activeGift: "Corazón con las manos", ticker: "CORAZÓN CON LAS MANOS · @valentina · 3 cartas · respuesta automática", cards: 3, readingTitle: "LECTURA COMPLETA", readingText: "La lectura observa el contexto, la energía que está influyendo y la posibilidad que se abre. Toma lo que resuene contigo y úsalo como reflexión.", animation: "burst" },
  };
  return { ...previous, ...data[kind], timestamp: Date.now() };
}

export default function Home() {
  const [loading, setLoading] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [status, setStatus] = useState<MaraStatus>(defaultStatus);
  const [overlayState, setOverlayState] = useState<MaraOverlayState>(initialMaraOverlayState);
  const [liveInput, setLiveInput] = useState("@mragew.games");
  const [connecting, setConnecting] = useState(false);
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const [previewMode, setPreviewMode] = useState<"vertical" | "horizontal">("vertical");
  const [giftCatalog, setGiftCatalog] = useState<GiftOption[]>([]);
  const [giftRules, setGiftRules] = useState<Record<string, GiftRule>>(defaultGiftRules);
  const [giftSelections, setGiftSelections] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem("mara-gift-selections") || "{}"); } catch { return {}; } });
  const giftLabels: Record<string, string> = { follow: "Seguidor", taps1000: "1.000 taps", rosita: "Rosita", quiereMe: "Quiéreme / Fan Club", corazonCoreano: "Corazón coreano", rosquilla: "Rosquilla", corazonManos: "Corazón con las manos" };

  useEffect(() => {
    const splash = window.setTimeout(() => setLoading(false), 900);
    const desktop = window.maraDesktop;
    desktop?.getStatus?.().then((next) => { setStatus({ ...defaultStatus, ...next }); setLiveInput(next.liveUsername || "@mragew.games"); setOverlayState((previous) => ({ ...previous, username: next.liveUsername || previous.username, connection: next.connection || (next.tiktokConnected ? "connected" : "waiting") })); });
    desktop?.getGiftConfig?.().then((config) => { if (config) setGiftRules((previous) => ({ ...previous, ...config })); });
    const unsubscribe = desktop?.onEvent?.((event) => {
      const data = event.data || {};
      if (event.type === "connection") { const connection = data.connected ? "connected" : "disconnected"; setStatus((previous) => ({ ...previous, tiktokConnected: Boolean(data.connected), connection, liveUsername: data.username ? `@${String(data.username).replace(/^@/, "")}` : previous.liveUsername })); setOverlayState((previous) => ({ ...previous, connection, username: data.username ? `@${String(data.username).replace(/^@/, "")}` : previous.username, roomId: data.roomId ? String(data.roomId) : previous.roomId, timestamp: Date.now() })); setToast(data.connected ? `LIVE conectado: @${data.username}` : "LIVE desconectado."); }
      if (event.type === "connectionSearching") { setStatus((previous) => ({ ...previous, connection: "searching" })); setOverlayState((previous) => ({ ...previous, connection: "searching" })); }
      if (event.type === "connectionError" || event.type === "error") { setStatus((previous) => ({ ...previous, tiktokConnected: false, connection: data.reason === "offline" ? "offline" : "error" })); setOverlayState((previous) => ({ ...previous, connection: data.reason === "offline" ? "offline" : "error", ticker: String(data.message || "No se pudo conectar al LIVE."), timestamp: Date.now() })); setToast(String(data.message || "No se pudo conectar al LIVE.")); }
      if (["chat", "gift", "follow", "like", "share", "member", "viewers", "streamEnd"].includes(event.type)) { setOverlayState((previous) => ({ ...previous, ...localTestState(event.type === "gift" ? "rosita" : event.type === "chat" ? "chat" : event.type === "follow" ? "follow" : event.type === "streamEnd" ? "chat" : "taps", previous), viewerCount: Number(data.count || data.viewerCount || previous.viewerCount), chat: event.type === "chat" && data.comment ? [{ user: String(data.user || "usuario"), comment: String(data.comment) }, ...previous.chat].slice(0, 6) : previous.chat })); setToast(`Evento recibido: ${event.type.toUpperCase()}.`); }
    });
    return () => { unsubscribe?.(); window.clearTimeout(splash); };
  }, []);

  const previewState = useMemo(() => overlayState, [overlayState]);

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 3800); };
  const startOverlay = async () => { const next = await window.maraDesktop?.startOverlay?.(); if (next) setStatus((previous) => ({ ...previous, ...next, overlayRunning: true })); else setStatus((previous) => ({ ...previous, overlayRunning: true })); notify("Overlay activo para TikTok LIVE Studio."); };
  const restartOverlay = async () => { const next = await window.maraDesktop?.restartOverlay?.(); if (next) setStatus((previous) => ({ ...previous, ...next, overlayRunning: true })); notify("Servidor del overlay reiniciado."); };
  const connectLive = async () => { setConnecting(true); setStatus((previous) => ({ ...previous, connection: "searching" })); setOverlayState((previous) => ({ ...previous, connection: "searching", username: liveInput })); const result = await window.maraDesktop?.connectLive?.(liveInput); setConnecting(false); if (result?.connected) notify(`LIVE detectado: @${String(result.username || liveInput).replace(/^@/, "")}.`); else if (result?.error) notify(result.error); };
  const disconnectLive = async () => { await window.maraDesktop?.disconnectLive?.(); setStatus((previous) => ({ ...previous, tiktokConnected: false, connection: "disconnected" })); setOverlayState((previous) => ({ ...previous, connection: "disconnected" })); notify("Conexión LIVE desconectada."); };
  const runTest = async (kind: string) => { await window.maraDesktop?.testEvent?.(kind); setOverlayState((previous) => localTestState(kind, previous)); notify(`Prueba ejecutada: ${testLabels[kind] || kind}.`); };
  const copyOverlay = async () => { await navigator.clipboard?.writeText(status.overlayUrl); setCopied(true); window.setTimeout(() => setCopied(false), 1700); };
  const openOverlay = () => window.open(status.overlayUrl, "mara-overlay", "noopener,noreferrer");
  const loadGifts = async () => { const result = await window.maraDesktop?.getGifts?.(liveInput); if (result?.ok) { setGiftCatalog(result.gifts || []); notify(`${result.gifts?.length || 0} regalos reales cargados desde TikTok.`); } else notify(result?.error || "TikTok no devolvió regalos. Verifica que el usuario tenga LIVE."); };
  const updateGiftSelection = (key: string, value: string) => { const next = { ...giftSelections, [key]: value }; setGiftSelections(next); localStorage.setItem("mara-gift-selections", JSON.stringify(next)); const mapped = Object.fromEntries(Object.entries(next).filter(([, id]) => id).map(([ruleKey, id]) => [id, giftRules[ruleKey]])); window.maraDesktop?.setGiftConfig?.({ ...giftRules, ...mapped }); };

  if (loading) return <main className="mara-splash"><div className="splash-grid" /><div className="splash-card"><div className="splash-logo splash-logo-final"><img src="./assets/branding/mara-logo-final.jpg" alt="AGEW MARK" /></div><div className="splash-orb"><Sparkles size={27} /></div><p className="splash-eyebrow">AGEW MARK PRESENTA</p><h1>MARA-ADMIN</h1><h2>Centro de control holográfico</h2><div className="splash-progress"><span /></div><p className="splash-status"><LoaderCircle size={13} className="spin" /> Inicializando preview y overlay...</p></div></main>;

  return <main className="mara-admin">
    <header className="admin-header"><div className="brand-plate brand-plate-final"><img src="./assets/branding/mara-logo-final.jpg" alt="AGEW MARK" /></div><div><h1>MARA-ADMIN <span>1.0.4</span></h1><p>Centro de control · El Oráculo Digital de AGEW MARK</p></div><div className={`admin-live-pill ${status.connection === "connected" ? "connected" : ""}`}><Radio size={14} /> {connectionLabel(status.connection || "waiting")}</div><button className="admin-icon-button" onClick={() => setSettingsOpen(true)}><Settings size={16} /> CONFIGURACIÓN</button></header>
    <div className="admin-layout">
      <aside className="admin-controls">
        <div className="admin-panel-heading"><div><span className="eyebrow">CONTROL ROOM</span><h2>Datos del LIVE</h2></div><Activity size={18} /></div>
        <label className="admin-input-label">USUARIO LIVE<input value={liveInput} onChange={(event) => setLiveInput(event.target.value)} placeholder="@mragew.games" /></label>
        <div className="admin-actions"><button className="admin-primary" onClick={connectLive} disabled={connecting}><Wifi size={15} /> {connecting ? "BUSCANDO..." : "CONECTAR LIVE"}</button>{(status.tiktokConnected || status.connection === "searching") && <button className="admin-danger" onClick={disconnectLive}><WifiOff size={15} /> DESCONECTAR</button>}</div>
        <div className={`admin-status status-${status.connection || "waiting"}`}><span /> {connectionLabel(status.connection || "waiting")}<small>{status.tiktokConnected ? status.liveUsername : "Sin conexión activa"}</small></div>
        <div className="admin-divider" />
        <div className="admin-panel-heading compact"><div><span className="eyebrow">PRESET</span><h2>MARA Vertical TikTok</h2></div><Zap size={17} /></div>
        <p className="admin-copy">El preset controla datos, reglas y animaciones. No necesitas mover elementos manualmente.</p>
        <div className="preset-chip"><Sparkles size={14} /><span>Violeta holográfico<small>1080 × 1920 · responsive</small></span><Check size={15} /></div>
        <div className="admin-divider" />
        <div className="admin-panel-heading compact"><div><span className="eyebrow">REGALOS TIKTOK</span><h2>Acciones configurables</h2></div><Sparkles size={16} /></div>
        <p className="admin-copy">Carga el catálogo real de TikTok y elige qué regalo activa cada dinámica. El ID real queda asociado al motor LIVE.</p>
        <button className="admin-secondary" onClick={loadGifts}><RefreshCw size={14} /> {giftCatalog.length ? `${giftCatalog.length} REGALOS CARGADOS` : "CARGAR REGALOS DE TIKTOK"}</button>
        <div className="gift-config-list">{Object.entries(giftLabels).map(([key, label]) => <div className="gift-config-row" key={key}><label>{label}<small>{giftRules[key]?.cards || 0} cartas · +{giftRules[key]?.queueMove || 0} fila · {giftRules[key]?.animation}</small></label><select value={giftSelections[key] || ""} onChange={(event) => updateGiftSelection(key, event.target.value)}><option value="">Seleccionar regalo real…</option>{giftCatalog.map((gift) => <option value={gift.id} key={gift.id}>{gift.name}{gift.diamondCount ? ` · ${gift.diamondCount} monedas` : ""}</option>)}</select></div>)}</div>
        <div className="admin-divider" />
        <div className="admin-panel-heading compact"><div><span className="eyebrow">EVENTOS DE PRUEBA</span><h2>Simular en preview</h2></div><Play size={16} /></div>
        <div className="event-test-grid">{Object.entries(testLabels).map(([kind, label]) => <button key={kind} onClick={() => runTest(kind)}>{label}</button>)}</div>
        <div className="admin-divider" />
        <div className="admin-panel-heading compact"><div><span className="eyebrow">SERVIDOR OVERLAY</span><h2>{status.overlayRunning ? "Activo" : "Detenido"}</h2></div><Eye size={17} /></div>
        <p className="admin-copy">Esta es la escena que TikTok LIVE Studio cargará como fuente web.</p>
        <div className="overlay-url-small">{status.overlayUrl}</div>
        <div className="admin-actions"><button className="admin-secondary" onClick={startOverlay}><Play size={14} /> INICIAR</button><button className="admin-secondary" onClick={restartOverlay}><RefreshCw size={14} /> REINICIAR</button></div>
        <div className="admin-actions"><button className="admin-secondary" onClick={copyOverlay}>{copied ? <Check size={14} /> : <Clipboard size={14} />} {copied ? "COPIADA" : "COPIAR URL"}</button><button className="admin-secondary" onClick={openOverlay}><ExternalLink size={14} /> ABRIR</button></div>
      </aside>
      <section className={`admin-preview ${previewMode}`}><div className="preview-toolbar"><div><span className="eyebrow">VISTA PREVIA DEL OVERLAY</span><h2>Lo mismo que verá TikTok LIVE Studio</h2></div><div className="preview-switch"><button className={previewMode === "vertical" ? "active" : ""} onClick={() => setPreviewMode("vertical")}>VERTICAL</button><button className={previewMode === "horizontal" ? "active" : ""} onClick={() => setPreviewMode("horizontal")}>HORIZONTAL</button></div></div><div className="preview-stage"><Overlay preview stateOverride={previewState} /></div></section>
      <aside className="admin-telemetry"><div className="telemetry-card"><div className="admin-panel-heading compact"><div><span className="eyebrow">TELEMETRÍA</span><h2>Datos del stream</h2></div><Radio size={16} /></div><div className="metric"><span>USUARIO</span><b>{overlayState.username}</b></div><div className="metric"><span>ESPECTADORES</span><b>{overlayState.viewerCount || "—"}</b></div><div className="metric"><span>ÚLTIMO EVENTO</span><b>{overlayState.activeEvent}</b></div><div className="metric"><span>ANIMACIÓN</span><b>{overlayState.animation}</b></div></div><div className="telemetry-card"><div className="admin-panel-heading compact"><div><span className="eyebrow">ESTADO DE MARA</span><h2>Motor de lectura</h2></div><Sparkles size={16} /></div><div className="engine-state"><span className="engine-dot" /> Motor de eventos listo</div><div className="engine-state"><span className="engine-dot cyan" /> Preview sincronizado</div><div className="engine-state"><span className={`engine-dot ${status.overlayRunning ? "" : "muted"}`} /> Overlay {status.overlayRunning ? "servido" : "pendiente"}</div></div><div className="telemetry-card help-card"><Info size={16} /><p>Conecta un LIVE real o ejecuta una prueba. El evento pasa por el mismo motor y actualiza la preview y el overlay.</p></div></aside>
    </div>
    {toast && <div className="toast-message"><Check size={15} /> {toast}</div>}
    {settingsOpen && <div className="settings-backdrop" onClick={() => setSettingsOpen(false)}><section className="settings-panel" onClick={(event) => event.stopPropagation()}><div className="settings-head"><div><span className="eyebrow">CENTRO DE CONTROL</span><h2>Configuración de MARA-ADMIN</h2><p>TikTok es el flujo principal. La autorización OAuth oficial requiere credenciales de TikTok Developer; el usuario LIVE sin contraseña se mantiene únicamente para probar la recepción de eventos.</p></div><button className="close-settings" onClick={() => setSettingsOpen(false)}>×</button></div><div className="settings-note"><Info size={16} /><span>Para probar el conector, usa <b>@mragew.games</b> mientras esa cuenta esté transmitiendo. TikTok LIVE Studio cargará exclusivamente <b>/mara-overlay/index.html</b>, no el centro de control.</span></div></section></div>}
  </main>;
}

import { useEffect, useMemo, useState } from "react";
import { Activity, Check, Clipboard, ExternalLink, Eye, Info, Link2, LoaderCircle, Play, Radio, RefreshCw, Settings, ShieldCheck, Sparkles, Users, Wifi, WifiOff, Zap } from "lucide-react";
import Overlay from "./Overlay";
import { connectionLabel, initialMaraOverlayState, type MaraConnectionState, type MaraOverlayState } from "../mara-state";
import { oracleIdentity } from "../oracle/OracleIdentity";
import { publicAsset } from "../asset-url";

type MaraStatus = {
  version: string;
  platform: string;
  voice: string;
  overlayUrl: string;
  mobileOverlayUrl?: string;
  overlayRunning?: boolean;
  overlayError?: string;
  tiktokConnected?: boolean;
  serverState?: "stopped" | "starting" | "ready" | "error";
  presetState?: "ready" | "error";
  verticalWindowOpen?: boolean;
  outputResolution?: string;
  outputAspectRatio?: string;
  liveConnectionState?: MaraConnectionState;
  eventStreamReady?: boolean;
  liveUsername?: string;
  connection?: MaraConnectionState;
  overlayPort?: number;
  connectionMode?: "server" | "browser" | "socket" | "fallback";
  followerCount?: number;
  sessionState?: "idle" | "awaitingAuthorization" | "authorized" | "presetReady" | "serverStarting" | "serverReady" | "searchingLive" | "starting" | "live" | "experienceActive" | "ended" | "offline" | "stopped" | "error";
  preset?: string;
};
type GiftRule = { action: string; cards: number; queueMove: number; animation: string; response: boolean };
type GiftOption = { id: string; name: string; icon?: string; diamondCount?: number };
type LirienSettings = { voice: "local" | "silent"; responseMode: "brief" | "extended"; responseDuration: number; animationIntensity: "soft" | "standard" | "high"; fanClubEnabled: boolean; autoResponse: boolean; eventCooldown: number };

const defaultStatus: MaraStatus = { version: "1.0.4", platform: "Windows", voice: "Motor local preparado", overlayUrl: "http://127.0.0.1:8790/lirien-overlay/index.html", mobileOverlayUrl: "http://127.0.0.1:8790/lirien-overlay/mobile.html", overlayRunning: false, serverState: "stopped", presetState: "ready", verticalWindowOpen: false, outputResolution: "1080x1920", outputAspectRatio: "9:16", tiktokConnected: false, liveConnectionState: "waiting", eventStreamReady: true, liveUsername: "@mragew.games", connection: "waiting", connectionMode: "server", overlayPort: 8790, sessionState: "idle", preset: "lirien-vertical-1080x1920" };
const defaultLirienSettings: LirienSettings = { voice: "local", responseMode: "extended", responseDuration: 12, animationIntensity: "standard", fanClubEnabled: true, autoResponse: true, eventCooldown: 4 };

const giftNameInSpanish = (name: string) => {
  const normalized = name.toLowerCase();
  if (normalized.includes("rose") || normalized.includes("rosita") || normalized.includes("rosa")) return "Rosita";
  if (normalized.includes("finger heart") || normalized.includes("corazón coreano") || normalized.includes("heart")) return "Corazón coreano";
  if (normalized.includes("doughnut") || normalized.includes("donut") || normalized.includes("rosquilla")) return "Rosquilla";
  if (normalized.includes("hand heart") || normalized.includes("heart hands") || normalized.includes("manos")) return "Corazón con las manos";
  if (normalized.includes("like")) return "Me gusta";
  return name;
};

function visibleGiftOptions(gifts: GiftOption[]) {
  const relevant = gifts.filter((gift) => /rose|rosita|rosa|heart|coraz|finger|doughnut|donut|rosquilla|hand|manos|crown|corona|universe|universo|tik tok/i.test(gift.name));
  const source = relevant.length ? relevant : gifts.slice(0, 24);
  const seen = new Set<string>();
  return source.filter((gift) => { const key = gift.id || gift.name; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 32);
}

function eventGiftKind(name = "") {
  const normalized = name.toLowerCase();
  if (/rose|rosita|rosa/.test(normalized)) return "rosita";
  if (/doughnut|donut|rosquilla/.test(normalized)) return "rosquilla";
  if (/hand|manos/.test(normalized)) return "corazonManos";
  if (/heart|coraz|finger/.test(normalized)) return "corazonCoreano";
  return "rosita";
}

const testLabels: Record<string, string> = { chat: "chat", follow: "seguidor", taps: "2.000 taps", rosita: "Rosita", quiereMe: "Quiéreme", rosquilla: "Rosquilla", corazonManos: "Corazón en las manos" };
const defaultGiftRules: Record<string, GiftRule> = { follow: { action: "1 pregunta + 1 carta", cards: 1, queueMove: 0, animation: "violet", response: true }, taps2000: { action: "persona al azar · 1 pregunta + 1 carta", cards: 1, queueMove: 0, animation: "scan", response: true }, rosita: { action: "1 pregunta + 1 carta · subir 1 posición", cards: 1, queueMove: 1, animation: "rose", response: true }, quiereMe: { action: "1 pregunta + 2 cartas", cards: 2, queueMove: 0, animation: "heart", response: true }, rosquilla: { action: "1 pregunta + 2 cartas · subir 2 posiciones", cards: 2, queueMove: 2, animation: "gold", response: true }, corazonManos: { action: "1 pregunta + 3 cartas · lectura profunda", cards: 3, queueMove: 0, animation: "burst", response: true } };

function localTestState(kind: string, previous: MaraOverlayState): MaraOverlayState {
  const data: Record<string, Partial<MaraOverlayState>> = {
    chat: { activeEvent: "NUEVA CONSULTA", activeUser: "@sofi.yang", ticker: "NUEVA CONSULTA · @sofi.yang · ¿Cómo va mi empresa?", cards: 0, readingTitle: "CONSEJO BREVE", readingText: "Tu pregunta queda recibida. Observa el siguiente paso que puedes ordenar hoy y avanza con calma, claridad y propósito.", animation: "scan" },
      follow: { activeEvent: "NUEVO SEGUIDOR", activeUser: "@nuevo.seguidor", ticker: `NUEVO SEGUIDOR · @nuevo.seguidor · 1 pregunta + 1 carta`, cards: 1, activeGift: "Seguir", readingTitle: "UNA CARTA", readingText: "El seguimiento abre una pregunta y una carta para orientar el siguiente paso de esta persona.", animation: "violet" },
      taps: { activeEvent: "2.000 TAP TAPS", activeUser: "@usuario.activo", ticker: `2.000 TAP TAPS · ${oracleIdentity.publicName} selecciona una persona al azar`, cards: 1, activeGift: "2.000 tap tap", readingTitle: "UNA CARTA", readingText: "El bloque acumulado de 2.000 tap tap activa una pregunta y una carta para una persona elegible del LIVE.", animation: "scan" },
    rosita: { activeEvent: "ROSITA", activeUser: "@carlosm", activeGift: "Rosita", ticker: "ROSITA · @carlosm · 1 carta", cards: 1, readingTitle: "EL ORIGEN", readingText: "Esta carta invita a volver a la raíz de tu pregunta y reconocer qué intención merece más atención en este momento.", animation: "rose" },
    quiereMe: { activeEvent: "QUIÉREME · FAN CLUB", activeUser: "@sofi.yang", activeGift: "Quiéreme", ticker: "QUIÉREME · @sofi.yang · 2 cartas + Fan Club", fanTicker: "NUEVO MIEMBRO FAN CLUB · @sofi.yang · NIVEL 1", cards: 2, readingTitle: "DOS CARTAS", readingText: "La primera carta muestra el movimiento presente y la segunda señala la actitud que puede ayudarte a interpretar lo que viene.", animation: "heart" },
    corazonCoreano: { activeEvent: "CORAZÓN COREANO", activeUser: "@luisortiz", activeGift: "Corazón coreano", ticker: "CORAZÓN COREANO · @luisortiz · 1 carta · sube 1 posición", cards: 1, readingTitle: "UNA CARTA", readingText: "El movimiento de esta carta sugiere avanzar una posición con paciencia, sin forzar el resultado ni perder tu dirección.", animation: "rise" },
      rosquilla: { activeEvent: "ROSQUILLA", activeUser: "@mariana", activeGift: "Rosquilla", ticker: "ROSQUILLA · @mariana · 2 cartas · sube 2 posiciones", cards: 2, readingTitle: "DOS CARTAS", readingText: "Dos cartas muestran la tensión entre lo que estás dejando atrás y la decisión que puede abrir un camino más ordenado.", animation: "gold" },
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
  const [previewMode] = useState<"vertical">("vertical");
  const [giftCatalog, setGiftCatalog] = useState<GiftOption[]>([]);
  const [giftRules, setGiftRules] = useState<Record<string, GiftRule>>(defaultGiftRules);
  const [giftSelections, setGiftSelections] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem("mara-gift-selections") || "{}"); } catch { return {}; } });
  const [appSettings, setAppSettings] = useState<LirienSettings>(() => { try { return { ...defaultLirienSettings, ...JSON.parse(localStorage.getItem("lirien-settings") || "{}") }; } catch { return defaultLirienSettings; } });
  const [draftSettings, setDraftSettings] = useState<LirienSettings>(appSettings);
  const [connectionMode, setConnectionMode] = useState<"server" | "browser" | "socket" | "fallback">("server");
  const [tiktokAuth, setTiktokAuth] = useState<MaraTikTokAuthStatus>({ configured: false, connected: false });
  const [tiktokClientKey, setTiktokClientKey] = useState("");
  const [tiktokClientSecret, setTiktokClientSecret] = useState("");
  const [authSaving, setAuthSaving] = useState(false);
  const [authStarting, setAuthStarting] = useState(false);
  const giftLabels: Record<string, string> = { rosita: "Rosita", quiereMe: "Quiéreme / Fan Club", rosquilla: "Rosquilla", corazonManos: "Corazón con las manos" };
  const visibleGifts = useMemo(() => visibleGiftOptions(giftCatalog), [giftCatalog]);

  useEffect(() => {
    const splash = window.setTimeout(() => setLoading(false), 5000);
    const desktop = window.maraDesktop;
    desktop?.getStatus?.().then((next) => { const liveConnectionState = next.liveConnectionState || next.connection || (next.tiktokConnected ? "connected" : "waiting"); setStatus({ ...defaultStatus, ...next, liveConnectionState, connection: liveConnectionState }); setConnectionMode(next.connectionMode || "server"); setLiveInput(next.liveUsername || "@mragew.games"); setOverlayState((previous) => ({ ...previous, username: next.liveUsername || previous.username, followerCount: Number(next.followerCount || previous.followerCount || 0), connection: liveConnectionState })); });
    desktop?.getTikTokAuthStatus?.().then((auth) => { if (auth) setTiktokAuth(auth); });
    desktop?.getGiftConfig?.().then((config) => { if (config) setGiftRules((previous) => ({ ...previous, ...config })); });
    const unsubscribe = desktop?.onEvent?.((event) => {
      const data = (event.data || {}) as Record<string, any>;
      if (event.type === "connection") { const liveConnectionState = data.connected ? "connected" : "disconnected"; setStatus((previous) => ({ ...previous, tiktokConnected: Boolean(data.connected), liveConnectionState, connection: liveConnectionState, liveUsername: data.username ? `@${String(data.username).replace(/^@/, "")}` : previous.liveUsername })); setOverlayState((previous) => ({ ...previous, connection: liveConnectionState, username: data.username ? `@${String(data.username).replace(/^@/, "")}` : previous.username, roomId: data.roomId ? String(data.roomId) : previous.roomId, timestamp: Date.now() })); setToast(data.connected ? `LIVE conectado: @${data.username}` : "LIVE desconectado. El overlay sigue disponible."); }
      if (event.type === "connectionSearching") { setStatus((previous) => ({ ...previous, liveConnectionState: "searching", connection: "searching" })); setOverlayState((previous) => ({ ...previous, connection: "searching" })); }
      if (event.type === "serverState") { setStatus((previous) => ({ ...previous, serverState: data.state as MaraStatus["serverState"], preset: data.preset ? String(data.preset) : previous.preset, overlayRunning: data.state === "ready" ? true : previous.overlayRunning })); if (data.error) setToast(String(data.error)); }
      if (event.type === "verticalWindow") setStatus((previous) => ({ ...previous, verticalWindowOpen: Boolean(data.open), outputResolution: String(data.resolution || previous.outputResolution || "1080x1920"), outputAspectRatio: String(data.aspectRatio || previous.outputAspectRatio || "9:16") }));
      if (event.type === "sessionState") setStatus((previous) => ({ ...previous, sessionState: data.state as MaraStatus["sessionState"], preset: data.preset ? String(data.preset) : previous.preset, overlayRunning: data.overlayRunning == null ? previous.overlayRunning : Boolean(data.overlayRunning) }));
      if (event.type === "connectionError" || event.type === "error") { const liveConnectionState = data.reason === "offline" ? "offline" : "error"; setStatus((previous) => ({ ...previous, tiktokConnected: false, liveConnectionState, connection: liveConnectionState, eventStreamReady: true })); setOverlayState((previous) => ({ ...previous, connection: liveConnectionState, ticker: String(data.message || "No se pudo conectar al LIVE."), timestamp: Date.now() })); setToast(String(data.message || "No se pudo conectar al LIVE.")); }
      if (event.type === "streamEnd") { setStatus((previous) => ({ ...previous, tiktokConnected: false, liveConnectionState: "ended", connection: "ended", eventStreamReady: true })); setToast("LIVE finalizado. El overlay y las pruebas siguen disponibles."); }
      if (event.type === "tiktokAuth") { setTiktokAuth(data as unknown as MaraTikTokAuthStatus); setStatus((previous) => ({ ...previous, sessionState: data.connected ? "authorized" : "idle" })); }
      if (event.type === "tiktokAuthError") { if (data.auth) setTiktokAuth(data.auth as MaraTikTokAuthStatus); setStatus((previous) => ({ ...previous, sessionState: "idle" })); setToast(String(data.message || "No se completó la autorización de TikTok.")); }
      if (event.type === "tiktokAuthPending") { if (data.auth) setTiktokAuth(data.auth as MaraTikTokAuthStatus); setStatus((previous) => ({ ...previous, sessionState: "awaitingAuthorization" })); setToast("Se abrió TikTok para autorizar LIRIEN en el navegador."); }
      if (["chat", "gift", "follow", "like", "share", "member", "viewers", "streamEnd"].includes(event.type)) { setOverlayState((previous) => ({ ...previous, ...localTestState(event.type === "gift" ? eventGiftKind(String(data.gift || data.giftName || "")) : event.type === "chat" ? "chat" : event.type === "follow" ? "follow" : event.type === "streamEnd" ? "chat" : "taps", previous), viewerCount: event.type === "viewers" ? Number(data.count || data.viewerCount || previous.viewerCount) : previous.viewerCount, activity: [{ type: event.type, user: String(data.user || "@usuario"), gift: String(data.gift || ""), action: event.type === "gift" ? "Regla de regalo" : `${event.type} · sin cartas`, cards: event.type === "gift" ? Number(data.cards || 1) : 0, state: "Recibido", timestamp: Date.now() }, ...(previous.activity || [])].slice(0, 12), chat: event.type === "chat" && data.comment ? [{ user: String(data.user || "usuario"), comment: String(data.comment) }, ...previous.chat].slice(0, 6) : previous.chat })); setToast(`Evento recibido: ${event.type.toUpperCase()}.`); }
    });
    return () => { unsubscribe?.(); window.clearTimeout(splash); };
  }, []);

  const previewState = useMemo(() => overlayState, [overlayState]);

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 3800); };
  const startOverlay = async () => { const next = await window.maraDesktop?.startOverlay?.(); if (next) { setStatus((previous) => ({ ...previous, ...next, overlayRunning: Boolean(next.overlayRunning) })); notify(next.overlayError || (next.overlayRunning ? "Overlay activo para TikTok LIVE Studio." : "No se pudo iniciar el overlay.")); } };
  const restartOverlay = async () => { const next = await window.maraDesktop?.restartOverlay?.(); if (next) { setStatus((previous) => ({ ...previous, ...next, overlayRunning: Boolean(next.overlayRunning) })); notify(next.overlayError || (next.overlayRunning ? "Servidor del overlay reiniciado." : "No se pudo reiniciar el overlay.")); } };
  const openVerticalWindow = async () => { const next = await window.maraDesktop?.openVerticalWindow?.(); if (next) { setStatus((previous) => ({ ...previous, ...next })); notify(next.ok ? "Ventana vertical 9:16 abierta para captura." : "No se pudo abrir la ventana vertical."); } };
  const closeVerticalWindow = async () => { const next = await window.maraDesktop?.closeVerticalWindow?.(); if (next) { setStatus((previous) => ({ ...previous, ...next })); notify("Ventana vertical cerrada; el Browser Source sigue disponible."); } };
  const connectLive = async () => { if (!tiktokAuth.connected) { notify("Autoriza primero tu cuenta de TikTok para iniciar la experiencia."); return; } setConnecting(true); setStatus((previous) => ({ ...previous, sessionState: "starting", liveConnectionState: "searching", connection: "searching" })); setOverlayState((previous) => ({ ...previous, connection: "searching", username: liveInput })); const result = await window.maraDesktop?.connectLive?.(liveInput); setConnecting(false); if (result?.connected) notify(`Experiencia LIRIEN activa en LIVE: @${String(result.username || liveInput).replace(/^@/, "")}.`); else if (result?.error) notify(result.error); };
  const disconnectLive = async () => { const result = await window.maraDesktop?.disconnectLive?.() as { connected?: boolean; sessionState?: MaraStatus["sessionState"] } | undefined; setStatus((previous) => ({ ...previous, tiktokConnected: false, sessionState: result?.sessionState || (tiktokAuth.connected ? "authorized" : "stopped"), liveConnectionState: "disconnected", connection: "disconnected", eventStreamReady: true })); setOverlayState((previous) => ({ ...previous, connection: "disconnected" })); notify("LIVE desconectado. La autorización y el preset quedan disponibles para volver a iniciar."); };
  const runTest = async (kind: string) => { await window.maraDesktop?.testEvent?.(kind); setOverlayState((previous) => { const next = localTestState(kind, previous); if (appSettings.responseMode === "brief") return { ...next, readingText: `${next.readingText.split(".")[0]}.` }; return next; }); notify(`Prueba ejecutada: ${testLabels[kind] || kind}.`); };
  const openSettings = () => { setDraftSettings(appSettings); setSettingsOpen(true); };
  const saveSettings = () => { setAppSettings(draftSettings); localStorage.setItem("lirien-settings", JSON.stringify(draftSettings)); setSettingsOpen(false); notify("Configuración de LIRIEN guardada para las pruebas y el próximo LIVE."); };
  const resetSettings = () => setDraftSettings(defaultLirienSettings);
  const copyOverlay = async () => { await navigator.clipboard?.writeText(status.overlayUrl); setCopied(true); window.setTimeout(() => setCopied(false), 1700); };
  const openOverlay = () => window.open(status.overlayUrl, "lirien-overlay", "noopener,noreferrer");
  const loadGifts = async () => { const result = await window.maraDesktop?.getGifts?.(liveInput); if (result?.ok) { setGiftCatalog(result.gifts || []); notify(`${visibleGiftOptions(result.gifts || []).length} regalos relevantes filtrados del catálogo real.`); } else notify(result?.error || "TikTok no devolvió regalos. Verifica que el usuario tenga LIVE."); };
  const updateGiftSelection = (key: string, value: string) => { const next = { ...giftSelections, [key]: value }; setGiftSelections(next); localStorage.setItem("mara-gift-selections", JSON.stringify(next)); const mapped = Object.fromEntries(Object.entries(next).filter(([, id]) => id).map(([ruleKey, id]) => [id, giftRules[ruleKey]])); window.maraDesktop?.setGiftConfig?.({ ...giftRules, ...mapped }); };
  const changeConnectionMode = async (mode: "server" | "browser" | "socket" | "fallback") => { setConnectionMode(mode); await window.maraDesktop?.setConnectionMode?.(mode); setStatus((previous) => ({ ...previous, connectionMode: mode })); notify(`Transporte seleccionado: ${mode === "server" ? "Server" : mode === "browser" ? "Browser" : mode === "socket" ? "Socket" : "Fallback local"}.`); };
  const saveTikTokCredentials = async () => { if (!tiktokClientKey.trim() || !tiktokClientSecret.trim()) { notify("Escribe el Client Key y el Client Secret de TikTok Developer."); return; } setAuthSaving(true); const result = await window.maraDesktop?.configureTikTokAuth?.({ clientKey: tiktokClientKey.trim(), clientSecret: tiktokClientSecret.trim() }); setAuthSaving(false); if (result?.auth) setTiktokAuth(result.auth); if (result?.ok) { setTiktokClientSecret(""); notify("Credenciales guardadas de forma cifrada en este equipo."); } else notify(result?.error || "No se pudieron guardar las credenciales."); };
  const authorizeTikTok = async () => { if (!tiktokAuth.configured) { notify("Configura primero las credenciales de TikTok Developer en este panel."); return; } setAuthStarting(true); setStatus((previous) => ({ ...previous, sessionState: "awaitingAuthorization" })); const result = await window.maraDesktop?.startTikTokAuth?.(); setAuthStarting(false); if (result?.auth) setTiktokAuth(result.auth); if (result?.error) { setStatus((previous) => ({ ...previous, sessionState: "idle" })); notify(result.error); } else if (result?.pending) notify("Se abrió TikTok en el navegador. Autoriza LIRIEN y vuelve aquí."); };
  const cancelTikTokAuth = async () => { const next = await window.maraDesktop?.cancelTikTokAuth?.(); if (next) setTiktokAuth(next); setStatus((previous) => ({ ...previous, sessionState: "idle" })); notify("Autorización de TikTok cancelada."); };
  const logoutTikTok = async () => { const next = await window.maraDesktop?.logoutTikTok?.(); if (next) setTiktokAuth(next); setStatus((previous) => ({ ...previous, sessionState: "idle", tiktokConnected: false, liveConnectionState: "disconnected", connection: "disconnected" })); notify("Autorización de TikTok retirada de LIRIEN."); };

  if (loading) return <main className="mara-splash"><div className="splash-grid" /><div className="splash-card"><div className="splash-orb"><span className="splash-ring ring-one" /><span className="splash-ring ring-two" /><img src={publicAsset("assets/lirien-hologram-approved.png")} alt="Holograma de LIRIEN" /></div><p className="splash-eyebrow">{oracleIdentity.sourceCompany} PRESENTA</p><h1>{oracleIdentity.publicName}</h1><h2>{oracleIdentity.descriptor}</h2><div className="splash-company">AGEW MARK</div><div className="splash-progress"><span /></div><p className="splash-status"><LoaderCircle size={13} className="spin" /> Inicializando LIRIEN Desktop...</p></div></main>;

  return <main className="mara-admin">
    <header className="admin-header"><div className="brand-plate brand-plate-final"><img src="./assets/branding/agew-mark-logo-reference.png" alt="AGEW MARK" /></div><div><h1>{oracleIdentity.publicName} <span>{oracleIdentity.version}</span></h1><p>Centro de control · {oracleIdentity.descriptor}</p></div><div className={`admin-live-pill ${status.liveConnectionState === "connected" ? "connected" : ""}`}><Radio size={14} /> LIVE: {connectionLabel(status.liveConnectionState || "waiting")}</div><button className="admin-icon-button editor-launch-button" onClick={() => { window.location.hash = "#/design-editor"; }}><Sparkles size={16} /> EDITAR OVERLAY</button><button className="admin-icon-button" onClick={openSettings}><Settings size={16} /> CONFIGURACIÓN</button></header>
    <div className="state-strip"><div className={`state-chip ${status.presetState === "ready" ? "state-good" : "state-muted"}`}><span /> <b>PRESET</b><small>{status.presetState === "ready" ? "LISTO" : "ERROR"}</small></div><div className={`state-chip ${status.serverState === "ready" ? "state-good" : status.serverState === "error" ? "state-live-error" : "state-muted"}`}><span /> <b>SERVIDOR</b><small>{status.serverState === "ready" ? "LISTO" : status.serverState === "starting" ? "INICIANDO" : status.serverState === "error" ? "ERROR" : "DETENIDO"}</small></div><div className={`state-chip ${status.overlayRunning ? "state-good" : "state-muted"}`}><span /> <b>OVERLAY</b><small>{status.overlayRunning ? "ACTIVO" : "DETENIDO"}</small></div><div className={`state-chip state-live-${status.liveConnectionState || "waiting"}`}><span /> <b>TIKTOK LIVE</b><small>{connectionLabel(status.liveConnectionState || "waiting").toUpperCase()}</small></div><div className={`state-chip ${status.eventStreamReady ? "state-good" : "state-muted"}`}><span /> <b>MOTOR DE EVENTOS</b><small>{status.eventStreamReady ? "LISTO" : "INICIANDO"}</small></div></div>
    <div className="admin-layout">
      <aside className="admin-controls">
        <div className="admin-panel-heading"><div><span className="eyebrow">CONTROL ROOM</span><h2>Datos del LIVE</h2></div><Activity size={18} /></div>
        <label className="admin-input-label">USUARIO LIVE<input value={liveInput} onChange={(event) => setLiveInput(event.target.value)} placeholder="@mragew.games" /></label>
        <div className={`auth-card ${tiktokAuth.connected ? "auth-connected" : ""}`}><div><span className="eyebrow">AUTORIZACIÓN TIKTOK</span><b>{tiktokAuth.connected ? `Cuenta autorizada ${tiktokAuth.username || ""}` : tiktokAuth.pending ? "Autorización pendiente" : "Cuenta no autorizada"}</b><small>{tiktokAuth.configured ? "OAuth 2.0 + PKCE · sin contraseña ni cookies en LIRIEN" : "Configura las credenciales de la app TikTok para activar Login Kit"}</small></div>{tiktokAuth.connected ? <button className="admin-secondary" onClick={logoutTikTok}>SALIR</button> : tiktokAuth.pending ? <button className="admin-secondary" onClick={cancelTikTokAuth}>CANCELAR</button> : tiktokAuth.configured ? <button className="admin-primary" onClick={authorizeTikTok} disabled={authStarting}><ShieldCheck size={14} /> {authStarting ? "ABRIENDO TIKTOK..." : "AUTORIZAR"}</button> : <div className="auth-credentials"><input className="admin-input" value={tiktokClientKey} onChange={(event) => setTiktokClientKey(event.target.value)} placeholder="Client Key" autoComplete="off" /><input className="admin-input" type="password" value={tiktokClientSecret} onChange={(event) => setTiktokClientSecret(event.target.value)} placeholder="Client Secret" autoComplete="new-password" /><button className="admin-primary" onClick={saveTikTokCredentials} disabled={authSaving}>{authSaving ? "GUARDANDO..." : "GUARDAR Y CONTINUAR"}</button></div>}</div>
        <label className="admin-input-label">TRANSPORTE DE EVENTOS<div className="server-mode-card"><b>SERVER</b><small>Servidor local LIRIEN + conexión LIVE. El fallback técnico se mantiene interno.</small></div></label>
        <div className="admin-actions"><button className="admin-primary" onClick={connectLive} disabled={connecting || !tiktokAuth.connected}><Wifi size={15} /> {connecting ? "INICIANDO EXPERIENCIA..." : "CONECTAR LIVE"}</button>{(status.tiktokConnected || status.connection === "searching") && <button className="admin-danger" onClick={disconnectLive}><WifiOff size={15} /> DESCONECTAR</button>}</div>
        <div className={`admin-status status-${status.liveConnectionState || "waiting"}`}><span /> {connectionLabel(status.liveConnectionState || "waiting")}<small>{status.tiktokConnected ? status.liveUsername : "Overlay independiente"}</small></div>
        <div className="admin-divider" />
        <div className="admin-panel-heading compact"><div><span className="eyebrow">PRESET</span><h2>{oracleIdentity.publicName} Vertical TikTok</h2></div><Zap size={17} /></div>
        <p className="admin-copy">El preset está cargado antes del LIVE y controla la experiencia pública. La administración permanece en este Control Room.</p>
        <div className="preset-chip"><Sparkles size={14} /><span>Violeta holográfico<small>1080 × 1920 · {status.preset || "lirien-vertical-1080x1920"}</small></span>{status.presetState === "ready" ? <Check size={15} /> : <LoaderCircle size={15} className="spin" />}</div>
        <div className="admin-divider" />
        <div className="admin-panel-heading compact"><div><span className="eyebrow">REGALOS TIKTOK</span><h2>Acciones configurables</h2></div><Sparkles size={16} /></div>
        <p className="admin-copy">Seguidor y taps no son regalos ni generan cartas. Solo los regalos configurados —como Rosita y los demás— activan consultas y lecturas.</p>
        <button className="admin-secondary" onClick={loadGifts}><RefreshCw size={14} /> {giftCatalog.length ? `${giftCatalog.length} REGALOS CARGADOS` : "CARGAR REGALOS DE TIKTOK"}</button>
        <div className="gift-config-list">{Object.entries(giftLabels).map(([key, label]) => <div className="gift-config-row" key={key}><label>{label}<small>{giftRules[key]?.cards || 0} cartas · +{giftRules[key]?.queueMove || 0} fila · {giftRules[key]?.animation}</small></label><select value={giftSelections[key] || ""} onChange={(event) => updateGiftSelection(key, event.target.value)}><option value="">Seleccionar regalo real…</option>{visibleGifts.map((gift) => <option value={gift.id} key={gift.id}>{giftNameInSpanish(gift.name)}{gift.diamondCount ? ` · ${gift.diamondCount} monedas` : ""}</option>)}</select></div>)}</div>
        <div className="admin-divider" />
        <div className="admin-panel-heading compact"><div><span className="eyebrow">EVENTOS DE PRUEBA</span><h2>Simular en preview</h2></div><Play size={16} /></div>
        <div className="event-test-grid">{Object.entries(testLabels).map(([kind, label]) => <button key={kind} onClick={() => runTest(kind)}>{label}</button>)}</div>
        <div className="admin-divider" />
        <div className="admin-panel-heading compact"><div><span className="eyebrow">SERVIDOR OVERLAY</span><h2>{status.overlayRunning ? "Activo" : "Detenido"}</h2></div><Eye size={17} /></div>
        <p className="admin-copy">El servidor local prepara la escena que TikTok LIVE Studio cargará como Browser Source o mediante captura de ventana.</p>{status.overlayError && <div className="admin-status status-error"><span /> {status.overlayError}</div>}
        <div className="overlay-url-small"><b>Browser Source / LIVE Studio</b>{status.overlayUrl}<b>Ventana independiente</b>{status.outputResolution} · {status.outputAspectRatio} · {status.verticalWindowOpen ? "ABIERTA" : "CERRADA"}<b>Vista móvil</b>{status.mobileOverlayUrl || `${status.overlayUrl.replace("/index.html", "")}/mobile.html`}</div>
        <div className="admin-actions"><button className="admin-secondary" onClick={startOverlay}><Play size={14} /> INICIAR</button><button className="admin-secondary" onClick={restartOverlay}><RefreshCw size={14} /> REINICIAR</button></div>
        <div className="admin-actions"><button className="admin-primary" onClick={openVerticalWindow} disabled={status.verticalWindowOpen}><Eye size={14} /> {status.verticalWindowOpen ? "VENTANA ABIERTA" : "ABRIR VENTANA 9:16"}</button>{status.verticalWindowOpen && <button className="admin-danger" onClick={closeVerticalWindow}>CERRAR VENTANA</button>}</div>
        <div className="admin-actions"><button className="admin-secondary" onClick={copyOverlay}>{copied ? <Check size={14} /> : <Clipboard size={14} />} {copied ? "COPIADA" : "COPIAR URL"}</button><button className="admin-secondary" onClick={openOverlay}><ExternalLink size={14} /> ABRIR</button></div>
      </aside>
      <section className={`admin-preview ${previewMode}`}><div className="preview-toolbar"><div><span className="eyebrow">VISTA PREVIA VERTICAL DEL OVERLAY</span><h2>La misma escena que verá TikTok LIVE Studio</h2></div><div className="preview-lock">9:16 · VERTICAL</div></div><div className="preview-stage"><Overlay preview stateOverride={previewState} /></div></section>
      <aside className="admin-telemetry"><div className="telemetry-card"><div className="admin-panel-heading compact"><div><span className="eyebrow">TELEMETRÍA</span><h2>Datos del stream</h2></div><Radio size={16} /></div><div className="metric"><span>USUARIO</span><b>{overlayState.username}</b></div><div className="metric"><span>SEGUIDORES</span><b>{overlayState.followerCount || "—"}</b></div><div className="metric"><span>ESPECTADORES</span><b>{overlayState.viewerCount || "—"}</b></div><div className="metric"><span>ÚLTIMO EVENTO</span><b>{overlayState.activeEvent}</b></div><div className="metric"><span>ANIMACIÓN</span><b>{overlayState.animation}</b></div></div><div className="telemetry-card activity-monitor"><div className="admin-panel-heading compact"><div><span className="eyebrow">ACTIVIDAD DEL OVERLAY</span><h2>Lo que está sucediendo</h2></div><Activity size={16} /></div><div className="activity-preview"><Overlay preview stateOverride={overlayState} /></div>{(overlayState.activity || []).slice(0, 4).map((item, index) => <div className="activity-row" key={`${item.timestamp}-${index}`}><span className="activity-dot" /><div><b>{item.gift || item.type.toUpperCase()}</b><small>{item.user} · {item.action || "Evento recibido"}</small></div><em>{item.cards ? `${item.cards} carta${item.cards === 1 ? "" : "s"}` : "sin cartas"}</em></div>)}</div><div className="telemetry-card"><div className="admin-panel-heading compact"><div><span className="eyebrow">ESTADO DE LIRIEN</span><h2>Motor de lectura</h2></div><Sparkles size={16} /></div><div className="engine-state"><span className="engine-dot" /> Motor de eventos listo</div><div className="engine-state"><span className="engine-dot cyan" /> Preview sincronizado</div><div className="engine-state"><span className={`engine-dot ${status.overlayRunning ? "" : "muted"}`} /> Overlay {status.overlayRunning ? "servido" : "pendiente"}</div></div><div className="telemetry-card help-card"><Info size={16} /><p>Conecta un LIVE real o ejecuta una prueba. El evento pasa por el mismo motor y actualiza la preview, el monitor y el overlay.</p></div></aside>
    </div>
    {toast && <div className="toast-message"><Check size={15} /> {toast}</div>}
    {settingsOpen && <div className="settings-backdrop" onClick={() => setSettingsOpen(false)}><section className="settings-panel settings-panel-wide" onClick={(event) => event.stopPropagation()}><div className="settings-head"><div><span className="eyebrow">PASO 7 · CONFIGURACIÓN DE PRODUCCIÓN</span><h2>Configuración de LIRIEN</h2><p>Estos valores se guardan en este equipo y se aplican a las pruebas de preview y al próximo LIVE.</p></div><button className="close-settings" onClick={() => setSettingsOpen(false)}>×</button></div><div className="settings-grid"><label className="settings-field">MODO DE VOZ<select value={draftSettings.voice} onChange={(event) => setDraftSettings((previous) => ({ ...previous, voice: event.target.value as LirienSettings["voice"] }))}><option value="local">Motor local preparado</option><option value="silent">Sin voz · solo texto</option></select><small>La voz real se conectará cuando se integre el módulo TTS.</small></label><label className="settings-field">TIPO DE RESPUESTA<select value={draftSettings.responseMode} onChange={(event) => setDraftSettings((previous) => ({ ...previous, responseMode: event.target.value as LirienSettings["responseMode"] }))}><option value="extended">Respuesta extensa</option><option value="brief">Consejo breve</option></select><small>Afecta el texto mostrado en las pruebas.</small></label><label className="settings-field">DURACIÓN DE RESPUESTA <b>{draftSettings.responseDuration} s</b><input type="range" min="5" max="30" step="1" value={draftSettings.responseDuration} onChange={(event) => setDraftSettings((previous) => ({ ...previous, responseDuration: Number(event.target.value) }))} /><small>Tiempo objetivo de permanencia de la lectura.</small></label><label className="settings-field">INTENSIDAD DE ANIMACIÓN<select value={draftSettings.animationIntensity} onChange={(event) => setDraftSettings((previous) => ({ ...previous, animationIntensity: event.target.value as LirienSettings["animationIntensity"] }))}><option value="soft">Suave</option><option value="standard">Estándar</option><option value="high">Alta</option></select><small>Preset visual para la operación del overlay.</small></label><label className="settings-check"><input type="checkbox" checked={draftSettings.fanClubEnabled} onChange={(event) => setDraftSettings((previous) => ({ ...previous, fanClubEnabled: event.target.checked }))} /><span><b>Activar Fan Club</b><small>Permite mostrar la cinta de miembros.</small></span></label><label className="settings-check"><input type="checkbox" checked={draftSettings.autoResponse} onChange={(event) => setDraftSettings((previous) => ({ ...previous, autoResponse: event.target.checked }))} /><span><b>Respuesta automática</b><small>Disponible para reglas configuradas.</small></span></label><label className="settings-field">ENFRIAMIENTO ENTRE EVENTOS <b>{draftSettings.eventCooldown} s</b><input type="range" min="0" max="15" step="1" value={draftSettings.eventCooldown} onChange={(event) => setDraftSettings((previous) => ({ ...previous, eventCooldown: Number(event.target.value) }))} /><small>Evita encadenar lecturas sin pausa.</small></label></div><div className="settings-note"><Info size={16} /><span>TikTok LIVE Studio cargará exclusivamente <b>/lirien-overlay/index.html</b>. No se solicitan contraseñas ni cookies de TikTok.</span></div><div className="settings-actions"><button className="admin-secondary" onClick={resetSettings}>RESTAURAR PREDETERMINADOS</button><button className="admin-primary" onClick={saveSettings}>GUARDAR CONFIGURACIÓN</button></div></section></div>}
  </main>;
}

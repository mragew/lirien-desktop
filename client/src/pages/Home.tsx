import { useEffect, useMemo, useState } from "react";
import {
  Activity, Bell, Check, Clipboard, Eye, Gift, Heart, Info, Link2,
  LoaderCircle, Mic2, Play, Radio, Settings, Sparkles, Users, Wifi,
  WifiOff, X, Zap,
} from "lucide-react";

type MaraStatus = {
  version: string;
  platform: string;
  voice: string;
  overlayUrl: string;
  overlayRunning?: boolean;
  tiktokConnected?: boolean;
  liveUsername?: string;
};

const events = [
  "NUEVO SEGUIDOR · @nombre",
  "ÚLTIMO REGALO · ROSITA · @nombre",
  "1.000 TAPS · MARA ELIGE A @nombre",
  "NUEVA CONSULTA · @sofi.yang",
];
const queue = ["@carlosm", "@sofi.yang", "@luisortiz", "@mariana", "@diegom", "@valentina"];

const defaultStatus: MaraStatus = {
  version: "1.0.2",
  platform: "Windows",
  voice: "Motor local preparado",
  overlayUrl: "http://127.0.0.1:8790/mara-overlay",
  overlayRunning: false,
  tiktokConnected: false,
  liveUsername: "@mragew.games",
};

export default function Home() {
  const [eventIndex, setEventIndex] = useState(0);
  const [blink, setBlink] = useState(false);
  const [voice, setVoice] = useState(false);
  const [loading, setLoading] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [status, setStatus] = useState<MaraStatus>(defaultStatus);
  const [testMessage, setTestMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [liveInput, setLiveInput] = useState("@mragew.games");
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    const ticker = window.setInterval(() => setEventIndex((value) => (value + 1) % events.length), 4200);
    const blinkTimer = window.setInterval(() => {
      setBlink(true);
      window.setTimeout(() => setBlink(false), 170);
    }, 4100);
    const splashTimer = window.setTimeout(() => setLoading(false), 1250);
    const desktop = window.maraDesktop;
    if (desktop?.getStatus) desktop.getStatus().then((next) => { setStatus({ ...defaultStatus, ...next }); if (next.liveUsername) setLiveInput(next.liveUsername); });
    const unsubscribe = desktop?.onEvent?.((event) => {
      const data = event.data || {};
      if (event.type === "connection") { setStatus((previous) => ({ ...previous, tiktokConnected: Boolean(data.connected), liveUsername: data.username ? `@${String(data.username).replace(/^@/, "")}` : previous.liveUsername })); setTestMessage(data.connected ? `Conectado al LIVE de @${data.username}.` : "Conexión LIVE cerrada."); }
      if (event.type === "connectionError" || event.type === "error") setTestMessage(String(data.message || "TikTok no respondió al conectar."));
      if (["chat", "gift", "follow", "like", "share"].includes(event.type)) { setEventIndex((value) => (value + 1) % events.length); setTestMessage(`Evento recibido: ${event.type.toUpperCase()}.`); }
    });
    return () => { unsubscribe?.(); window.clearInterval(ticker); window.clearInterval(blinkTimer); window.clearTimeout(splashTimer); };
  }, []);

  const currentEvent = useMemo(() => events[eventIndex], [eventIndex]);

  const startOverlay = async () => {
    const next = await window.maraDesktop?.startOverlay?.();
    if (next) setStatus((previous) => ({ ...previous, ...next, overlayRunning: true }));
    else setStatus((previous) => ({ ...previous, overlayRunning: true }));
    setTestMessage("Overlay local activo y listo para añadirlo como fuente web en TikTok LIVE Studio.");
  };

  const testEvent = async (kind: string) => {
    await window.maraDesktop?.testEvent?.(kind);
    setTestMessage(`Prueba enviada: ${kind}. MARA está lista para mostrar el evento en pantalla.`);
    setEventIndex((value) => (value + 1) % events.length);
  };

  const copyOverlay = async () => {
    await navigator.clipboard?.writeText(status.overlayUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const connectLive = async () => {
    setConnecting(true);
    const result = await window.maraDesktop?.connectLive?.(liveInput);
    setConnecting(false);
    if (result?.connected) { const username = `@${String(result.username || liveInput).replace(/^@/, "")}`; setStatus((previous) => ({ ...previous, tiktokConnected: true, liveUsername: username })); setTestMessage(`LIVE detectado: ${username}.`); }
    else if (result?.error) setTestMessage(result.error);
  };

  const disconnectLive = async () => { await window.maraDesktop?.disconnectLive?.(); setStatus((previous) => ({ ...previous, tiktokConnected: false })); setTestMessage("Conexión LIVE desconectada."); };

  if (loading) {
    return (
      <main className="mara-splash">
        <div className="splash-grid" />
        <div className="splash-card">
          <div className="splash-logo splash-logo-final"><img src="./assets/branding/mara-logo-final.jpg" alt="AGEW MARK" /></div>
          <div className="splash-orb"><Sparkles size={27} /></div>
          <p className="splash-eyebrow">AGEW MARK PRESENTA</p>
          <h1>MARA</h1>
          <h2>El Oráculo Digital</h2>
          <div className="splash-progress"><span /></div>
          <p className="splash-status"><LoaderCircle size={13} className="spin" /> Inicializando el espacio de lectura...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mara-app">
      <header className="mara-header">
        <div className="brand-plate brand-plate-final"><img src="./assets/branding/mara-logo-final.jpg" alt="AGEW MARK" /></div>
        <div><h1>MARA : El Oráculo Digital</h1><p>de AGEW MARK</p></div>
        <div className={`live-pill ${status.tiktokConnected ? "connected" : ""}`}><Radio size={14} /> {status.tiktokConnected ? `LIVE ${status.liveUsername}` : "LIVE DESCONECTADO"}</div>
        <button className="settings-button" onClick={() => setSettingsOpen(true)}><Settings size={16} /> CONFIGURACIÓN</button>
      </header>

      <section className="mara-workspace">
        <aside className="chat-zone">
          <div className="section-label"><Users size={15} /> CHAT DE TIKTOK LIVE <span className="mini-status"><span className={status.tiktokConnected ? "status-dot-on" : ""} /> {status.tiktokConnected ? "CONECTADO" : "ESPERANDO"}</span></div>
          <div className="chat-placeholder"><WifiOff size={18} /><span>Conecta TikTok LIVE para recibir<br />chat, seguidores, taps y regalos.</span></div>
          <div className="chat-lines"><span><b>@carlosm</b> ¿Cómo va mi empresa?</span><span><b>@sofi.yang</b> gracias MARA</span><span><b>@luisortiz</b> hola a todos</span></div>
          <button className="outline-action" onClick={() => setSettingsOpen(true)}><Link2 size={14} /> CONFIGURAR TIKTOK LIVE</button>
        </aside>

        <section className="mara-stage">
          <div className={`holo-aura ${blink ? "holo-flash" : ""}`} /><div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="stage-chip"><Sparkles size={13} /> HOLOGRAMA ACTIVO</div>
          <img className={`mara-portrait ${blink ? "mara-blink" : ""}`} src="./assets/references/mara-character-reference.png" alt="MARA, androide holográfica de AGEW MARK" />
          <div className="stage-caption"><Sparkles size={14} /> MARA EN VIVO · {status.liveUsername || "@mragew.games"}</div>
        </section>

        <aside className="results-zone">
          <div className="answer-card"><div className="answer-kicker">RESPONDIENDO A @usuario</div><strong>¿Cómo va mi empresa?</strong></div>
          <div className="card-preview"><div className="card-glyph">◇</div><span>EL ORIGEN</span><small>LECTURA ACTIVA</small></div>
          <div className="response-card"><h2>MARA RESPONDE:</h2><p>El origen de tu negocio contiene un propósito claro. Regresa a esa intención inicial y deja que guíe las decisiones que fortalecen tu identidad, atraen a tus clientes y ordenan tu siguiente paso.</p></div>
          <div className="reading-card"><div className="reading-title"><Sparkles size={15} /> CUADRO DE LECTURAS</div><p>Participa gratuitamente con preguntas generales. Las cartas se activan mediante las dinámicas del LIVE, los taps o los regalos disponibles.</p><div className="gift-row"><Gift size={15} /> Rosita · 1 carta</div><div className="gift-row"><Heart size={15} /> Quiéreme · 2 cartas + Fan Club</div><div className="gift-row"><Bell size={15} /> Eventos instantáneos en cinta</div></div>
        </aside>
      </section>

      <div className="ticker ticker-primary"><Activity size={15} /> <span key={currentEvent}>{currentEvent}</span><i>EN VIVO</i></div>
      <div className="ticker ticker-fan"><Heart size={15} fill="currentColor" /> <span>NUEVO QUIÉREME · @sofi.yang · MIEMBRO #024 · NIVEL 1</span></div>
      <footer className="mara-footer">
        <div className="queue-card"><div className="footer-heading"><Users size={15} /> ÚLTIMOS EN LA FILA</div><div className="queue-list">{queue.map((name, index) => <span key={name}><i>{index + 1}</i>{name}</span>)}</div></div>
        <button className={`voice-toggle ${voice ? "voice-on" : ""}`} onClick={() => setVoice(!voice)}><Mic2 size={16} /> Voz MARA: {voice ? "ACTIVA" : "PREPARADA"}</button>
        <button className={`overlay-badge ${status.overlayRunning ? "active" : ""}`} onClick={startOverlay}><Eye size={15} /> {status.overlayRunning ? "Overlay local activo" : "Activar overlay"}</button>
      </footer>
      {testMessage && <div className="toast-message"><Check size={15} /> {testMessage}</div>}

      {settingsOpen && <div className="settings-backdrop" onClick={() => setSettingsOpen(false)}>
        <section className="settings-panel" onClick={(event) => event.stopPropagation()}>
          <div className="settings-head"><div><span className="eyebrow">CENTRO DE CONTROL</span><h2>Configuración de MARA</h2><p>Prepara la conexión con TikTok LIVE Studio desde el mismo programa.</p></div><button className="close-settings" onClick={() => setSettingsOpen(false)}><X size={19} /></button></div>
          <div className="connection-grid">
            <div className="connection-card live-connection-card"><div className="connection-icon"><WifiOff size={18} /></div><div><b>TikTok LIVE</b><span className={status.tiktokConnected ? "state-on" : "state-off"}>{status.tiktokConnected ? `Conectado · ${status.liveUsername}` : "Desconectado"}</span></div><label className="live-user-label">USUARIO DEL LIVE<input value={liveInput} onChange={(event) => setLiveInput(event.target.value)} placeholder="@mragew.games" /></label><div className="connection-actions"><button className="small-action" onClick={connectLive} disabled={connecting}><Wifi size={14} /> {connecting ? "Conectando..." : "Conectar LIVE"}</button>{status.tiktokConnected && <button className="disconnect-action" onClick={disconnectLive}><WifiOff size={14} /> Desconectar</button>}</div></div>
            <div className="connection-card"><div className="connection-icon green"><Eye size={18} /></div><div><b>Overlay MARA</b><span className={status.overlayRunning ? "state-on" : "state-off"}>{status.overlayRunning ? "Activo" : "Detenido"}</span></div><button className="small-action" onClick={startOverlay}><Play size={14} /> Iniciar overlay</button></div>
          </div>
          <div className="url-box"><div><span className="eyebrow">FUENTE WEB PARA TIKTOK LIVE STUDIO</span><strong>{status.overlayUrl}</strong><p>En TikTok LIVE Studio agrega una fuente web y pega esta dirección.</p></div><button onClick={copyOverlay}>{copied ? <Check size={16} /> : <Clipboard size={16} />} {copied ? "COPIADA" : "COPIAR"}</button></div>
          <div className="test-section"><div className="eyebrow">PRUEBAS DE MARA</div><p>Verifica la interfaz antes de conectar una transmisión real.</p><div className="test-buttons"><button onClick={() => testEvent("chat")}>Probar chat</button><button onClick={() => testEvent("seguidor")}>Probar seguidor</button><button onClick={() => testEvent("regalo")}>Probar regalo</button><button onClick={() => testEvent("carta")}>Probar carta</button></div></div>
          <div className="settings-note"><Info size={16} /><span>MARA observa el LIVE del usuario indicado y recibe sus eventos. Para probar usa <b>@mragew.games</b>; no necesitas iniciar sesión ni introducir una contraseña dentro de MARA.</span></div>
        </section>
      </div>}
    </main>
  );
}

import { useEffect, useMemo, useState } from "react";
import { Activity, Bell, Eye, Gift, Heart, Mic2, Radio, Sparkles, Users } from "lucide-react";

const events = [
  "NUEVO SEGUIDOR · @nombre",
  "ÚLTIMO REGALO · ROSITA · @nombre",
  "1.000 TAPS · MARA ELIGE A @nombre",
  "NUEVA CONSULTA · @sofi.yang",
];

const queue = ["@carlosm", "@sofi.yang", "@luisortiz", "@mariana", "@diegom", "@valentina"];

export default function Home() {
  const [eventIndex, setEventIndex] = useState(0);
  const [blink, setBlink] = useState(false);
  const [voice, setVoice] = useState(false);

  useEffect(() => {
    const ticker = window.setInterval(() => setEventIndex((value) => (value + 1) % events.length), 5200);
    const blinkTimer = window.setInterval(() => {
      setBlink(true);
      window.setTimeout(() => setBlink(false), 170);
    }, 4100);
    return () => { window.clearInterval(ticker); window.clearInterval(blinkTimer); };
  }, []);

  const currentEvent = useMemo(() => events[eventIndex], [eventIndex]);

  return (
    <main className="mara-app">
      <header className="mara-header">
        <div className="brand-mark">AGEW<br /><span>MARK</span></div>
        <div><h1>MARA : El Oráculo Digital</h1><p>de AGEW MARK</p></div>
        <div className="live-pill"><Radio size={14} /> MARA DESKTOP · MVP</div>
      </header>
      <section className="mara-workspace">
        <aside className="chat-zone">
          <div className="section-label"><Users size={15} /> CHAT DE TIKTOK</div>
          <div className="chat-placeholder">El chat nativo de TikTok LIVE quedará visible en esta zona.</div>
          <div className="chat-lines"><span><b>@carlosm</b> ¿Cómo va mi empresa?</span><span><b>@sofi.yang</b> gracias MARA</span><span><b>@luisortiz</b> hola a todos</span></div>
        </aside>
        <section className="mara-stage">
          <div className={`holo-aura ${blink ? "holo-flash" : ""}`} /><div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <img className={`mara-portrait ${blink ? "mara-blink" : ""}`} src="/assets/references/mara-character-reference.png" alt="MARA, androide holográfica de AGEW MARK" />
          <div className="stage-caption"><Sparkles size={14} /> MARA EN VIVO · @agewmark7</div>
        </section>
        <aside className="results-zone">
          <div className="answer-card"><div className="answer-kicker">RESPONDIENDO A @usuario</div><strong>¿Cómo va mi empresa?</strong></div>
          <div className="card-preview"><div className="card-glyph">◇</div><span>EL ORIGEN</span></div>
          <div className="response-card"><h2>MARA RESPONDE:</h2><p>El origen de tu negocio contiene un propósito claro. Regresa a esa intención inicial y deja que guíe las decisiones que fortalecen tu identidad, atraen a tus clientes y ordenan tu siguiente paso.</p></div>
          <div className="reading-card"><div className="reading-title"><Sparkles size={15} /> CUADRO DE LECTURAS</div><p>Participa gratuitamente con preguntas generales. Las cartas se activan mediante las dinámicas del LIVE, los taps o los regalos disponibles.</p><div className="gift-row"><Gift size={15} /> Rosita · 1 carta</div><div className="gift-row"><Heart size={15} /> Quiéreme · 2 cartas + Fan Club</div><div className="gift-row"><Bell size={15} /> Cinta de eventos en tiempo real</div></div>
        </aside>
      </section>
      <div className="ticker ticker-primary"><Activity size={15} /> <span key={currentEvent}>{currentEvent}</span></div>
      <div className="ticker ticker-fan"><Heart size={15} fill="currentColor" /> <span>NUEVO QUIÉREME · @sofi.yang · MIEMBRO #024 · NIVEL 1</span></div>
      <footer className="mara-footer">
        <div className="queue-card"><div className="footer-heading"><Users size={15} /> ÚLTIMOS EN LA FILA</div><div className="queue-list">{queue.map((name, index) => <span key={name}><i>{index + 1}</i>{name}</span>)}</div></div>
        <button className={`voice-toggle ${voice ? "voice-on" : ""}`} onClick={() => setVoice(!voice)}><Mic2 size={16} /> Voz MARA: {voice ? "ACTIVA" : "PREPARADA"}</button>
        <div className="desktop-badge"><Eye size={15} /> Overlay local listo para TikTok LIVE Studio</div>
      </footer>
    </main>
  );
}

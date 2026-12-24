import { useEffect, useState } from "react";
import { Activity, AlertTriangle, Clock3, Radio, ShieldCheck, Users } from "lucide-react";

function stamp(value?: number) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-CO", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(value);
}

function elapsed(start?: number, end = Date.now()) {
  if (!start) return "—";
  return `${Math.max(0, (end - start) / 1000).toFixed(1)} s`;
}

export default function EventDiagnostics() {
  const [diagnostics, setDiagnostics] = useState<LirienEventDiagnostics>();
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      try {
        const next = await window.maraDesktop?.getDiagnostics?.();
        if (mounted && next) { setDiagnostics(next); setUnavailable(false); }
      } catch { if (mounted) setUnavailable(true); }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 1500);
    return () => { mounted = false; window.clearInterval(timer); };
  }, []);

  const events = diagnostics?.eventStats;
  const active = diagnostics?.activeSession;
  const waiting = diagnostics?.waiting || [];
  const recent = diagnostics?.sessionsRecent || [];
  const sessionCounts = diagnostics?.sessionCounts || {};
  const transitions = diagnostics?.transitions || [];

  return <section className="telemetry-card event-diagnostics" aria-label="Diagnóstico local de eventos y sesiones">
    <div className="admin-panel-heading compact">
      <div><span className="eyebrow">DIAGNÓSTICO LOCAL</span><h2>Orquestación de eventos</h2></div>
      <Activity size={16} />
    </div>
    <p className="diagnostics-privacy"><ShieldCheck size={13} /> Solo IPC del Control Room; no se publica en el overlay ni registra comentarios o credenciales.</p>
    {unavailable && <p className="diagnostics-error">No se pudo consultar el estado local del motor.</p>}
    <div className="diagnostic-metrics">
      <div><small>RECIBIDOS</small><b>{events?.received ?? 0}</b></div>
      <div><small>PROCESADOS</small><b>{events?.processed ?? 0}</b></div>
      <div><small>DUPLICADOS</small><b>{events?.duplicatesIgnored ?? 0}</b></div>
      <div className={(events?.failed || 0) ? "has-error" : ""}><small>FALLOS</small><b>{events?.failed ?? 0}</b></div>
    </div>
    <div className="diagnostic-section-title"><Radio size={13} /> TURNO OPERATIVO</div>
    {active ? <div className="diagnostic-session active-session">
      <div className="diagnostic-session-top"><b>{active.displayName}</b><span>{active.state}</span></div>
      <small>{active.eventType} · {active.userId || "userId no disponible"}</small>
      <code>{active.sessionId}</code>
      <small>Inicio: {stamp(active.startedAt)} · activo {elapsed(active.startedAt)}</small>
    </div> : <p className="diagnostics-empty">Sin sesión operativa activa.</p>}

    <div className="diagnostic-section-title"><Users size={13} /> ESPERA ({waiting.length})</div>
    {waiting.length ? <div className="diagnostic-queue">{waiting.slice(0, 10).map((session) => <div key={session.sessionId}>
      <b>#{session.queuePosition || "—"}</b><span>{session.displayName}<small>{session.eventType} · {session.userId || "ID no disponible"}</small></span><code>{session.sessionId.slice(-12)}</code>
    </div>)}</div> : <p className="diagnostics-empty">No hay consultas en espera.</p>}

    <div className="diagnostic-status-counts">
      <span>Completadas <b>{sessionCounts.COMPLETED || 0}</b></span>
      <span>Fallidas <b>{sessionCounts.FAILED || 0}</b></span>
      <span>Vencidas <b>{sessionCounts.EXPIRED || 0}</b></span>
      <span>TTS <b>{diagnostics?.ttsActive ? "activo" : "libre"}</b></span>
    </div>

    <div className="diagnostic-section-title"><Clock3 size={13} /> SESIONES RECIENTES</div>
    {recent.length ? <div className="diagnostic-history">{recent.slice(0, 8).map((session) => <div key={session.sessionId}>
      <span className={`diagnostic-state-dot state-${session.state.toLowerCase()}`} />
      <div><b>{session.displayName} · {session.state}</b><small>{session.eventType} · IA {session.aiStatus || "—"} · TTS {session.ttsStatus || "—"}{session.errorCode ? ` · ${session.errorCode}` : ""}{session.ttsErrorCode ? ` · ${session.ttsErrorCode}` : ""}</small><small>IA {session.aiDurationMs == null ? "—" : `${session.aiDurationMs} ms`} · TTS {session.ttsDurationMs == null ? "—" : `${session.ttsDurationMs} ms`}</small></div>
      <small>{stamp(session.finishedAt || session.createdAt)}{session.startedAt && session.finishedAt ? ` · ${elapsed(session.startedAt, session.finishedAt)}` : ""}</small>
    </div>)}</div> : <p className="diagnostics-empty">El historial se poblará con los siguientes eventos que activen reglas.</p>}

    <div className="diagnostic-section-title"><Clock3 size={13} /> TRANSICIONES RECIENTES</div>
    {transitions.length ? <div className="diagnostic-transitions">{transitions.slice(0, 8).map((transition, index) => <div key={`${transition.sessionId}-${transition.at}-${index}`}><code>{transition.sessionId.slice(-10)}</code><span>{transition.from || "∅"} → <b>{transition.to}</b></span><small>{stamp(transition.at)}</small></div>)}</div> : <p className="diagnostics-empty">Aún no hay cambios de estado registrados.</p>}

    <div className="diagnostic-section-title"><AlertTriangle size={13} /> EVENTOS Y ERRORES</div>
    {diagnostics?.connectionErrors.length ? <div className="diagnostic-errors">{diagnostics.connectionErrors.slice(0, 4).map((error, index) => <span key={`${error.at}-${index}`}>{error.code} · {stamp(error.at)}</span>)}</div> : null}
    {events?.recentEvents.length ? <div className="diagnostic-event-list">{events.recentEvents.slice(0, 8).map((event, index) => <div key={`${event.eventId}-${index}`}>
      <span className={`diagnostic-state-dot state-${event.state}`} />
      <div><b>{event.eventType} · {event.state}</b><small>{event.userId} · {event.eventId}</small></div>
      <small>{stamp(event.processedAt || event.receivedAt)} · {event.durationMs} ms</small>
    </div>)}</div> : <p className="diagnostics-empty">Sin eventos procesados.</p>}
  </section>;
}

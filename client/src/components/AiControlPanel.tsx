import { useEffect, useState } from "react";
import { BrainCircuit, Check, Eye, EyeOff, LoaderCircle, ShieldCheck, Trash2, Wifi } from "lucide-react";

type AiConnectionResult = { ok: boolean; status?: MaraAiStatus; latencyMs?: number; error?: string; model?: string };
type AiResponseResult = { fullText?: string; shortText?: string; aiSource?: string; aiStatus?: string; latencyMs?: number };

const initialStatus: MaraAiStatus = {
  provider: "gemini",
  model: "gemini-3.8-flash",
  configured: false,
  secureStorage: false,
  connectionState: "unconfigured",
};

function describeError(error?: string) {
  if (!error) return "";
  if (/HTTP_401|HTTP_403/.test(error)) return "Autenticación rechazada: revisa la API key y sus permisos.";
  if (error.includes("HTTP_429")) return "Gemini limitó las solicitudes por cuota o frecuencia.";
  if (error.includes("TIMEOUT")) return "La solicitud agotó el tiempo de espera.";
  if (error.includes("NOT_CONFIGURED")) return "Gemini todavía no está configurado.";
  if (error.includes("FETCH_UNAVAILABLE") || error.includes("fetch")) return "No fue posible conectar con Google Gemini; revisa la red.";
  return `Gemini: ${error}`;
}

export default function AiControlPanel() {
  const [status, setStatus] = useState<MaraAiStatus>(initialStatus);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(initialStatus.model);
  const [models, setModels] = useState<MaraAiModel[]>([]);
  const [busy, setBusy] = useState<"save" | "reset" | "models" | "connection" | "response" | null>(null);
  const [connection, setConnection] = useState<AiConnectionResult | null>(null);
  const [response, setResponse] = useState<AiResponseResult | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let mounted = true;
    void window.maraDesktop?.getAiStatus?.().then((next) => {
      if (!mounted || !next) return;
      setStatus(next);
      setModel(next.model || initialStatus.model);
    }).catch(() => {
      if (mounted) setMessage("No se pudo leer el estado de Gemini desde el proceso principal.");
    });
    return () => { mounted = false; };
  }, []);

  const notify = (text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(""), 5000);
  };

  const save = async () => {
    if (!apiKey.trim()) { notify("Introduce la API key de Google AI Studio."); return; }
    setBusy("save");
    try {
      const result = await window.maraDesktop?.configureAi?.({ apiKey: apiKey.trim(), model: model.trim() });
      if (result?.status) setStatus(result.status);
      if (result?.ok) {
        setApiKey("");
        setConnection(null);
        notify("Gemini guardado en el almacenamiento seguro de Electron. La conexión aún debe comprobarse.");
      } else notify(describeError(result?.error) || "No se pudo guardar la configuración de Gemini.");
    } catch {
      notify("No se pudo guardar la configuración de Gemini.");
    } finally {
      setBusy(null);
    }
  };

  const reset = async () => {
    setBusy("reset");
    try {
      const result = await window.maraDesktop?.resetAi?.();
      if (result?.status) setStatus(result.status);
      setApiKey("");
      setConnection(null);
      setResponse(null);
      notify(result?.ok ? "Clave de Gemini eliminada. MARA conserva su fallback local." : describeError(result?.error));
    } catch {
      notify("No se pudo eliminar la configuración de Gemini.");
    } finally {
      setBusy(null);
    }
  };

  const loadModels = async () => {
    setBusy("models");
    try {
      const result = await window.maraDesktop?.getAiModels?.();
      if (result?.status) setStatus(result.status);
      if (result?.models) setModels(result.models);
      notify(result?.ok ? `${result.models.length} modelos compatibles disponibles.` : describeError(result?.error));
    } catch {
      notify("No se pudo consultar el catálogo de modelos Gemini.");
    } finally {
      setBusy(null);
    }
  };

  const testConnection = async () => {
    setBusy("connection");
    setConnection(null);
    try {
      const result = await window.maraDesktop?.testAiConnection?.();
      if (result?.status) setStatus(result.status);
      if (result) setConnection(result);
      notify(result?.ok ? "Acceso al modelo Gemini verificado." : describeError(result?.error));
    } catch {
      notify("No se pudo comprobar la conexión con Gemini.");
    } finally {
      setBusy(null);
    }
  };

  const testResponse = async () => {
    setBusy("response");
    try {
      const result = await window.maraDesktop?.testAi?.();
      if (result?.status) setStatus(result.status);
      if (result?.response) setResponse(result.response);
      notify(result?.ok ? "Respuesta generada por el proveedor activo." : "No hubo generación remota; MARA mantiene el fallback local.");
    } catch {
      notify("No se pudo ejecutar la prueba de respuesta.");
    } finally {
      setBusy(null);
    }
  };

  const busyAny = busy !== null;
  const configured = status.configured;
  const stateLabel = status.connectionState === "connected"
    ? "conectado"
    : status.connectionState === "configured"
      ? "configurado · sin verificar"
      : status.connectionState === "error"
        ? "error"
        : "fallback local";

  return <section className="ai-control-card" aria-label="Configuración de inteligencia artificial">
    <div className="ai-control-heading">
      <div><span className="eyebrow">INTELIGENCIA ARTIFICIAL</span><h2><BrainCircuit size={17} /> Gemini</h2></div>
      <span className={`ai-state-pill ${status.connectionState === "connected" ? "connected" : ""}`}><span />{stateLabel}</span>
    </div>
    <p className="admin-copy">Proveedor activo: <b>{status.provider.toUpperCase()}</b>. La clave no se devuelve al renderer, overlay ni registros.</p>
    <div className="ai-provider-meta"><span>MODELO<b>{status.model || model}</b></span><span>ALMACENAMIENTO<b>{status.secureStorage ? "SEGURO" : "NO DISPONIBLE"}</b></span></div>
    <label className="ai-field-label">API KEY DE GOOGLE AI STUDIO
      <div className="ai-key-row">
        <input className="admin-input" type={showKey ? "text" : "password"} value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={configured ? "Clave configurada · reemplazar" : "Pega aquí tu API key"} autoComplete="new-password" spellCheck={false} />
        <button className="admin-secondary ai-eye-button" type="button" onClick={() => setShowKey((value) => !value)} title={showKey ? "Ocultar clave" : "Mostrar clave"} aria-label={showKey ? "Ocultar clave" : "Mostrar clave"}>{showKey ? <EyeOff size={14} /> : <Eye size={14} />}</button>
      </div>
    </label>
    <label className="ai-field-label">MODELO
      <input className="admin-input" value={model} onChange={(event) => setModel(event.target.value)} placeholder="ID del modelo Gemini" autoComplete="off" />
    </label>
    {models.length > 0 && <label className="ai-field-label">MODELOS DISPONIBLES
      <select className="admin-input" value="" onChange={(event) => { if (event.target.value) setModel(event.target.value); }}>
        <option value="">Elegir un modelo compatible…</option>
        {models.map((entry) => <option key={entry.name} value={entry.name}>{entry.displayName || entry.name}</option>)}
      </select>
    </label>}
    <div className="ai-control-actions">
      <button className="admin-primary" type="button" onClick={save} disabled={busyAny || !status.secureStorage}>{busy === "save" ? <LoaderCircle size={14} className="spin" /> : <ShieldCheck size={14} />}{busy === "save" ? "GUARDANDO…" : "GUARDAR GEMINI"}</button>
      <button className="admin-secondary" type="button" onClick={reset} disabled={busyAny || !configured}><Trash2 size={14} /> ELIMINAR CLAVE</button>
      <button className="admin-secondary" type="button" onClick={loadModels} disabled={busyAny || !configured}>{busy === "models" ? "CONSULTANDO…" : "CONSULTAR MODELOS"}</button>
    </div>
    <div className="ai-control-actions">
      <button className="admin-secondary" type="button" onClick={testConnection} disabled={busyAny || !configured}>{busy === "connection" ? <LoaderCircle size={14} className="spin" /> : <Wifi size={14} />}{busy === "connection" ? "VERIFICANDO…" : "PROBAR CONEXIÓN"}</button>
      <button className="admin-secondary" type="button" onClick={testResponse} disabled={busyAny}>{busy === "response" ? <LoaderCircle size={14} className="spin" /> : null}{busy === "response" ? "PROBANDO…" : "PROBAR RESPUESTA"}</button>
    </div>
    {connection && <small className="ai-diagnostic-line">Acceso al modelo: {connection.ok ? "verificado" : "no verificado"} · {connection.model || status.model} · {connection.latencyMs || 0} ms{connection.error ? ` · ${describeError(connection.error)}` : ""}</small>}
    {response && <small className="ai-diagnostic-line">Fuente: {response.aiSource || "local"} · Estado: {response.aiStatus || "fallback"} · {response.latencyMs || 0} ms<br />{response.fullText}</small>}
    {status.error && <small className="ai-diagnostic-line">{describeError(status.error)}</small>}
    {message && <small className="ai-diagnostic-line"><Check size={13} /> {message}</small>}
    {!status.secureStorage && <small className="ai-diagnostic-line">Electron no ofrece almacenamiento cifrado en este equipo; por seguridad no se guardará la clave.</small>}
  </section>;
}

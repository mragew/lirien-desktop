import { useEffect, useState } from "react";
import { BrainCircuit, Check, Eye, EyeOff, LoaderCircle, ShieldCheck, Trash2, Wifi } from "lucide-react";

type AiConnectionResult = { ok: boolean; status?: MaraAiStatus; latencyMs?: number; error?: string; model?: string };
type AiTestResult = { fullText: string; aiSource: string; aiStatus: string; aiLatencyMs?: number };

export default function AiControlPanel() {
  const [status, setStatus] = useState<MaraAiStatus>({ provider: "gemini", model: "gemini-2.0-flash", configured: false, secureStorage: false });
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState("gemini-2.0-flash");
  const [models, setModels] = useState<Array<{ name: string; displayName: string; description: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [connection, setConnection] = useState<AiConnectionResult | null>(null);
  const [response, setResponse] = useState<AiTestResult | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => { void refreshStatus(); }, []);

  const notify = (text: string) => { setMessage(text); window.setTimeout(() => setMessage(""), 4200); };
  const refreshStatus = async () => { const next = await window.maraDesktop?.getAiStatus?.(); if (next) { setStatus(next); setModel(next.model); } };
  const save = async () => {
    if (!apiKey.trim()) { notify("Introduce la API key de Google AI Studio."); return; }
    setSaving(true);
    const result = await window.maraDesktop?.configureAi?.({ apiKey: apiKey.trim(), model: model.trim() });
    setSaving(false);
    if (result?.status) setStatus(result.status);
    if (result?.ok) { setApiKey(""); notify("Gemini guardado en almacenamiento seguro de Electron."); }
    else notify(result?.error || "No se pudo guardar Gemini de forma segura.");
  };
  const reset = async () => { const result = await window.maraDesktop?.resetAi?.(); if (result?.status) setStatus(result.status); setApiKey(""); setConnection(null); setResponse(null); notify("Gemini eliminado; LIRIEN usará fallback local."); };
  const loadModels = async () => { setLoadingModels(true); const result = await window.maraDesktop?.getAiModels?.(); setLoadingModels(false); if (result?.models) setModels(result.models); if (result?.ok) notify(`${result.models.length} modelos compatibles disponibles.`); else notify(result?.error || "No se pudieron consultar los modelos."); };
  const testConnection = async () => { setTesting(true); setConnection(null); const result = await window.maraDesktop?.testAiConnection?.(); setTesting(false); if (result) { setConnection(result); if (result.status) setStatus(result.status); } notify(result?.ok ? "Conexión real con Gemini verificada." : (result?.error || "No se pudo verificar Gemini.")); };
  const testResponse = async () => { setTesting(true); const result = await window.maraDesktop?.testAi?.(); setTesting(false); if (result?.status) setStatus(result.status); if (result?.response) setResponse(result.response); notify(result?.ok ? "Generación real recibida." : "La generación terminó usando fallback local."); };
  const testReading = async () => { setTesting(true); const result = await window.maraDesktop?.testEvent?.("rosita"); setTesting(false); notify(result?.ok ? "Lectura completa enviada al motor, overlay y TTS." : "No se pudo ejecutar la lectura completa."); };

  return <section className="ai-control-card">
    <div className="ai-control-heading"><div><span className="eyebrow">INTELIGENCIA ARTIFICIAL</span><h2><BrainCircuit size={17} /> Gemini</h2></div><span className={`ai-state-pill ${status.connectionState === "connected" ? "connected" : ""}`}><span />{status.connectionState || (status.configured ? "configured" : "fallback")}</span></div>
    <p className="admin-copy">Proveedor activo: <b>{status.provider.toUpperCase()}</b>. La clave nunca se entrega al renderer, overlay ni TTS.</p>
    <div className="ai-provider-meta"><span>MODELO <b>{status.model || model}</b></span><span>ALMACENAMIENTO <b>{status.secureStorage ? "SEGURO" : "NO DISPONIBLE"}</b></span></div>
    <div className="ai-key-row"><input className="admin-input" type={showKey ? "text" : "password"} value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={status.configured ? "Clave configurada · reemplazar" : "API key de Google AI Studio"} autoComplete="off" /><button className="admin-secondary ai-eye-button" onClick={() => setShowKey((value) => !value)} title={showKey ? "Ocultar clave" : "Mostrar clave"}>{showKey ? <EyeOff size={14} /> : <Eye size={14} />}</button></div>
    {models.length ? <select className="admin-input" value={model} onChange={(event) => setModel(event.target.value)}>{models.map((entry) => <option key={entry.name} value={entry.name}>{entry.displayName || entry.name}</option>)}</select> : <input className="admin-input" value={model} onChange={(event) => setModel(event.target.value)} placeholder="Modelo Gemini" />}
    <div className="ai-control-actions"><button className="admin-primary" onClick={save} disabled={saving}>{saving ? <LoaderCircle size={14} className="spin" /> : <ShieldCheck size={14} />} {saving ? "GUARDANDO..." : "GUARDAR GEMINI"}</button><button className="admin-secondary" onClick={reset}><Trash2 size={14} /> ELIMINAR</button><button className="admin-secondary" onClick={loadModels} disabled={loadingModels}>{loadingModels ? "CONSULTANDO..." : "ACTUALIZAR MODELOS"}</button></div>
    <div className="ai-control-actions"><button className="admin-secondary" onClick={testConnection} disabled={testing}><Wifi size={14} /> PROBAR CONEXIÓN</button><button className="admin-secondary" onClick={testResponse} disabled={testing}>PROBAR RESPUESTA</button><button className="admin-secondary" onClick={testReading} disabled={testing}>PROBAR LECTURA</button></div>
    {connection && <small className="ai-diagnostic-line">Conexión: {connection.ok ? "verificada" : "no verificada"} · {connection.model || status.model} · {connection.latencyMs || 0} ms{connection.error ? ` · ${connection.error}` : ""}</small>}
    {response && <small className="ai-diagnostic-line">Fuente: {response.aiSource} · Estado: {response.aiStatus} · {response.aiLatencyMs || 0} ms<br />{response.fullText}</small>}
    {status.error && <small className="ai-diagnostic-line">{status.error}</small>}
    {message && <small className="ai-diagnostic-line"><Check size={13} /> {message}</small>}
  </section>;
}

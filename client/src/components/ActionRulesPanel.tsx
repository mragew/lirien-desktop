import { useEffect, useMemo, useState } from "react";
import { Check, Edit3, Plus, Save, Sparkles, Trash2, X } from "lucide-react";

type GiftOption = { id: string; name: string; icon?: string; diamondCount?: number };
type ActionRule = MaraActionRule;

type Props = {
  gifts: GiftOption[];
  onLoadGifts: () => Promise<void>;
  liveConnected: boolean;
};

const defaults: ActionRule = { id: "", name: "Nueva acción", type: "gift", enabled: true, cards: 1, responseMode: "brief", questionMode: "base", priority: "medium", queueMove: 0, cooldownSec: 4, animation: "violet", tts: true, immediate: false, threshold: 1 };
const typeLabels: Record<string, string> = { follow: "Follow", community: "Unión a la Comunidad", member: "Fan Club", likeThreshold: "Likes acumulados", gift: "Regalo", chat: "Chat", share: "Share", viewer: "Viewer entra" };
const responseLabels: Record<string, string> = { brief: "Respuesta rápida", extended: "Respuesta extendida", deep: "Lectura profunda" };
const priorityLabels: Record<MaraActionRule["priority"], string> = { null: "Nula · social", low: "Baja · cola normal", medium: "Media · regalo bajo", high: "Alta · regalo prioritario", immediate: "Inmediata · lectura profunda" };

export default function ActionRulesPanel({ gifts, onLoadGifts, liveConnected }: Props) {
  const [rules, setRules] = useState<Record<string, ActionRule>>({});
  const [editing, setEditing] = useState<ActionRule | null>(null);
  const [saving, setSaving] = useState(false);
  const entries = useMemo(() => Object.values(rules), [rules]);

  useEffect(() => { window.maraDesktop?.getActionRules?.().then((next) => { if (next) setRules(next); }); }, []);

  const save = async () => {
    if (!editing) return;
    const next = { ...rules, [editing.id]: editing };
    setSaving(true);
    const result = await window.maraDesktop?.setActionRules?.(next);
    setSaving(false);
    if (result?.rules) setRules(result.rules);
    else setRules(next);
    setEditing(null);
  };

  const remove = async (id: string) => {
    const next = { ...rules };
    delete next[id];
    const result = await window.maraDesktop?.setActionRules?.(next);
    setRules(result?.rules || next);
  };

  return <section className="action-rules-panel">
    <div className="action-rules-heading"><div><span className="eyebrow">EDITOR DE ACCIONES</span><h2>Disparadores de LIRIEN</h2><p>Configura el evento y la respuesta completa. Las reglas solo se ejecutan con conexión LIVE real.</p></div><button className="admin-primary" onClick={() => setEditing({ ...defaults, id: `action-${Date.now()}` })}><Plus size={14} /> NUEVA ACCIÓN</button></div>
    <div className="action-rules-list">{entries.map((rule) => <article className={`action-rule-card ${rule.enabled ? "" : "disabled"}`} key={rule.id}><div className="action-rule-icon"><Sparkles size={16} /></div><div className="action-rule-main"><b>{rule.name}</b><span>TikTok · {typeLabels[rule.type] || rule.type}{rule.giftName ? ` · ${rule.giftName}` : ""}</span><small>{rule.cards} carta{rule.cards === 1 ? "" : "s"} · {responseLabels[rule.responseMode] || rule.responseMode} · {priorityLabels[rule.priority] || rule.priority} · cooldown {rule.cooldownSec}s</small></div><div className="action-rule-state">{rule.enabled ? <><Check size={13} /> ACTIVA</> : "PAUSADA"}</div><button className="editor-icon-button" onClick={() => setEditing({ ...rule })} title="Editar acción"><Edit3 size={14} /></button>{!['follow', 'community', 'member', 'taps2000'].includes(rule.id) && <button className="editor-icon-button" onClick={() => remove(rule.id)} title="Eliminar acción"><Trash2 size={14} /></button>}</article>)}{!entries.length && <div className="action-rules-empty">Crea la primera acción para conectar un evento de TikTok con una respuesta de LIRIEN.</div>}</div>
    {editing && <div className="action-editor-backdrop" onClick={() => setEditing(null)}><section className="action-editor-modal" onClick={(event) => event.stopPropagation()}><header><div><span className="eyebrow">TIKTOK · SELECT TRIGGER</span><h2>{editing.name}</h2></div><button className="close-settings" onClick={() => setEditing(null)}><X size={18} /></button></header><label>Nombre de la acción<input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} /></label><div className="action-trigger-grid">{Object.entries(typeLabels).map(([type, label]) => <button className={editing.type === type ? "selected" : ""} key={type} onClick={() => setEditing({ ...editing, type })}>{label}</button>)}</div>{editing.type === "gift" && <label>Regalo real / giftId<select value={editing.giftId || ""} onChange={(event) => { const gift = gifts.find((item) => item.id === event.target.value); setEditing({ ...editing, giftId: event.target.value, giftName: gift?.name }); }}><option value="">Seleccionar regalo real…</option>{gifts.map((gift) => <option value={gift.id} key={gift.id}>{gift.name} · giftId {gift.id}</option>)}</select><small>{liveConnected ? "Catálogo obtenido del LIVE conectado." : "Conecta TikTok LIVE para cargar el catálogo real."}</small><button type="button" className="admin-secondary action-load-gifts" onClick={onLoadGifts}>CARGAR REGALOS REALES</button></label>}{editing.type === "likeThreshold" && <label>Umbral de likes/tap tap<input type="number" min="1" value={editing.threshold} onChange={(event) => setEditing({ ...editing, threshold: Number(event.target.value) })} /></label>}<div className="action-editor-grid"><label>Cartas<input type="number" min="0" max="3" value={editing.cards} onChange={(event) => setEditing({ ...editing, cards: Number(event.target.value) })} /></label><label>Respuesta<select value={editing.responseMode} onChange={(event) => setEditing({ ...editing, responseMode: event.target.value as ActionRule["responseMode"] })}><option value="brief">Rápida</option><option value="extended">Extendida</option><option value="deep">Profunda</option></select></label><label>Pregunta<select value={editing.questionMode} onChange={(event) => setEditing({ ...editing, questionMode: event.target.value as ActionRule["questionMode"] })}><option value="base">Pregunta base</option><option value="random">Pregunta aleatoria</option></select></label><label>Prioridad<select value={editing.priority} onChange={(event) => setEditing({ ...editing, priority: event.target.value as ActionRule["priority"] })}>{Object.entries(priorityLabels).map(([priority, label]) => <option value={priority} key={priority}>{label}</option>)}</select></label><label>Cooldown (s)<input type="number" min="0" max="3600" value={editing.cooldownSec} onChange={(event) => setEditing({ ...editing, cooldownSec: Number(event.target.value) })} /></label><label>Subir posiciones<input type="number" min="0" max="10" value={editing.queueMove} onChange={(event) => setEditing({ ...editing, queueMove: Number(event.target.value) })} /></label><label>Animación<select value={editing.animation} onChange={(event) => setEditing({ ...editing, animation: event.target.value })}><option value="violet">Violeta</option><option value="rose">Rosita</option><option value="gold">Dorada</option><option value="heart">Corazón</option><option value="burst">Lectura profunda</option></select></label></div><label className="action-check"><input type="checkbox" checked={editing.tts} onChange={(event) => setEditing({ ...editing, tts: event.target.checked })} /> Activar TTS</label><label className="action-check"><input type="checkbox" checked={editing.immediate} onChange={(event) => setEditing({ ...editing, immediate: event.target.checked })} /> Ejecutar inmediatamente, sin esperar cola</label><label className="action-check"><input type="checkbox" checked={editing.enabled} onChange={(event) => setEditing({ ...editing, enabled: event.target.checked })} /> Acción activa</label><footer><button className="admin-secondary" onClick={() => setEditing(null)}>CANCELAR</button><button className="admin-primary" onClick={save} disabled={saving || (editing.type === "gift" && !editing.giftId)}><Save size={14} /> {saving ? "GUARDANDO…" : "GUARDAR ACCIÓN"}</button></footer></section></div>}
  </section>;
}

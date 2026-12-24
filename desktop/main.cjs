const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { normalizeEvent } = require('./event-normalizer.cjs');
const { createTikTokAuth } = require('./tiktok-auth.cjs');
const { LirienLiveConnector } = require('./live-connector.cjs');
const { createExperienceEngine } = require('./lirien-experience.cjs');
const { createMaraOracleRuntime } = require('./mara-oracle-runtime.cjs');
const { createAiInterpreter } = require('./lirien-ai-interpreter.cjs');
const { defaultActionRules, normalizeAction, normalizeActionRules, giftRulesById } = require('./action-rules.cjs');
const { createMusicController, normalizeMusicSettings } = require('./music.cjs');
const tts = require('./tts.cjs');
const oracleCards = require('../client/src/data/mara-cards.json');
const APP_VERSION = '1.0.4';

let win;
let verticalWindow;
let overlayServer;
let overlayListening = false;
let overlayStartPromise;
let overlayError = '';
let liveConnection;
let liveUsername = 'mragew.games';
let tiktokConnected = false;
let liveConnectionState = 'waiting';
let eventStreamReady = false;
let sessionState = 'idle';
const SESSION_PRESET = 'lirien-vertical-1080x1920';
let presetState = 'ready';
let serverState = 'stopped';
let experienceEngine;
let tiktokAuth;
const defaultRuntimeSettings = { voice: 'local', ttsVoiceName: '', responseMode: 'extended', responseDuration: 12, animationIntensity: 'standard', fanClubEnabled: true, autoResponse: true, eventCooldown: 4, socialInviteRate: 0.25, ttsSpeed: 155, ttsVolume: 0.85, cardIntervalMs: 1400, readingRecoveryMs: 700, musicEnabled: false, musicVolume: 0.18, musicDuckedVolume: 0.045, musicTrack: 'audio/lirien-mystic-business.mp3', musicLoop: true, musicPlaying: false };
let runtimeSettings = { ...defaultRuntimeSettings };
let music;
const giftRepeatBuffer = new Map();
const giftCooldowns = new Map();
const processedGiftEvents = new Map();
const overlayClients = new Set();
const OVERLAY_PORT = 8790;
const GIFT_COOLDOWN_MS = 4000;
const connectionModes = new Set(['server', 'fallback']);
let connectionMode = 'server';
const defaultGiftConfig = {
  follow: { action: 'Seguir · 1 pregunta + 1 carta', cards: 1, queueMove: 0, animation: 'violet', response: true, enabled: true },
  taps2000: { action: '2.000 tap tap · persona al azar', cards: 1, queueMove: 0, animation: 'scan', response: true, enabled: true },
  rosita: { action: 'Rosita · 1 pregunta + 1 carta · subir 1 posición', cards: 1, queueMove: 1, animation: 'rose', response: true, enabled: true },
  quiereMe: { action: 'Quiéreme / Club de fans · 1 pregunta + 2 cartas', cards: 2, queueMove: 0, animation: 'heart', response: true, enabled: true },
  rosquilla: { action: 'Rosquilla · 1 pregunta + 2 cartas · subir 2 posiciones', cards: 2, queueMove: 2, animation: 'gold', response: true, enabled: true },
  corazonManos: { action: 'Corazón en las manos · 1 pregunta + 3 cartas · lectura profunda', cards: 3, queueMove: 0, animation: 'burst', response: true, enabled: true },
};
let giftConfig = { ...defaultGiftConfig };
let actionRules = normalizeActionRules(defaultActionRules);
let aiInterpreter;
let aiConfig = { provider: 'gemini', model: 'gemini-2.0-flash', configured: false, secureStorage: false, connectionState: 'unconfigured', error: undefined };
function aiConfigFile() { return path.join(app.getPath('userData'), 'lirien-ai-config.json'); }
function aiConnectionState(error) { if (!error) return aiConfig.configured ? 'connected' : 'unconfigured'; if (error === 'AI_HTTP_401' || error === 'AI_HTTP_403') return 'auth_error'; if (error === 'AI_HTTP_429') return 'rate_limited'; if (error.startsWith('AI_HTTP_5') || error === 'AI_TIMEOUT' || error === 'AI_CONNECTION_FAILED') return 'service_unavailable'; return 'connection_error'; }
function aiStatus() { return { ...aiConfig, connectionState: aiConnectionState(aiConfig.error), apiKey: undefined, apiKeyConfigured: Boolean(aiConfig.configured) }; }
function loadAiConfig() {
  aiConfig = { provider: 'gemini', model: 'gemini-2.0-flash', configured: false, secureStorage: Boolean(safeStorage?.isEncryptionAvailable?.()), connectionState: 'unconfigured', error: undefined };
  try {
    const saved = JSON.parse(fs.readFileSync(aiConfigFile(), 'utf8'));
    aiConfig.provider = saved.provider === 'gemini' ? 'gemini' : 'none';
    aiConfig.model = String(saved.model || aiConfig.model);
    if (saved.encryptedApiKey && aiConfig.secureStorage) {
      const apiKey = safeStorage.decryptString(Buffer.from(saved.encryptedApiKey, 'base64'));
      aiInterpreter = createAiInterpreter({ providerName: aiConfig.provider, model: aiConfig.model, apiKey });
      aiConfig.configured = true;
    }
  } catch (error) { if (error?.code !== 'ENOENT') aiConfig.error = 'No se pudo leer la configuración segura de IA.'; }
  if (!aiInterpreter) aiInterpreter = createAiInterpreter({ providerName: 'gemini', model: aiConfig.model });
}
function saveAiConfig(input = {}) {
  if (!safeStorage?.isEncryptionAvailable?.()) { aiConfig = { ...aiConfig, secureStorage: false, configured: false, error: 'El almacenamiento seguro de Electron no está disponible; no se guardó la API key.' }; return { ok: false, status: aiStatus(), error: aiConfig.error }; }
  const apiKey = String(input.apiKey || '').trim();
  if (!apiKey) return { ok: false, status: aiStatus(), error: 'La API key de Gemini es obligatoria.' };
  const model = String(input.model || aiConfig.model || 'gemini-2.0-flash').trim();
  const payload = { provider: 'gemini', model, encryptedApiKey: safeStorage.encryptString(apiKey).toString('base64') };
  fs.mkdirSync(path.dirname(aiConfigFile()), { recursive: true });
  fs.writeFileSync(aiConfigFile(), JSON.stringify(payload, null, 2), { mode: 0o600 });
  aiInterpreter = createAiInterpreter({ providerName: 'gemini', model, apiKey });
  aiConfig = { provider: 'gemini', model, configured: true, secureStorage: true, connectionState: 'configured', error: undefined };
  return { ok: true, status: aiStatus() };
}
function clearAiConfig() { try { fs.rmSync(aiConfigFile(), { force: true }); } catch {} aiInterpreter = createAiInterpreter({ providerName: 'gemini', model: aiConfig.model }); aiConfig = { ...aiConfig, configured: false, error: undefined }; return { ok: true, status: aiStatus() }; }
async function testAiResponse() {
  const fallback = { title: 'PRUEBA IA', fullText: 'Fallback local: Gemini aún no está configurado.', overlayText: 'Fallback local activo.', shortText: 'Fallback local activo.', advice: 'Configura Gemini para probar una respuesta externa.' };
  const response = await aiInterpreter({ job: { readingId: `ai-test:${Date.now()}`, domain: 'business', user: '@prueba', question: '¿Cómo está mi empresa según mis redes?', cards: 0, priority: 'low' }, reading: { domain: 'business', cards: [] }, fallback });
  return { ok: response.aiSource === 'gemini', status: aiStatus(), response: { fullText: response.fullText, shortText: response.shortText, advice: response.advice, aiSource: response.aiSource, aiStatus: response.aiStatus, aiLatencyMs: response.aiLatencyMs } };
}
async function testAiConnection() {
  const result = await aiInterpreter.checkConnection();
  aiConfig = { ...aiConfig, error: result.ok ? undefined : result.error };
  return { ok: result.ok, status: aiStatus(), latencyMs: result.latencyMs, error: result.error, model: result.result?.displayName || aiConfig.model };
}
async function listAiModels() {
  try { const models = await aiInterpreter.listModels(); aiConfig = { ...aiConfig, error: undefined }; return { ok: true, models, status: aiStatus() }; }
  catch (error) { const safe = String(error?.message || 'AI_MODELS_FAILED').replace(/[^A-Z0-9_ -]/gi, '').slice(0, 80); aiConfig = { ...aiConfig, error: safe }; return { ok: false, models: [], status: aiStatus(), error: safe }; }
}
function cancelAiRequest() { aiInterpreter.cancel?.(); return { ok: true, status: aiStatus() }; }
function normalizeGiftRule(rule = {}) {
  return {
    action: String(rule.action || 'LECTURA LIRIEN'),
    cards: Math.max(0, Math.min(3, Number(rule.cards) || 0)),
    queueMove: Number(rule.queueMove) || 0,
    animation: String(rule.animation || 'rose'),
    response: rule.response !== false,
    enabled: rule.enabled !== false,
  };
}
function normalizeGiftConfig(config = {}) {
  return Object.fromEntries(Object.entries(config).map(([giftId, rule]) => [String(giftId), normalizeGiftRule(rule)]));
}
function giftConfigFile() { return path.join(app.getPath('userData'), 'mara-gift-config.json'); }
function loadGiftConfig() { try { giftConfig = normalizeGiftConfig({ ...defaultGiftConfig, ...JSON.parse(fs.readFileSync(giftConfigFile(), 'utf8')) }); } catch { giftConfig = normalizeGiftConfig(defaultGiftConfig); } }
function saveGiftConfig() { try { fs.mkdirSync(path.dirname(giftConfigFile()), { recursive: true }); fs.writeFileSync(giftConfigFile(), JSON.stringify(giftConfig, null, 2)); } catch {} }
function actionRulesFile() { return path.join(app.getPath('userData'), 'lirien-action-rules.json'); }
function loadActionRules() {
  try { actionRules = normalizeActionRules(JSON.parse(fs.readFileSync(actionRulesFile(), 'utf8'))); }
  catch {
    actionRules = normalizeActionRules(defaultActionRules);
    const legacyKeys = new Set(Object.keys(defaultGiftConfig));
    for (const [giftId, rule] of Object.entries(giftConfig)) {
      if (legacyKeys.has(giftId) || actionRules[giftId]) continue;
      actionRules[`gift-${giftId}`] = normalizeAction({ ...rule, id: `gift-${giftId}`, name: rule.giftName || rule.action || `Regalo ${giftId}`, type: 'gift', giftId, responseMode: Number(rule.cards) >= 3 ? 'deep' : Number(rule.cards) === 2 ? 'extended' : 'brief' }, { id: `gift-${giftId}`, type: 'gift', giftId });
    }
  }
  giftConfig = { ...giftConfig, ...giftRulesById(actionRules) };
}
function saveActionRules() { try { fs.mkdirSync(path.dirname(actionRulesFile()), { recursive: true }); fs.writeFileSync(actionRulesFile(), JSON.stringify(actionRules, null, 2)); } catch {} }
function runtimeSettingsFile() { return path.join(app.getPath('userData'), 'lirien-settings.json'); }
function normalizeRuntimeSettings(settings = {}) {
  return {
    ...defaultRuntimeSettings,
    ...settings,
    voice: settings.voice === 'silent' ? 'silent' : 'local',
    ttsVoiceName: typeof settings.ttsVoiceName === 'string' ? settings.ttsVoiceName.trim().slice(0, 160) : defaultRuntimeSettings.ttsVoiceName,
    responseMode: settings.responseMode === 'brief' ? 'brief' : 'extended',
    responseDuration: Math.max(5, Math.min(30, Number(settings.responseDuration) || defaultRuntimeSettings.responseDuration)),
    animationIntensity: ['soft', 'standard', 'high'].includes(settings.animationIntensity) ? settings.animationIntensity : defaultRuntimeSettings.animationIntensity,
    fanClubEnabled: settings.fanClubEnabled !== false,
    autoResponse: settings.autoResponse !== false,
    eventCooldown: Math.max(0, Math.min(30, Number(settings.eventCooldown ?? defaultRuntimeSettings.eventCooldown))),
    socialInviteRate: Math.max(0, Math.min(1, Number(settings.socialInviteRate ?? defaultRuntimeSettings.socialInviteRate))),
    ttsSpeed: Math.max(80, Math.min(220, Number(settings.ttsSpeed) || defaultRuntimeSettings.ttsSpeed)),
    ttsVolume: Math.max(0, Math.min(1, Number(settings.ttsVolume ?? defaultRuntimeSettings.ttsVolume))),
    cardIntervalMs: Math.max(0, Math.min(10000, Number(settings.cardIntervalMs ?? defaultRuntimeSettings.cardIntervalMs))),
    readingRecoveryMs: Math.max(0, Math.min(10000, Number(settings.readingRecoveryMs ?? defaultRuntimeSettings.readingRecoveryMs))),
    ...normalizeMusicSettings({ ...defaultRuntimeSettings, ...settings }),
  };
}
function loadRuntimeSettings() { try { runtimeSettings = normalizeRuntimeSettings(JSON.parse(fs.readFileSync(runtimeSettingsFile(), 'utf8'))); } catch { runtimeSettings = normalizeRuntimeSettings(defaultRuntimeSettings); } }
function saveRuntimeSettings(next) { runtimeSettings = normalizeRuntimeSettings(next); try { fs.mkdirSync(path.dirname(runtimeSettingsFile()), { recursive: true }); fs.writeFileSync(runtimeSettingsFile(), JSON.stringify(runtimeSettings, null, 2)); } catch {} return runtimeSettings; }
const defaultOverlayLayout = {
  brand: { label: 'Título y logo', visible: true, active: true, locked: true, critical: true, x: 3, y: 3, width: 94, height: 8, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 115, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  hero: { label: 'Holograma sin textos', visible: true, active: true, locked: true, critical: true, x: 5, y: 12, width: 43, height: 29, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 100, lineHeight: 1.35, background: 'transparent', backgroundOpacity: .9 },
  question: { label: 'Usuario y pregunta', visible: true, active: true, locked: false, critical: false, x: 51, y: 12, width: 44, height: 12, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 125, lineHeight: 1.15, background: 'panel', backgroundOpacity: .9 },
  response: { label: 'Respuesta LIRIEN / IA', visible: true, active: true, locked: false, critical: false, x: 51, y: 26, width: 44, height: 15, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 125, lineHeight: 1.35, background: 'panel', backgroundOpacity: .9 },
  cardOne: { label: 'Carta 1', visible: true, active: true, locked: false, critical: false, x: 8, y: 43, width: 25, height: 22, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 110, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  cardTwo: { label: 'Carta 2', visible: true, active: true, locked: false, critical: false, x: 37, y: 43, width: 25, height: 22, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 110, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  cardThree: { label: 'Carta 3', visible: true, active: true, locked: false, critical: false, x: 66, y: 43, width: 25, height: 22, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 110, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  giftRules: { label: 'Reglas de regalos', visible: true, active: true, locked: false, critical: false, x: 52, y: 67, width: 40, height: 10, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 100, lineHeight: 1.25, background: 'panel', backgroundOpacity: .9 },
  lastEvent: { label: 'Último seguidor / regalo', visible: true, active: true, locked: false, critical: false, x: 3, y: 81, width: 94, height: 5, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 110, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  queue: { label: 'Próximas consultas', visible: true, active: true, locked: false, critical: false, x: 3, y: 87, width: 94, height: 9, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 105, lineHeight: 1.2, background: 'panel', backgroundOpacity: .9 },
};
let overlayLayout = { ...defaultOverlayLayout };
function overlayLayoutFile() { return path.join(app.getPath('userData'), 'lirien-overlay-layout.json'); }
function overlayLayoutLimits(key) {
  const limits = { x: { min: 0, max: 94 }, y: { min: 0, max: 94 }, width: { min: 4, max: 95 }, height: { min: 2, max: 50 }, opacity: { min: 0, max: 1 }, rotation: { min: -12, max: 12 }, scale: { min: .25, max: 2 }, fontSize: { min: 70, max: 220 }, lineHeight: { min: .9, max: 1.8 }, animationSpeed: { min: .25, max: 3 }, backgroundOpacity: { min: 0, max: 1 } };
  if (key === 'brand') { limits.width = { min: 60, max: 95 }; limits.height = { min: 5, max: 14 }; limits.fontSize = { min: 90, max: 130 }; }
  if (key === 'hero') { limits.width = { min: 25, max: 50 }; limits.height = { min: 20, max: 38 }; }
  if (key === 'question') { limits.width = { min: 35, max: 48 }; limits.height = { min: 8, max: 18 }; limits.fontSize = { min: 95, max: 220 }; }
  if (key === 'response') { limits.width = { min: 35, max: 48 }; limits.height = { min: 10, max: 24 }; limits.fontSize = { min: 95, max: 220 }; }
  if (key === 'cardOne' || key === 'cardTwo' || key === 'cardThree') { limits.width = { min: 18, max: 31 }; limits.height = { min: 16, max: 28 }; limits.fontSize = { min: 95, max: 210 }; }
  if (key === 'giftRules') { limits.width = { min: 30, max: 48 }; limits.height = { min: 7, max: 15 }; }
  if (key === 'lastEvent') limits.height = { min: 3, max: 8 };
  if (key === 'queue') limits.height = { min: 5, max: 12 };
  return limits;
}
function clampOverlayLayoutItem(item, key) {
  const limits = overlayLayoutLimits(key);
  for (const field of Object.keys(limits)) {
    const value = Number(item[field]);
    if (!Number.isFinite(value)) continue;
    item[field] = Math.max(limits[field].min, Math.min(limits[field].max, value));
  }
  item.limits = limits;
  return item;
}
function mergeOverlayLayoutItem(item, key, saved = {}) {
  const merged = clampOverlayLayoutItem({ ...item, ...(saved || {}) }, key);
  if (item.critical) { merged.critical = true; merged.locked = true; }
  return merged;
}
function migrateLegacyOverlayLayout(saved) {
  const migrated = { ...(saved || {}) };
  if (migrated.card && !migrated.cardOne) { migrated.cardOne = migrated.card; migrated.cardTwo = migrated.card; migrated.cardThree = migrated.card; }
  if (migrated.footer && !migrated.giftRules) migrated.giftRules = migrated.footer;
  if (migrated.ticker && !migrated.lastEvent) migrated.lastEvent = migrated.ticker;
  if (migrated.fanTicker && !migrated.queue) migrated.queue = migrated.fanTicker;
  return migrated;
}
function loadOverlayLayout() { try { const saved = migrateLegacyOverlayLayout(JSON.parse(fs.readFileSync(overlayLayoutFile(), 'utf8'))); overlayLayout = Object.fromEntries(Object.entries(defaultOverlayLayout).map(([key, item]) => [key, mergeOverlayLayoutItem(item, key, saved[key])])); } catch {} }
function saveOverlayLayout(next) { const migrated = migrateLegacyOverlayLayout(next); overlayLayout = Object.fromEntries(Object.entries(defaultOverlayLayout).map(([key, item]) => [key, mergeOverlayLayoutItem(item, key, migrated[key])])); try { fs.mkdirSync(path.dirname(overlayLayoutFile()), { recursive: true }); fs.writeFileSync(overlayLayoutFile(), JSON.stringify(overlayLayout, null, 2)); } catch {} return overlayLayout; }

const liveState = {
  version: '1.0.4', connection: 'waiting', username: '@mragew.games', roomId: undefined,
  viewerCount: 0, followerCount: 0, chat: [], queue: ['@carlosm', '@sofi.yang', '@luisortiz', '@mariana', '@diegom', '@valentina'],
  ticker: 'LIRIEN está lista para recibir el próximo evento del LIVE', fanTicker: 'FAN CLUB · Esperando nuevos miembros',
  activeEvent: 'idle', activeUser: '@usuario', activeGift: '', cards: 0, readingTitle: 'ESPERANDO LECTURA',
  readingText: 'LIRIEN está lista para recibir preguntas, seguidores, tap tap acumulados y regalos configurados.',
  animation: 'ambient', activity: [], timestamp: Date.now(),
};

function rendererRoot() { return path.join(__dirname, '..', 'dist', 'public'); }
function overlayProfileDirectory() { return path.join(app.getPath('userData'), 'overlay-server', 'profiles', 'default'); }
function ensureOverlayProfile() {
  try {
    const directory = overlayProfileDirectory();
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'profile.json'), JSON.stringify({ name: 'LIRIEN Principal', version: APP_VERSION, overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, mobileUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/mobile.html`, updatedAt: new Date().toISOString() }, null, 2));
  } catch {}
}
function assetStatus() {
  const root = rendererRoot();
  return {
    index: fs.existsSync(path.join(root, 'index.html')),
    hologram: fs.existsSync(path.join(root, 'assets', 'lirien-hologram-approved.png')),
    cards: oracleCards.map((card) => fs.existsSync(path.join(root, 'assets', 'cards', `${card.id}.jpg`))),
    cardCount: oracleCards.length,
    cardsReady: oracleCards.every((card) => fs.existsSync(path.join(root, 'assets', 'cards', `${card.id}.jpg`))),
  };
}
function mimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' })[ext] || 'application/octet-stream';
}
function updateState(type, data = {}) {
  if (type === 'viewers') {
    liveState.viewerCount = Number(data.count || 0);
    if (data.followerCount != null) liveState.followerCount = Number(data.followerCount || 0);
    liveState.timestamp = Date.now();
    return;
  }
  if (['connection', 'reconnect', 'disconnect', 'error'].includes(type)) {
    liveState.timestamp = Date.now();
    return;
  }
  if (type === 'streamEnd') {
    liveState.connection = 'ended';
    liveState.ticker = `LIVE FINALIZADO · ${liveUsername}`;
    liveState.animation = 'ambient';
    liveState.timestamp = Date.now();
    return;
  }
  const user = data.user || data.username || liveState.activeUser || '@usuario';
  const eventMap = {
    chat: { activeEvent: 'NUEVA CONSULTA', activeUser: user, ticker: `NUEVA CONSULTA · ${user} · ${data.comment || 'mensaje recibido'}`, cards: 0, activeGift: '', readingTitle: 'CONSEJO BREVE', animation: 'scan' },
    follow: { activeEvent: 'NUEVO SEGUIDOR', activeUser: user, ticker: `NUEVO SEGUIDOR · ${user} · 1 pregunta + 1 carta`, cards: 0, activeGift: 'Seguir', readingTitle: 'PREPARANDO UNA CARTA', animation: 'violet' },
    like: { activeEvent: 'TAPS DEL LIVE', activeUser: user, ticker: `TAPS · ${user} · ${data.count || 1}`, cards: 0, activeGift: '', readingTitle: 'ACUMULANDO TAP TAPS', animation: 'scan' },
    gift: { activeEvent: String(data.gift || 'REGALO').toUpperCase(), activeUser: user, activeGift: data.gift || 'regalo', ticker: `${String(data.gift || 'REGALO').toUpperCase()} · ${user}${data.count > 1 ? ` · x${data.count}` : ''}`, cards: 0, readingTitle: 'EVENTO RECIBIDO', animation: data.animation || 'rose' },
    member: { activeEvent: 'NUEVO MIEMBRO FAN CLUB', activeUser: user, fanTicker: `NUEVO MIEMBRO FAN CLUB · ${user}`, ticker: `QUIÉREME · ${user} · 2 cartas`, cards: 0, activeGift: 'Quiéreme', readingTitle: 'PREPARANDO DOS CARTAS', animation: 'heart' },
    share: { activeEvent: 'NUEVO SHARE', activeUser: user, ticker: `NUEVO SHARE · ${user}`, cards: 0, activeGift: '', readingTitle: 'ACTIVIDAD DEL LIVE', animation: 'violet' },
  };
  if (eventMap[type]) Object.assign(liveState, eventMap[type]);
  if (type === 'gift') {
    const match = data.giftId == null ? undefined : giftConfig[String(data.giftId)];
    if (match) Object.assign(liveState, { cards: match.cards || 0, animation: match.animation || 'rose', readingTitle: match.cards > 2 ? 'LECTURA COMPLETA' : match.cards > 1 ? 'DOS CARTAS' : match.cards ? 'UNA CARTA' : 'CONSEJO BREVE' });
  }
  if (type === 'chat' && data.comment) liveState.chat = [{ user, comment: data.comment }, ...liveState.chat].slice(0, 6);
  if (['follow', 'gift', 'member'].includes(type) && user !== '@usuario') liveState.queue = [user, ...liveState.queue.filter((item) => item !== user)].slice(0, 6);
  liveState.activity = [{ type, user, gift: data.gift || '', action: type === 'gift' ? (giftConfig[String(data.giftId)] ? 'Regla configurada' : 'Evento recibido · sin regla') : type === 'follow' ? 'Seguidor · lectura independiente' : type === 'like' ? 'Taps · acumulando' : type === 'member' ? 'Fan Club · lectura independiente' : 'Evento recibido', cards: liveState.cards, state: type === 'gift' ? 'Procesando lectura' : 'Registrado', timestamp: Date.now() }, ...liveState.activity].slice(0, 12);
  liveState.timestamp = Date.now();
}
function isWindowAlive(target = win) {
  return Boolean(target && !target.isDestroyed() && target.webContents && !target.webContents.isDestroyed());
}
function emitNormalized(event) {
  updateState(event.type, event);
  const rule = event.type === 'gift' && event.giftId != null ? giftConfig[String(event.giftId)] : undefined;
  const experienceResult = experienceEngine?.handle(event, rule);
  if (experienceResult?.kind === 'gift' && experienceResult.configured === false) {
    liveState.ticker = `REGALO RECIBIDO · ${event.gift || 'Regalo TikTok'} · sin regla configurada`;
    liveState.activity = [{ type: event.type, user: event.user, gift: event.gift || '', action: 'Evento recibido · sin cartas', cards: 0, state: 'Registrado', timestamp: Date.now() }, ...liveState.activity].slice(0, 12);
  }
  const payload = { type: event.type, data: event, username: liveUsername, timestamp: event.timestamp };
  for (const client of overlayClients) {
    try { client.write(`event: ${event.type}\ndata: ${JSON.stringify(payload)}\n\n`); } catch { overlayClients.delete(client); }
  }
  if (isWindowAlive()) win.webContents.send('mara:event', payload);
}
function broadcastOverlayState(type, data = {}) {
  const payload = { type, data: { ...data, state: { ...liveState } }, username: liveUsername, timestamp: Date.now() };
  for (const client of overlayClients) { try { client.write(`event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`); } catch { overlayClients.delete(client); } }
  if (isWindowAlive()) win.webContents.send('mara:event', payload);
}
function applyExperienceReading(reading) {
  const response = reading.response || {};
  liveState.activeEvent = String(reading.title || 'LECTURA LIRIEN').toUpperCase();
  liveState.activeUser = reading.user || '@usuario';
  liveState.activeGift = reading.gift || '';
  liveState.cards = reading.cards?.length || 0;
  liveState.cardNames = reading.cards?.map((card) => card.name) || [];
  liveState.readingTitle = response.title || 'LECTURA LIRIEN';
  liveState.readingText = response.shortText || response.fullText || 'LIRIEN está preparando tu lectura.';
  liveState.cardSegments = Array.isArray(response.cardSegments) ? response.cardSegments : [];
  liveState.readingSynthesis = response.overlayText || response.fullText || '';
  liveState.readingAdvice = response.advice || '';
  liveState.readingDisclaimer = response.disclaimer || '';
  liveState.gratitude = response.gratitude || '';
  liveState.responseSource = reading.responseSource || response.aiSource || 'local';
  liveState.aiStatus = response.aiStatus || 'local';
  liveState.domain = reading.domain || '';
  liveState.spread = reading.spread || '';
  liveState.positions = Array.isArray(reading.positions) ? reading.positions : [];
  liveState.animation = reading.animation || 'violet';
  liveState.animationIntensity = reading.animationIntensity || runtimeSettings.animationIntensity;
  liveState.ticker = `${liveState.activeEvent} · ${liveState.activeUser}${reading.gift ? ` · ${reading.gift}` : ''} · ${liveState.cards} carta${liveState.cards === 1 ? '' : 's'}`;
  liveState.readingActive = true;
  liveState.readingQueue = Number(reading.queueLength || 0);
  liveState.activity = [{ type: reading.kind || 'reading', user: liveState.activeUser, gift: reading.gift || '', action: response.title || 'Lectura generada', cards: liveState.cards, state: 'Procesando lectura', timestamp: Date.now() }, ...liveState.activity].slice(0, 12);
  liveState.timestamp = Date.now();
  broadcastOverlayState('reading', { reading });
}
function applySocialResponse(response) {
  liveState.activeEvent = 'LIRIEN RESPONDE';
  liveState.activeUser = response.user || '@usuario';
  liveState.activeGift = '';
  liveState.cards = 0;
  liveState.cardNames = [];
  liveState.cardSegments = [];
  liveState.readingSynthesis = '';
  liveState.readingAdvice = '';
  liveState.readingDisclaimer = '';
  liveState.gratitude = '';
  liveState.domain = '';
  liveState.spread = '';
  liveState.positions = [];
  liveState.readingTitle = response.kind === 'question' ? 'CONSEJO BASE' : response.inviteFollow ? 'INVITACIÓN A PARTICIPAR' : 'MENSAJE DE LIRIEN';
  liveState.readingText = response.text || 'Hola, bienvenida a LIRIEN.';
  liveState.animation = 'ambient';
  liveState.ticker = `${liveState.readingTitle} · ${liveState.activeUser}`;
  liveState.readingActive = false;
  liveState.timestamp = Date.now();
  broadcastOverlayState('socialResponse', { response });
}
function finishExperienceReading(state = {}) {
  liveState.readingActive = false;
  liveState.readingQueue = Number(state.queueLength || 0);
  liveState.timestamp = Date.now();
  broadcastOverlayState('readingEnd', { queueLength: liveState.readingQueue });
}
function emit(type, data = {}, options = {}) {
  try {
    emitNormalized(normalizeEvent(type, data, options));
  } catch (error) {
    emitUi('eventError', { type, message: error?.message || 'Evento no soportado' });
  }
}
function emitUi(type, data = {}) {
  if (isWindowAlive()) win.webContents.send('mara:event', { type, data, username: liveUsername, timestamp: Date.now() });
}
function emitGift(data) {
  const gift = normalizeEvent('gift', data, { source: 'tiktok' });
  const providerEventId = String(gift.eventId || '');
  const now = Date.now();
  if (providerEventId && processedGiftEvents.has(providerEventId)) return;
  if (providerEventId) {
    processedGiftEvents.set(providerEventId, now);
    for (const [eventId, timestamp] of processedGiftEvents) if (now - timestamp > 120000) processedGiftEvents.delete(eventId);
  }
  const bufferKey = `${gift.user}:${gift.giftId || gift.gift}`;
  const totalCount = (giftRepeatBuffer.get(bufferKey) || 0) + gift.repeatCount;
  if (!gift.repeatEnd) { giftRepeatBuffer.set(bufferKey, totalCount); return; }
  giftRepeatBuffer.delete(bufferKey);
  const eventKey = `${gift.user}:${gift.giftId || gift.gift}`.toLowerCase();
  if ((giftCooldowns.get(eventKey) || 0) > now) return;
  giftCooldowns.set(eventKey, now + GIFT_COOLDOWN_MS);
  emitNormalized({ ...gift, repeatCount: totalCount, count: totalCount, timestamp: now, eventId: `gift:${gift.user}:${gift.giftId || gift.gift}:${now}` });
}
function simulateEvent(kind) {
  const testUsers = { chat: '@sofi.yang', follow: '@nuevo.seguidor', taps: '@usuario.activo', rosita: '@carlosm', quiereMe: '@sofi.yang', corazonCoreano: '@luisortiz', rosquilla: '@mariana', corazonManos: '@valentina' };
  const gift = kind === 'rosita' ? 'Rosita' : kind === 'quiereMe' ? 'Quiéreme' : kind === 'rosquilla' ? 'Rosquilla' : kind === 'corazonManos' ? 'Corazón con las manos' : undefined;
  const giftId = gift ? kind : undefined;
  const eventType = gift ? 'gift' : kind === 'taps' ? 'like' : kind === 'quiereMe' ? 'member' : kind;
  emit(eventType, { username: testUsers[kind] || '@prueba.lirien', comment: '¿Cómo va mi empresa?', gift, giftId, count: kind === 'taps' ? 2000 : 1, repeatCount: 1, repeatEnd: true }, { source: 'simulation' });
  return { ok: true, kind, timestamp: Date.now() };
}

function serveFile(relativePath, response) {
  const root = path.resolve(rendererRoot());
  const filePath = path.resolve(root, `.${relativePath}`);
  if (!filePath.startsWith(root)) { response.writeHead(403); response.end('Forbidden'); return; }
  fs.readFile(filePath, (error, data) => {
    if (error) { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('LIRIEN overlay resource not found'); return; }
    response.writeHead(200, { 'Content-Type': mimeType(filePath), 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(data);
  });
}
function startOverlayServer() {
  if (overlayListening) { serverState = 'ready'; return Promise.resolve(true); }
  if (overlayStartPromise) return overlayStartPromise;
  if (overlayServer) { try { overlayServer.close(); } catch {} overlayServer = undefined; }
  serverState = 'starting';
  emitUi('serverState', { state: serverState, preset: SESSION_PRESET, port: OVERLAY_PORT });
  overlayStartPromise = new Promise((resolve) => {
    ensureOverlayProfile();
    overlayServer = http.createServer((request, response) => {
    response.setHeader('X-LIRIEN-Version', APP_VERSION);
    const requestUrl = new URL(request.url || '/', `http://127.0.0.1:${OVERLAY_PORT}`);
    if (requestUrl.pathname === '/api/mara/state' || requestUrl.pathname === '/api/lirien/state') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(JSON.stringify({ ...liveState, version: APP_VERSION, username: `@${liveUsername}`, connection: liveConnectionState, overlayRunning: overlayListening, overlayError, liveConnectionState, eventStreamReady, preset: SESSION_PRESET, presetState, serverState, serverPort: OVERLAY_PORT, overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html` })); return; }
    if (requestUrl.pathname === '/api/mara/layout' || requestUrl.pathname === '/api/lirien/layout') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(JSON.stringify(overlayLayout)); return; }
    if (requestUrl.pathname === '/api/mara/activity' || requestUrl.pathname === '/api/lirien/activity') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(JSON.stringify(liveState.activity || [])); return; }
    if (requestUrl.pathname === '/api/mara/profile' || requestUrl.pathname === '/api/lirien/profile') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(JSON.stringify({ name: 'LIRIEN Principal', version: APP_VERSION, overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, mobileUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/mobile.html` })); return; }
    if (requestUrl.pathname === '/api/mara/health' || requestUrl.pathname === '/api/lirien/health') { const assets = assetStatus(); response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }); response.end(JSON.stringify({ ok: serverState === 'ready' && !overlayError && assets.index && assets.hologram && assets.cardsReady, preset: SESSION_PRESET, presetState, serverState, serverPort: OVERLAY_PORT, overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, overlayRunning: overlayListening, overlayError, liveConnectionState, eventStreamReady, assets })); return; }
    if (requestUrl.pathname === '/api/mara/events' || requestUrl.pathname === '/api/lirien/events') { response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-store', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*' }); response.write(`event: ready\ndata: ${JSON.stringify({ type: 'ready', data: { version: APP_VERSION, state: liveState } })}\n\n`); overlayClients.add(response); request.on('close', () => overlayClients.delete(response)); return; }
    if (requestUrl.pathname === '/api/mara/test-event' || requestUrl.pathname === '/api/lirien/test-event') { const kind = requestUrl.searchParams.get('kind') || 'chat'; const result = simulateEvent(kind); response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(JSON.stringify(result)); return; }
    let relativePath = decodeURIComponent(requestUrl.pathname);
    if (relativePath === '/' || relativePath === '/mara-overlay' || relativePath === '/mara-overlay/' || relativePath === '/mara-overlay/index.html' || relativePath === '/lirien-overlay' || relativePath === '/lirien-overlay/' || relativePath === '/lirien-overlay/index.html' || relativePath === '/lirien-overlay/mobile.html') relativePath = '/index.html';
    else if (relativePath.startsWith('/lirien-overlay/') || relativePath.startsWith('/mara-overlay/')) relativePath = relativePath.replace(/^\/(?:lirien-overlay|mara-overlay)/, '');
    serveFile(relativePath, response);
    });
  overlayServer.on('listening', () => {
    overlayListening = true;
    serverState = 'ready';
    presetState = 'ready';
    overlayError = '';
    overlayStartPromise = undefined;
    resolve(true);
    if (isWindowAlive()) win.webContents.send('mara:event', { type: 'overlayReady', data: { port: OVERLAY_PORT }, timestamp: Date.now() });
    emitUi('serverState', { state: serverState, preset: SESSION_PRESET, port: OVERLAY_PORT, overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html` });
  });
  overlayServer.on('error', (error) => { overlayListening = false; serverState = 'error'; overlayError = error.code === 'EADDRINUSE' ? `El puerto ${OVERLAY_PORT} está ocupado. Cierra otra instancia de LIRIEN y pulsa Reiniciar overlay.` : (error.message || 'No se pudo iniciar el servidor overlay.'); overlayStartPromise = undefined; resolve(false); emitUi('serverState', { state: serverState, preset: SESSION_PRESET, port: OVERLAY_PORT, error: overlayError }); emitUi('overlayError', { message: overlayError }); });
  overlayServer.on('clientError', (error, socket) => { try { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch {} });
  try { overlayServer.listen({ port: OVERLAY_PORT, host: '127.0.0.1', exclusive: true }); } catch (error) { serverState = 'error'; overlayError = error.message || 'No se pudo iniciar el servidor overlay.'; overlayStartPromise = undefined; resolve(false); emitUi('serverState', { state: serverState, preset: SESSION_PRESET, port: OVERLAY_PORT, error: overlayError }); emitUi('overlayError', { message: overlayError }); }
  });
  return overlayStartPromise;
}
function stopOverlayServer() { for (const client of overlayClients) { try { client.end(); } catch {} } overlayClients.clear(); if (!overlayServer) { serverState = 'stopped'; return; } try { overlayServer.close(); } catch {} overlayListening = false; serverState = 'stopped'; overlayStartPromise = undefined; overlayServer = undefined; emitUi('serverState', { state: serverState, preset: SESSION_PRESET, port: OVERLAY_PORT }); }
function disconnectLive() {
  if (liveConnection) { liveConnection.disconnect().catch(() => {}); liveConnection.removeAllListeners(); liveConnection = undefined; }
  tiktokConnected = false; liveConnectionState = 'disconnected'; sessionState = tiktokAuth?.status?.().connected ? 'authorized' : 'stopped'; liveState.connection = 'disconnected'; liveState.timestamp = Date.now(); emit('connection', { connected: false, username: liveUsername, reason: 'user' }, { source: 'system' });
}
function isOfflineError(error) { return /not online|offline|couldn't find|no live/i.test(String(error?.message || error || '')); }
async function connectLive(username) {
  const normalized = String(username || '').trim().replace(/^@/, '');
  if (!normalized) throw new Error('Escribe un usuario de TikTok LIVE.');
  if (!tiktokAuth?.status?.().connected) throw new Error('Autoriza primero la cuenta de TikTok para iniciar la experiencia LIRIEN.');
  if (!connectionModes.has(connectionMode)) connectionMode = 'server';
  await startOverlayServer();
  disconnectLive();
  sessionState = 'starting'; liveUsername = normalized; liveConnectionState = 'searching'; liveState.username = `@${normalized}`; liveState.connection = 'searching'; emitUi('sessionState', { state: sessionState, preset: SESSION_PRESET, overlayRunning: overlayListening }); emitUi('connectionSearching', { username: normalized });
  liveConnection = new LirienLiveConnector({ maxReconnectAttempts: 8, reconnectDelayMs: 2500 });
  liveConnection.on('connecting', (data) => emitUi('connectionSearching', data));
  liveConnection.on('reconnect', (data) => { liveConnectionState = 'searching'; emitUi('reconnect', data); });
  liveConnection.on('reconnectAttempt', (data) => emitUi('reconnectAttempt', data));
  liveConnection.on('chat', (data) => emit('chat', data, { source: 'tiktok' }));
  liveConnection.on('gift', emitGift);
  liveConnection.on('follow', (data) => emit('follow', data, { source: 'tiktok' }));
  liveConnection.on('like', (data) => emit('like', data, { source: 'tiktok' }));
  liveConnection.on('share', (data) => emit('share', data, { source: 'tiktok' }));
  liveConnection.on('member', (data) => emit('member', data, { source: 'tiktok' }));
  liveConnection.on('viewers', (data) => emit('viewers', data, { source: 'tiktok' }));
  liveConnection.on('streamEnd', () => { tiktokConnected = false; liveConnectionState = 'ended'; sessionState = 'stopped'; emit('streamEnd', {}); emitUi('sessionState', { state: sessionState, preset: SESSION_PRESET, overlayRunning: overlayListening }); });
  liveConnection.on('error', (data) => { tiktokConnected = false; liveConnectionState = 'error'; sessionState = 'error'; liveState.connection = 'error'; emit('error', data, { source: 'tiktok' }); emitUi('connectionError', { message: data?.message || 'Error del conector LIVE', reason: 'error' }); });
  try {
    const state = await liveConnection.connect(normalized);
    tiktokConnected = true; liveConnectionState = 'connected'; sessionState = 'live'; liveState.connection = 'connected'; liveState.roomId = state.roomId; emitUi('sessionState', { state: sessionState, preset: SESSION_PRESET, overlayRunning: overlayListening, roomId: state.roomId }); emitUi('connection', { connected: true, roomId: state.roomId, username: normalized });
    return { connected: true, username: normalized, roomId: state.roomId };
  } catch (error) {
    tiktokConnected = false; liveConnectionState = isOfflineError(error) ? 'offline' : 'error'; sessionState = 'error'; liveState.connection = liveConnectionState; liveState.timestamp = Date.now(); emitUi('sessionState', { state: sessionState, preset: SESSION_PRESET, overlayRunning: overlayListening });
    const message = isOfflineError(error) ? `No se encontró un LIVE activo para @${normalized}. Verifica que la cuenta esté transmitiendo.` : (error?.message || 'No se pudo conectar al LIVE de LIRIEN.');
    emitUi('connectionError', { message, reason: isOfflineError(error) ? 'offline' : 'error' });
    if (liveConnection) { try { liveConnection.disconnect(); } catch {} try { liveConnection.removeAllListeners(); } catch {} liveConnection = undefined; }
    return { connected: false, error: message };
  }
}
function createWindow() {
  win = new BrowserWindow({ width: 1500, height: 960, minWidth: 1180, minHeight: 760, backgroundColor: '#080611', title: 'LIRIEN - El Oráculo Digital de AGEW MARK', icon: path.join(app.getAppPath(), 'build', 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(rendererRoot(), 'index.html'));
}
function openVerticalWindow() {
  if (verticalWindow && !verticalWindow.isDestroyed()) { verticalWindow.show(); verticalWindow.focus(); return true; }
  verticalWindow = new BrowserWindow({ width: 360, height: 640, minWidth: 270, minHeight: 480, show: false, backgroundColor: '#080611', title: 'LIRIEN · Ventana vertical 9:16', webPreferences: { contextIsolation: true, nodeIntegration: false } });
  verticalWindow.setAspectRatio(9 / 16);
  verticalWindow.once('ready-to-show', () => { if (verticalWindow && !verticalWindow.isDestroyed()) { verticalWindow.show(); verticalWindow.focus(); } });
  verticalWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => emitUi('verticalWindowError', { message: `No se pudo cargar el overlay vertical (${errorCode}): ${errorDescription}` }));
  verticalWindow.on('closed', () => { verticalWindow = undefined; emitUi('verticalWindow', { open: false }); });
  verticalWindow.loadURL(`http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`);
  emitUi('verticalWindow', { open: true, width: 360, height: 640, resolution: '1080x1920', aspectRatio: '9:16' });
  return true;
}
function closeVerticalWindow() { if (verticalWindow && !verticalWindow.isDestroyed()) verticalWindow.close(); verticalWindow = undefined; emitUi('verticalWindow', { open: false }); return true; }
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', () => {
    if (!isWindowAlive()) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(async () => { loadRuntimeSettings(); loadAiConfig(); loadGiftConfig(); loadActionRules(); loadOverlayLayout(); music = createMusicController(runtimeSettings, (state) => { runtimeSettings = normalizeRuntimeSettings({ ...runtimeSettings, ...state, musicPlaying: state.musicPlaying }); emitUi('musicState', state); }); experienceEngine = createExperienceEngine({ cards: oracleCards, actions: actionRules, createAdvancedReading: createMaraOracleRuntime(oracleCards), interpretReading: aiInterpreter, interpretQuestion: aiInterpreter, getSettings: () => ({ durationMs: runtimeSettings.responseDuration * 1000, socialCooldownSec: runtimeSettings.eventCooldown, socialInviteRate: runtimeSettings.socialInviteRate, autoResponse: runtimeSettings.autoResponse, fanClubEnabled: runtimeSettings.fanClubEnabled, animationIntensity: runtimeSettings.animationIntensity, cardIntervalMs: runtimeSettings.cardIntervalMs, readingRecoveryMs: runtimeSettings.readingRecoveryMs }), onReading: applyExperienceReading, onReadingEnd: finishExperienceReading, onSocialResponse: applySocialResponse, speak: (text, speechOptions = {}) => { if (speechOptions.enabled === false || runtimeSettings.voice === 'silent') return undefined; music?.setDucked(true); emitUi('ttsStart', { music: music?.getState(), ttsVolume: runtimeSettings.ttsVolume }); return tts.speak(text, { voice: runtimeSettings.voice, voiceName: runtimeSettings.ttsVoiceName, language: 'es', speed: runtimeSettings.ttsSpeed, volume: runtimeSettings.ttsVolume }).finally(() => { music?.setDucked(false); emitUi('ttsEnd', { music: music?.getState(), ttsVolume: runtimeSettings.ttsVolume }); }); } }); tiktokAuth = createTikTokAuth({ app, shell, safeStorage, emit: emitUi }); const auth = tiktokAuth.load(); sessionState = auth.connected ? 'authorized' : 'idle'; eventStreamReady = true; createWindow(); await startOverlayServer(); setInterval(() => { tiktokAuth?.refreshIfNeeded?.().catch((error) => emitUi('tiktokAuthError', { message: error?.message || 'No se pudo renovar la autorización de TikTok.' })); }, 60 * 1000); });
  ipcMain.handle('mara:status', () => ({ version: APP_VERSION, platform: process.platform, voice: tts.status().available, tts: tts.status(), overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, mobileOverlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/mobile.html`, overlayRunning: overlayListening, overlayError, overlayPort: OVERLAY_PORT, ai: aiStatus(), serverState, presetState, verticalWindowOpen: Boolean(verticalWindow && !verticalWindow.isDestroyed()), verticalWindowSize: { width: 360, height: 640 }, outputResolution: '1080x1920', outputAspectRatio: '9:16', tiktokConnected, liveConnectionState, eventStreamReady, connection: liveConnectionState, connectionMode, liveUsername: `@${liveUsername}`, followerCount: liveState.followerCount || 0, sessionState, preset: SESSION_PRESET, tiktokAuth: tiktokAuth?.status?.() }));
  ipcMain.handle('mara:ai-status', () => aiStatus());
  ipcMain.handle('mara:ai-configure', (_event, input) => saveAiConfig(input || {}));
  ipcMain.handle('mara:ai-reset', () => clearAiConfig());
  ipcMain.handle('mara:ai-connection-test', () => testAiConnection());
  ipcMain.handle('mara:ai-models', () => listAiModels());
  ipcMain.handle('mara:ai-cancel', () => cancelAiRequest());
  ipcMain.handle('mara:ai-test', () => testAiResponse());
  ipcMain.handle('mara:get-settings', () => runtimeSettings);
  ipcMain.handle('mara:set-settings', (_event, settings) => { const next = saveRuntimeSettings(settings || {}); music?.setSettings(next); return { ok: true, settings: runtimeSettings }; });
  ipcMain.handle('mara:music-state', () => music?.getState() || normalizeMusicSettings(runtimeSettings));
  ipcMain.handle('mara:music-play', () => music?.play() || normalizeMusicSettings(runtimeSettings));
  ipcMain.handle('mara:music-pause', () => music?.pause() || normalizeMusicSettings(runtimeSettings));
  ipcMain.handle('mara:music-resume', () => music?.resume() || normalizeMusicSettings(runtimeSettings));
  ipcMain.handle('mara:music-stop', () => music?.stop() || normalizeMusicSettings(runtimeSettings));
  ipcMain.handle('mara:music-settings', (_event, settings) => { const next = music?.setSettings(settings || {}) || normalizeMusicSettings({ ...runtimeSettings, ...(settings || {}) }); saveRuntimeSettings({ ...runtimeSettings, ...next }); return next; });
  ipcMain.handle('mara:test-tts', async (_event, input = {}) => { if (runtimeSettings.voice === 'silent') return { ok: false, error: 'El modo de voz está configurado como silencioso.' }; music?.setDucked(true); emitUi('ttsStart', { music: music?.getState(), ttsVolume: runtimeSettings.ttsVolume }); try { return await tts.speak(String(input.text || 'Esta es una prueba de voz de LIRIEN.'), { voice: runtimeSettings.voice, voiceName: runtimeSettings.ttsVoiceName, language: 'es', speed: runtimeSettings.ttsSpeed, volume: runtimeSettings.ttsVolume }); } finally { music?.setDucked(false); emitUi('ttsEnd', { music: music?.getState(), ttsVolume: runtimeSettings.ttsVolume }); } });
  ipcMain.handle('mara:stop-tts', () => { const result = tts.stop(); music?.setDucked(false); emitUi('ttsEnd', { music: music?.getState(), stopped: true }); return result; });
  ipcMain.handle('mara:list-tts-voices', () => tts.listVoices());
  ipcMain.handle('mara:start-overlay', async () => { const ok = await startOverlayServer(); return { overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, overlayRunning: ok && overlayListening, overlayError, overlayPort: OVERLAY_PORT, ai: aiStatus(), serverState, presetState, preset: SESSION_PRESET }; });
  ipcMain.handle('mara:restart-overlay', async () => { stopOverlayServer(); const ok = await startOverlayServer(); return { overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, overlayRunning: ok && overlayListening, overlayError, overlayPort: OVERLAY_PORT, ai: aiStatus(), serverState, presetState, preset: SESSION_PRESET }; });
  ipcMain.handle('mara:open-vertical-window', async () => { const ok = await startOverlayServer(); return { ok: ok && openVerticalWindow(), verticalWindowOpen: Boolean(verticalWindow && !verticalWindow.isDestroyed()), outputResolution: '1080x1920', outputAspectRatio: '9:16' }; });
  ipcMain.handle('mara:close-vertical-window', () => ({ ok: closeVerticalWindow(), verticalWindowOpen: false }));
  ipcMain.handle('mara:connect-live', async (_event, username) => { try { return await connectLive(username); } catch (error) { const message = error?.message || 'No se pudo conectar al LIVE.'; emitUi('connectionError', { message, reason: isOfflineError(error) ? 'offline' : 'error' }); return { connected: false, error: message }; } });
  ipcMain.handle('mara:disconnect-live', () => { disconnectLive(); return { connected: false, sessionState }; });
  ipcMain.handle('mara:set-connection-mode', (_event, mode) => { connectionMode = connectionModes.has(String(mode)) ? String(mode) : 'fallback'; return { ok: true, connectionMode }; });
  ipcMain.handle('mara:tiktok-auth-status', () => tiktokAuth?.status?.() || { configured: false, connected: false });
  ipcMain.handle('mara:configure-tiktok-auth', (_event, credentials) => { try { return { ok: true, auth: tiktokAuth.saveConfig(credentials) }; } catch (error) { return { ok: false, error: error?.message || 'No se pudieron guardar las credenciales de TikTok.', auth: tiktokAuth.status() }; } });
  ipcMain.handle('mara:reset-tiktok-auth-config', () => { try { return { ok: true, auth: tiktokAuth.clearConfig() }; } catch (error) { return { ok: false, error: error?.message || 'No se pudieron restablecer las credenciales de TikTok.', auth: tiktokAuth.status() }; } });
  ipcMain.handle('mara:start-tiktok-auth', async () => { try { return await tiktokAuth.start(); } catch (error) { const message = error?.message || 'No se pudo iniciar la autorización de TikTok.'; emitUi('tiktokAuthError', { message }); return { ok: false, error: message, auth: tiktokAuth.status() }; } });
  ipcMain.handle('mara:cancel-tiktok-auth', () => tiktokAuth?.cancel?.() || { configured: false, connected: false });
  ipcMain.handle('mara:logout-tiktok', async () => { if (tiktokConnected) disconnectLive(); sessionState = 'idle'; return tiktokAuth.logout(); });
  ipcMain.handle('mara:get-gift-config', () => giftConfig);
  ipcMain.handle('mara:set-gift-config', (_event, config) => { giftConfig = normalizeGiftConfig({ ...defaultGiftConfig, ...(config || {}) }); saveGiftConfig(); return { ok: true, config: giftConfig }; });
  ipcMain.handle('mara:get-action-rules', () => actionRules);
  ipcMain.handle('mara:set-action-rules', (_event, rules) => { const next = normalizeActionRules(rules || {}); for (const key of Object.keys(actionRules)) delete actionRules[key]; Object.assign(actionRules, next); giftConfig = { ...giftConfig, ...giftRulesById(actionRules) }; saveActionRules(); saveGiftConfig(); return { ok: true, rules: actionRules }; });
  ipcMain.handle('mara:get-overlay-layout', () => overlayLayout);
  ipcMain.handle('mara:set-overlay-layout', (_event, layout) => ({ ok: true, layout: saveOverlayLayout(layout) }));
  ipcMain.handle('mara:get-gifts', async (_event, username) => {
    if (!tiktokAuth?.status?.().connected) return { ok: false, error: 'Autoriza primero la cuenta de TikTok para cargar el catálogo real.' };
    if (!tiktokConnected) return { ok: false, error: 'Conecta un LIVE activo antes de cargar el catálogo real de regalos.' };
    const normalized = String(username || liveUsername || '').trim().replace(/^@/, '');
    if (!normalized) return { ok: false, error: 'Indica un usuario LIVE.' };
    try {
      const probe = new LirienLiveConnector({ maxReconnectAttempts: 0 });
      const gifts = await probe.fetchAvailableGifts(normalized);
      return { ok: true, gifts: (gifts || []).map((gift) => ({ id: String(gift.id || gift.giftId || ''), name: gift.name || gift.giftName || 'Regalo TikTok', icon: gift.icon?.urlList?.[0] || gift.icon || '', diamondCount: Number(gift.diamondCount || gift.diamondCost || 0) })) };
    } catch (error) { return { ok: false, error: error?.message || 'TikTok no devolvió el catálogo de regalos.' }; }
  });
  ipcMain.handle('mara:test-event', (_event, kind) => simulateEvent(kind));
  app.on('window-all-closed', () => { disconnectLive(); stopOverlayServer(); if (process.platform !== 'darwin') app.quit(); });
}

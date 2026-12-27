const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { normalizeEvent } = require('./event-normalizer.cjs');
const { createEventOrchestrator } = require('./event-orchestrator.cjs');
const { createTikTokAuth } = require('./tiktok-auth.cjs');
const { LirienLiveConnector } = require('./live-connector.cjs');
const { createExperienceEngine } = require('./lirien-experience.cjs');
const { createMaraOracleRuntime } = require('./mara-oracle-runtime.cjs');
const { createAiInterpreter } = require('./lirien-ai-interpreter.cjs');
const { publicReadingPayload, publicOverlayState, publicEventData, publicActivityPayload, publicOverlayLayout, publicSocialResponsePayload, publicTikTokAuthStatus, publicDiagnostics, safeRendererEventData, publicOverlayError } = require('./overlay-payload.cjs');
const { createGiftEmitter } = require('./gift-aggregation.cjs');
const { createTtsPlaybackCoordinator } = require('./tts-playback.cjs');
const { persistOverlayLayout } = require('./overlay-layout-store.cjs');
const { defaultActionRules, normalizeAction, normalizeActionRules, reconcileGiftConfig, resolveGiftRule } = require('./action-rules.cjs');
const { createGeminiProvider, DEFAULT_GEMINI_MODEL, isValidGeminiModel } = require('./gemini-provider.cjs');
const { createGeminiCredentialStore } = require('./gemini-credentials.cjs');
const { isTrustedMainRendererEvent } = require('./ipc-security.cjs');
const { overlayRequestPolicy } = require('./overlay-security.cjs');
const { resolvePresentationTiming } = require('./presentation-timing.cjs');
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
let giftEmitter;
let ttsPlayback;
let tiktokAuth;
let geminiCredentialStore;
let geminiProvider;
let geminiAiInterpreter;
let activeAiInterpreter;
let defaultAiInterpreter;
let geminiModel = DEFAULT_GEMINI_MODEL;
let aiProvider = 'gemini';
let defaultAiProvider = 'gemini';
let aiConnectionState = 'unconfigured';
let aiError;
let aiInterpreter = async (input = {}, callOptions = {}) => {
  if (!activeAiInterpreter) return { ...(input.fallback || {}), aiStatus: 'fallback', aiSource: 'local' };
  try {
    const response = await activeAiInterpreter(input, callOptions);
    if (aiProvider === 'gemini' && geminiCredentialStore?.isConfigured?.()) {
      if (response?.aiStatus === 'generated') { aiConnectionState = 'connected'; aiError = undefined; }
      else if (response?.aiStatus === 'fallback') { aiConnectionState = 'error'; aiError = 'GEMINI_RESPONSE_FALLBACK'; }
    }
    return response;
  } catch (error) {
    if (aiProvider === 'gemini' && geminiCredentialStore?.isConfigured?.()) { aiConnectionState = 'error'; aiError = safeAiError(error); }
    throw error;
  }
};
const defaultRuntimeSettings = { voice: 'local', responseMode: 'extended', responseDuration: 12, animationIntensity: 'standard', fanClubEnabled: true, autoResponse: true, eventCooldown: 4, socialInviteRate: 0.25, ttsSpeed: 155, ttsVolume: 0.85, cardIntervalMs: 1400, readingRecoveryMs: 700, queueWaitTimeoutMs: 300000, aiTimeoutMs: 10000, ttsTimeoutMs: 30000, maxSessionMs: 60000, musicEnabled: false, musicVolume: 0.18, musicDuckedVolume: 0.045, musicTrack: 'audio/lirien-mystic-business.mp3', musicLoop: true, musicPlaying: false };
let runtimeSettings = { ...defaultRuntimeSettings };
let music;
const overlayClients = new Set();
const OVERLAY_PORT = 8790;
const connectionModes = new Set(['server', 'fallback']);
let connectionMode = 'server';
const defaultGiftConfig = {
  follow: { action: 'Seguir · 1 pregunta + 1 carta', cards: 1, queueMove: 0, animation: 'violet', response: true, enabled: true },
  taps2000: { action: '2.000 tap tap · persona al azar', cards: 1, queueMove: 0, animation: 'scan', response: true, enabled: true },
  rosita: { action: 'Rosita · 1 pregunta + 1 carta · subir 1 posición', cards: 1, queueMove: 1, animation: 'rose', response: true, enabled: true },
  quiereMe: { action: 'Quiéreme / Club de fans · 1 pregunta + 2 cartas', cards: 2, queueMove: 0, animation: 'heart', response: true, enabled: true },
  rosquilla: { action: 'Rosquilla · 1 pregunta + 2 cartas · subir 2 posiciones', cards: 2, queueMove: 2, animation: 'gold', response: true, enabled: true },
  corazonManos: { action: 'lectura completa', cards: 3, queueMove: 0, animation: 'burst', response: true },
};
let giftConfig = { ...defaultGiftConfig };
let actionRules = normalizeActionRules(defaultActionRules);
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
  const previousRules = actionRules;
  try { actionRules = normalizeActionRules(JSON.parse(fs.readFileSync(actionRulesFile(), 'utf8'))); }
  catch {
    actionRules = normalizeActionRules(defaultActionRules);
    const legacyKeys = new Set(Object.keys(defaultGiftConfig));
    for (const [giftId, rule] of Object.entries(giftConfig)) {
      if (legacyKeys.has(giftId) || actionRules[giftId]) continue;
      actionRules[`gift-${giftId}`] = normalizeAction({ ...rule, id: `gift-${giftId}`, name: rule.giftName || rule.action || `Regalo ${giftId}`, type: 'gift', giftId, responseMode: Number(rule.cards) >= 3 ? 'deep' : Number(rule.cards) === 2 ? 'extended' : 'brief' }, { id: `gift-${giftId}`, type: 'gift', giftId });
    }
  }
  giftConfig = reconcileGiftConfig(giftConfig, actionRules, previousRules);
}
function saveActionRules() { try { fs.mkdirSync(path.dirname(actionRulesFile()), { recursive: true }); fs.writeFileSync(actionRulesFile(), JSON.stringify(actionRules, null, 2)); } catch {} }
function runtimeSettingsFile() { return path.join(app.getPath('userData'), 'lirien-settings.json'); }
function normalizeRuntimeSettings(settings = {}) {
  return {
    ...defaultRuntimeSettings,
    ...settings,
    voice: settings.voice === 'silent' ? 'silent' : 'local',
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
    queueWaitTimeoutMs: Math.max(1000, Math.min(600000, Number(settings.queueWaitTimeoutMs ?? defaultRuntimeSettings.queueWaitTimeoutMs))),
    aiTimeoutMs: Math.max(100, Math.min(60000, Number(settings.aiTimeoutMs ?? defaultRuntimeSettings.aiTimeoutMs))),
    ttsTimeoutMs: Math.max(1000, Math.min(180000, Number(settings.ttsTimeoutMs ?? defaultRuntimeSettings.ttsTimeoutMs))),
    maxSessionMs: Math.max(5000, Math.min(300000, Number(settings.maxSessionMs ?? defaultRuntimeSettings.maxSessionMs))),
    ...normalizeMusicSettings({ ...defaultRuntimeSettings, ...settings }),
  };
}
function loadRuntimeSettings() { try { runtimeSettings = normalizeRuntimeSettings(JSON.parse(fs.readFileSync(runtimeSettingsFile(), 'utf8'))); } catch { runtimeSettings = normalizeRuntimeSettings(defaultRuntimeSettings); } }
function geminiModelFile() { return path.join(app.getPath('userData'), 'gemini-model.json'); }
function loadGeminiModel() { try { const saved = JSON.parse(fs.readFileSync(geminiModelFile(), 'utf8')); if (isValidGeminiModel(saved.model)) geminiModel = String(saved.model).trim(); } catch {} }
function saveGeminiModel(model) {
  const nextModel = String(model || '').trim();
  if (!isValidGeminiModel(nextModel)) return false;
  const destination = geminiModelFile();
  const temporary = `${destination}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(temporary, JSON.stringify({ model: nextModel }), { mode: 0o600 });
    fs.renameSync(temporary, destination);
    geminiModel = nextModel;
    return true;
  } catch {
    try { fs.unlinkSync(temporary); } catch {}
    return false;
  }
}
function getAiStatus() {
  return {
    provider: aiProvider,
    model: geminiModel,
    configured: geminiCredentialStore?.isConfigured?.() === true,
    secureStorage: geminiCredentialStore?.encryptionAvailable?.() === true,
    connectionState: aiConnectionState,
    ...(aiError ? { error: aiError } : {}),
  };
}
function safeAiError(error) { return String(error?.message || 'GEMINI_REQUEST_FAILED').replace(/[^A-Z0-9_-]/gi, '_').slice(0, 80); }
async function withAiRequestTimeout(operation, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  try { return await operation({ signal: controller.signal }); }
  catch (error) { if (controller.signal.aborted) throw new Error('GEMINI_TIMEOUT'); throw error; }
  finally { clearTimeout(timer); }
}
function configureAi(input = {}) {
  const apiKey = String(input.apiKey || '').trim();
  const requestedModel = String(input.model || geminiModel).trim();
  if (!apiKey || apiKey.length > 4096) return { ok: false, status: getAiStatus(), error: 'La API key de Gemini es obligatoria y debe ser válida.' };
  if (!isValidGeminiModel(requestedModel)) return { ok: false, status: getAiStatus(), error: 'El identificador del modelo Gemini no es válido.' };
  if (!geminiCredentialStore?.encryptionAvailable?.()) return { ok: false, status: getAiStatus(), error: 'El almacenamiento seguro de Electron no está disponible; no se guardó la API key.' };
  const previousModel = geminiModel;
  if (!saveGeminiModel(requestedModel)) return { ok: false, status: getAiStatus(), error: 'No se pudo guardar la selección del modelo Gemini.' };
  if (!geminiCredentialStore.save(apiKey)) {
    saveGeminiModel(previousModel);
    return { ok: false, status: getAiStatus(), error: 'No se pudo guardar la API key en el almacenamiento seguro.' };
  }
  activeAiInterpreter = geminiAiInterpreter;
  aiProvider = 'gemini';
  aiConnectionState = 'configured';
  aiError = undefined;
  return { ok: true, status: getAiStatus() };
}
function resetAi() {
  if (geminiCredentialStore && !geminiCredentialStore.clear()) return { ok: false, status: getAiStatus(), error: 'No se pudo eliminar la API key guardada.' };
  activeAiInterpreter = defaultAiInterpreter || geminiAiInterpreter;
  aiProvider = defaultAiProvider;
  aiConnectionState = 'unconfigured';
  aiError = undefined;
  return { ok: true, status: getAiStatus() };
}
async function testAiConnection() {
  if (!geminiCredentialStore?.isConfigured?.()) return { ok: false, status: getAiStatus(), error: 'GEMINI_NOT_CONFIGURED' };
  const startedAt = Date.now();
  try {
    const result = await withAiRequestTimeout((requestOptions) => geminiProvider.checkConnection(requestOptions));
    aiConnectionState = 'connected';
    aiError = undefined;
    return { ok: true, status: getAiStatus(), latencyMs: Date.now() - startedAt, model: result.displayName || result.model };
  } catch (error) {
    aiError = safeAiError(error);
    aiConnectionState = 'error';
    return { ok: false, status: getAiStatus(), latencyMs: Date.now() - startedAt, model: geminiModel, error: aiError };
  }
}
async function listAiModels() {
  if (!geminiCredentialStore?.isConfigured?.()) return { ok: false, status: getAiStatus(), models: [], error: 'GEMINI_NOT_CONFIGURED' };
  try {
    const models = await withAiRequestTimeout((requestOptions) => geminiProvider.listModels(requestOptions));
    if (aiConnectionState === 'error') aiConnectionState = 'configured';
    aiError = undefined;
    return { ok: true, status: getAiStatus(), models };
  } catch (error) {
    const errorCode = safeAiError(error);
    aiError = errorCode;
    aiConnectionState = 'error';
    return { ok: false, status: getAiStatus(), models: [], error: errorCode };
  }
}
async function testAiResponse() {
  const startedAt = Date.now();
  const fallback = { title: 'PRUEBA IA', fullText: 'Fallback local MARA activo.', shortText: 'Fallback local activo.', advice: 'Configura Gemini para probar una respuesta externa.' };
  const response = await aiInterpreter({
    job: { readingId: `ai-test:${Date.now()}`, domain: 'business', question: 'Devuelve una frase breve de prueba para validar la interpretación de LIRIEN.' },
    reading: { domain: 'business', cards: [] },
    fallback,
  });
  const result = { fullText: response.fullText, shortText: response.shortText, advice: response.advice, aiSource: response.aiSource, aiStatus: response.aiStatus, latencyMs: Date.now() - startedAt };
  return { ok: response.aiStatus === 'generated', status: getAiStatus(), response: result };
}
function saveRuntimeSettings(next) { runtimeSettings = normalizeRuntimeSettings(next); try { fs.mkdirSync(path.dirname(runtimeSettingsFile()), { recursive: true }); fs.writeFileSync(runtimeSettingsFile(), JSON.stringify(runtimeSettings, null, 2)); } catch {} return runtimeSettings; }
const defaultOverlayLayout = {
  brand: { label: 'Logo y encabezado', visible: true, active: true, locked: true, critical: true, x: 5, y: 2, width: 90, height: 8, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 105, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  hero: { label: 'Holograma de LIRIEN', visible: true, active: true, locked: true, critical: true, x: 5, y: 9, width: 90, height: 45, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 100, lineHeight: 1.35, background: 'transparent', backgroundOpacity: .9 },
  question: { label: 'Pregunta', visible: true, active: true, locked: false, critical: false, x: 54, y: 29, width: 41, height: 6, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 115, lineHeight: 1.15, background: 'panel', backgroundOpacity: .9 },
  card: { label: 'Carta', visible: true, active: true, locked: false, critical: false, x: 68, y: 36, width: 22, height: 16, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 115, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  response: { label: 'Respuesta', visible: true, active: true, locked: false, critical: false, x: 54, y: 53, width: 42, height: 15, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 125, lineHeight: 1.4, background: 'panel', backgroundOpacity: .9 },
  ticker: { label: 'Ticker de eventos', visible: true, active: true, locked: false, critical: false, x: 5, y: 36.5, width: 90, height: 3.2, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 105, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  fanTicker: { label: 'Ticker Fan Club', visible: true, active: true, locked: false, critical: false, x: 5, y: 40, width: 90, height: 3.2, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 105, lineHeight: 1.1, background: 'panel', backgroundOpacity: .9 },
  footer: { label: 'Cuaderno y fila', visible: true, active: true, locked: false, critical: false, x: 54, y: 70, width: 42, height: 20, opacity: 1, rotation: 0, tone: 0, scale: 1, animationEnabled: true, animationSpeed: 1, textAlign: 'center', verticalAlign: 'center', fontSize: 105, lineHeight: 1.25, background: 'panel', backgroundOpacity: .9 },
};
let overlayLayout = { ...defaultOverlayLayout };
const connectionErrors = [];
const eventOrchestrator = createEventOrchestrator({ onError: (error) => { connectionErrors.unshift({ at: Date.now(), code: String(error?.code || 'EVENT_HANDLER_ERROR').replace(/[^A-Z0-9_-]/gi, '').slice(0, 48) || 'EVENT_HANDLER_ERROR' }); connectionErrors.length = Math.min(connectionErrors.length, 30); } });
function overlayLayoutFile() { return path.join(app.getPath('userData'), 'lirien-overlay-layout.json'); }
function overlayLayoutLimits(key) {
  const limits = { x: { min: 0, max: 94 }, y: { min: 0, max: 94 }, width: { min: 4, max: 95 }, height: { min: 2, max: 50 }, opacity: { min: 0, max: 1 }, rotation: { min: -12, max: 12 }, scale: { min: .25, max: 2 }, fontSize: { min: 70, max: 220 }, lineHeight: { min: .9, max: 1.8 }, animationSpeed: { min: .25, max: 3 }, backgroundOpacity: { min: 0, max: 1 } };
  if (key === 'brand') { limits.width = { min: 60, max: 95 }; limits.height = { min: 5, max: 14 }; limits.fontSize = { min: 90, max: 130 }; }
  if (key === 'hero') { limits.width = { min: 60, max: 95 }; limits.height = { min: 25, max: 55 }; }
  if (key === 'question') { limits.height = { min: 4, max: 14 }; limits.fontSize = { min: 85, max: 180 }; }
  if (key === 'card') { limits.width = { min: 12, max: 36 }; limits.height = { min: 10, max: 30 }; }
  if (key === 'response') { limits.height = { min: 10, max: 28 }; limits.fontSize = { min: 85, max: 180 }; }
  if (key === 'ticker' || key === 'fanTicker') { limits.height = { min: 2, max: 8 }; limits.fontSize = { min: 80, max: 150 }; }
  if (key === 'footer') limits.height = { min: 12, max: 30 };
  return limits;
}
function mergeOverlayLayoutItem(item, key, saved = {}) {
  const source = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  const limits = overlayLayoutLimits(key);
  const merged = { ...item, limits };
  for (const [field, range] of Object.entries(limits)) {
    const value = source[field];
    if (typeof value === 'number' && Number.isFinite(value)) merged[field] = Math.max(range.min, Math.min(range.max, value));
  }
  if (typeof source.tone === 'number' && Number.isFinite(source.tone)) merged.tone = Math.max(-180, Math.min(180, source.tone));
  for (const field of ['visible', 'active', 'animationEnabled']) if (typeof source[field] === 'boolean') merged[field] = source[field];
  if (typeof source.locked === 'boolean') merged.locked = source.locked;
  if (['left', 'center', 'right'].includes(source.textAlign)) merged.textAlign = source.textAlign;
  if (['top', 'center', 'bottom'].includes(source.verticalAlign)) merged.verticalAlign = source.verticalAlign;
  if (['transparent', 'panel', 'violet', 'cyan'].includes(source.background)) merged.background = source.background;
  merged.critical = item.critical === true;
  if (merged.critical) merged.locked = true;
  return merged;
}
function loadOverlayLayout() {
  try {
    const parsed = JSON.parse(fs.readFileSync(overlayLayoutFile(), 'utf8'));
    const saved = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    overlayLayout = Object.fromEntries(Object.entries(defaultOverlayLayout).map(([key, item]) => [key, mergeOverlayLayoutItem(item, key, saved[key])]));
  } catch {}
}
function saveOverlayLayout(next) {
  const source = next && typeof next === 'object' && !Array.isArray(next) ? next : {};
  const nextLayout = Object.fromEntries(Object.entries(defaultOverlayLayout).map(([key, item]) => [key, mergeOverlayLayoutItem(item, key, source[key])]));
  if (!persistOverlayLayout(overlayLayoutFile(), nextLayout)) return { ok: false, error: 'No se pudo guardar el layout en este dispositivo.' };
  overlayLayout = nextLayout;
  return { ok: true, layout: overlayLayout };
}

const liveState = {
  version: '1.0.4', connection: 'waiting', username: '@mragew.games', roomId: undefined,
  viewerCount: 0, followerCount: 0, queue: ['@carlosm', '@sofi.yang', '@luisortiz', '@mariana', '@diegom', '@valentina'],
  ticker: 'LIRIEN está lista para recibir el próximo evento del LIVE', fanTicker: 'FAN CLUB · Esperando nuevos miembros',
  activeEvent: 'idle', activeUser: '@usuario', activeGift: '', cards: 0, readingTitle: 'ESPERANDO LECTURA', activeSessionId: undefined, presentationSessionId: undefined, presentationActive: false,
  readingSequence: 0, cardIntervalMs: 1400, cardDurationMs: 12000,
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
    chat: { activeEvent: 'NUEVA CONSULTA', activeUser: user, ticker: `NUEVA CONSULTA · ${user} · mensaje recibido`, cards: 0, activeGift: '', readingTitle: 'CONSEJO BREVE', animation: 'scan' },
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
  if (['follow', 'gift', 'member'].includes(type) && user !== '@usuario') liveState.queue = [user, ...liveState.queue.filter((item) => item !== user)].slice(0, 6);
  liveState.activity = [{ type, user, gift: data.gift || '', action: type === 'gift' ? (giftConfig[String(data.giftId)] ? 'Regla configurada' : 'Evento recibido · sin regla') : type === 'follow' ? 'Seguidor · lectura independiente' : type === 'like' ? 'Taps · acumulando' : type === 'member' ? 'Fan Club · lectura independiente' : 'Evento recibido', cards: liveState.cards, state: type === 'gift' ? 'Procesando lectura' : 'Registrado', timestamp: Date.now() }, ...liveState.activity].slice(0, 12);
  liveState.timestamp = Date.now();
}
function isWindowAlive(target = win) {
  return Boolean(target && !target.isDestroyed() && target.webContents && !target.webContents.isDestroyed());
}
function routeNormalizedEvent(event) {
  if (event.type === 'error') {
    connectionErrors.unshift({ at: Date.now(), code: 'LIVE_CONNECTOR_ERROR' });
    if (connectionErrors.length > 30) connectionErrors.length = 30;
  }
  updateState(event.type, event);
  const rule = event.type === 'gift' && event.giftId != null ? resolveGiftRule(event.giftId, giftConfig, actionRules) : undefined;
  let experienceResult;
  try { experienceResult = experienceEngine?.handle(event, rule); }
  catch (error) {
    connectionErrors.unshift({ at: Date.now(), code: String(error?.code || 'EXPERIENCE_HANDLER_ERROR').replace(/[^A-Z0-9_-]/gi, '').slice(0, 48) || 'EXPERIENCE_HANDLER_ERROR' });
    if (connectionErrors.length > 30) connectionErrors.length = 30;
    emitUi('orchestrationError', { eventType: event.type, code: error?.code || 'EXPERIENCE_HANDLER_ERROR' });
  }
  if (experienceResult?.kind === 'gift' && experienceResult.configured === false) {
    liveState.ticker = `REGALO RECIBIDO · ${event.gift || 'Regalo TikTok'} · sin regla configurada`;
    liveState.activity = [{ type: event.type, user: event.user, gift: event.gift || '', action: 'Evento recibido · sin cartas', cards: 0, state: 'Registrado', timestamp: Date.now() }, ...liveState.activity].slice(0, 12);
  }
  const publicData = publicEventData({ ...event, ...(event.type === 'gift' ? { cards: Number(rule?.cards) || 0, configuredRule: Boolean(rule && rule.enabled !== false) } : {}) });
  const payload = safeRendererEventData({ type: event.type, data: publicData, username: liveUsername, timestamp: event.timestamp });
  for (const client of overlayClients) {
    try { client.write(`event: ${event.type}\ndata: ${JSON.stringify(payload)}\n\n`); } catch { overlayClients.delete(client); }
  }
  if (isWindowAlive()) win.webContents.send('mara:event', payload);
}
function emitNormalized(event) { return eventOrchestrator.dispatch(event, routeNormalizedEvent); }
function broadcastOverlayState(type, data = {}) {
  let publicData = {};
  if (type === 'reading') publicData = { reading: publicReadingPayload(data.reading || {}) };
  else if (type === 'socialResponse') publicData = { response: publicSocialResponsePayload(data.response || {}) };
  else if (type === 'readingEnd') publicData = { queueLength: Math.max(0, Math.min(10000, Math.floor(Number(data.queueLength) || 0))) };
  const payload = safeRendererEventData({ type, data: { ...publicData, state: publicOverlayState(liveState) }, username: liveUsername, timestamp: Date.now() });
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
  liveState.presentationActive = true;
  liveState.readingSequence = (Number(liveState.readingSequence) || 0) + 1;
  const timing = resolvePresentationTiming(runtimeSettings.responseDuration * 1000, runtimeSettings.cardIntervalMs, liveState.cardSegments.length);
  liveState.cardIntervalMs = timing.cardIntervalMs;
  liveState.cardDurationMs = timing.cardDurationMs;
  liveState.activeSessionId = reading.sessionId;
  liveState.presentationSessionId = reading.sessionId;
  liveState.readingQueue = Number(reading.queueLength || 0);
  liveState.activity = [{ type: reading.kind || 'reading', user: liveState.activeUser, gift: reading.gift || '', action: response.title || 'Lectura generada', cards: liveState.cards, state: 'Procesando lectura', timestamp: Date.now() }, ...liveState.activity].slice(0, 12);
  liveState.timestamp = Date.now();
  broadcastOverlayState('reading', { reading: publicReadingPayload(reading) });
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
  broadcastOverlayState('socialResponse', { response: publicSocialResponsePayload(response) });
}
function finishExperienceReading(state = {}) {
  if (!state.sessionId || liveState.activeSessionId === state.sessionId) liveState.activeSessionId = undefined;
  liveState.readingActive = false;
  liveState.readingQueue = Number(state.queueLength || 0);
  liveState.timestamp = Date.now();
  broadcastOverlayState('readingEnd', { queueLength: liveState.readingQueue });
}
function finishExperiencePresentation(state = {}) {
  if (liveState.presentationSessionId !== state.sessionId) return;
  liveState.presentationActive = false;
  liveState.timestamp = Date.now();
  broadcastOverlayState('readingPresentationEnd');
}
function emit(type, data = {}, options = {}) {
  try {
    emitNormalized(normalizeEvent(type, data, options));
  } catch (error) {
    emitUi('eventError', { type, message: error?.message || 'Evento no soportado' });
  }
}
function emitUi(type, data = {}) {
  const projectedData = type === 'tiktokAuth'
    ? publicTikTokAuthStatus(data)
    : data && typeof data === 'object' && data.auth
      ? { ...data, auth: publicTikTokAuthStatus(data.auth) }
      : data;
  if (isWindowAlive()) win.webContents.send('mara:event', safeRendererEventData({ type, data: projectedData, username: liveUsername, timestamp: Date.now() }));
}
giftEmitter = createGiftEmitter({
  normalize: (data, receivedAt) => normalizeEvent('gift', data, { source: 'tiktok', timestamp: receivedAt }),
  dispatch: (event, handler) => eventOrchestrator.dispatch(event, handler),
  route: routeNormalizedEvent,
});
function clearGiftAggregation() { giftEmitter?.clear(); }
function emitGift(data) { return giftEmitter(data); }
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
    response.writeHead(200, { 'Content-Type': mimeType(filePath), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); response.end(data);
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
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const requestUrl = new URL(request.url || '/', `http://127.0.0.1:${OVERLAY_PORT}`);
    const policy = overlayRequestPolicy(request, requestUrl.pathname, OVERLAY_PORT);
    if (!policy.allowed) { response.writeHead(policy.status, { ...(policy.allow ? { Allow: policy.allow } : {}), 'Cache-Control': 'no-store' }); response.end(policy.status === 403 ? 'Forbidden origin' : policy.status === 415 ? 'JSON required' : 'Method not allowed'); return; }
    if (requestUrl.pathname === '/api/mara/state' || requestUrl.pathname === '/api/lirien/state') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(publicOverlayState(liveState))); return; }
    if (requestUrl.pathname === '/api/mara/layout' || requestUrl.pathname === '/api/lirien/layout') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(publicOverlayLayout(overlayLayout))); return; }
    if (requestUrl.pathname === '/api/mara/activity' || requestUrl.pathname === '/api/lirien/activity') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(publicActivityPayload(liveState.activity))); return; }
    if (requestUrl.pathname === '/api/mara/profile' || requestUrl.pathname === '/api/lirien/profile') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(JSON.stringify({ name: 'LIRIEN Principal', version: APP_VERSION, overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, mobileUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/mobile.html` })); return; }
    if (requestUrl.pathname === '/api/mara/health' || requestUrl.pathname === '/api/lirien/health') { const assets = assetStatus(); response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); response.end(JSON.stringify({ ok: serverState === 'ready' && !overlayError && assets.index && assets.hologram && assets.cardsReady, preset: SESSION_PRESET, presetState, serverState, serverPort: OVERLAY_PORT, overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, overlayRunning: overlayListening, overlayError: publicOverlayError(overlayError), liveConnectionState, eventStreamReady, assets })); return; }
    if (requestUrl.pathname === '/api/mara/events' || requestUrl.pathname === '/api/lirien/events') { response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-store', Connection: 'keep-alive' }); response.write(`event: ready\ndata: ${JSON.stringify(safeRendererEventData({ type: 'ready', data: { version: APP_VERSION, state: publicOverlayState(liveState) }, timestamp: Date.now() }))}\n\n`); overlayClients.add(response); request.on('close', () => overlayClients.delete(response)); return; }
    if (requestUrl.pathname === '/api/mara/test-event' || requestUrl.pathname === '/api/lirien/test-event') {
      let body = '';
      let bodyBytes = 0;
      let tooLarge = false;
      request.on('data', (chunk) => { if (tooLarge) return; bodyBytes += chunk.length; if (bodyBytes > 4096) { tooLarge = true; body = ''; } else body += chunk.toString('utf8'); });
      request.on('end', () => {
        if (tooLarge) { response.writeHead(413, { 'Cache-Control': 'no-store' }); response.end('Request body too large'); return; }
        let input;
        try { input = JSON.parse(body || '{}'); } catch { response.writeHead(400, { 'Cache-Control': 'no-store' }); response.end('Invalid JSON'); return; }
        const kind = typeof input?.kind === 'string' ? input.kind.trim().slice(0, 40) : '';
        if (!kind) { response.writeHead(400, { 'Cache-Control': 'no-store' }); response.end('A non-empty kind is required'); return; }
        const result = simulateEvent(kind);
        response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        response.end(JSON.stringify(result));
      });
      return;
    }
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
  experienceEngine?.cancelAll('LIVE_DISCONNECTED');
  clearGiftAggregation();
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
  liveConnection.on('reconnect', (data) => { liveConnectionState = 'searching'; liveState.connection = 'searching'; emit('reconnect', data, { source: 'system' }); emitUi('reconnect', data); });
  liveConnection.on('connected', (data) => { if (!data?.reconnect) return; clearGiftAggregation(); tiktokConnected = true; liveConnectionState = 'connected'; liveState.connection = 'connected'; liveState.roomId = data.roomId || liveState.roomId; liveState.timestamp = Date.now(); emit('reconnect', { ...data, connected: true }, { source: 'system' }); emitUi('connection', { connected: true, roomId: data.roomId, username: normalized, reconnect: true }); emitUi('sessionState', { state: 'live', preset: SESSION_PRESET, overlayRunning: overlayListening, roomId: data.roomId }); });
  liveConnection.on('reconnectAttempt', (data) => emitUi('reconnectAttempt', data));
  liveConnection.on('chat', (data) => emit('chat', data, { source: 'tiktok' }));
  liveConnection.on('gift', emitGift);
  liveConnection.on('follow', (data) => emit('follow', data, { source: 'tiktok' }));
  liveConnection.on('like', (data) => emit('like', data, { source: 'tiktok' }));
  liveConnection.on('share', (data) => emit('share', data, { source: 'tiktok' }));
  liveConnection.on('member', (data) => emit('member', data, { source: 'tiktok' }));
  liveConnection.on('viewers', (data) => emit('viewers', data, { source: 'tiktok' }));
  liveConnection.on('streamEnd', () => { tiktokConnected = false; liveConnectionState = 'ended'; sessionState = 'stopped'; clearGiftAggregation(); emit('streamEnd', {}); emitUi('sessionState', { state: sessionState, preset: SESSION_PRESET, overlayRunning: overlayListening }); });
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
function isLocalOverlayUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname) && Number(url.port) === OVERLAY_PORT && url.pathname.startsWith('/lirien-overlay/');
  } catch { return false; }
}
function isMainRendererUrl(value) {
  try {
    const url = new URL(value);
    url.hash = '';
    url.search = '';
    return url.href === pathToFileURL(path.join(rendererRoot(), 'index.html')).href;
  } catch { return false; }
}
function registerMainIpcHandler(channel, handler) {
  return ipcMain.handle(channel, (event, ...args) => {
    const expectedUrl = pathToFileURL(path.join(rendererRoot(), 'index.html')).href;
    if (!isTrustedMainRendererEvent(event, expectedUrl)) throw new Error('IPC_UNTRUSTED_SENDER');
    return handler(event, ...args);
  });
}
function createWindow() {
  win = new BrowserWindow({ width: 1500, height: 960, minWidth: 1180, minHeight: 760, backgroundColor: '#080611', title: 'LIRIEN - El Oráculo Digital de AGEW MARK', icon: path.join(app.getAppPath(), 'build', 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (isLocalOverlayUrl(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (event, url) => { if (!isMainRendererUrl(url)) event.preventDefault(); });
  win.webContents.on('will-redirect', (event, url) => { if (!isMainRendererUrl(url)) event.preventDefault(); });
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(rendererRoot(), 'index.html'));
}
function openVerticalWindow() {
  if (verticalWindow && !verticalWindow.isDestroyed()) { verticalWindow.show(); verticalWindow.focus(); return true; }
  verticalWindow = new BrowserWindow({ width: 360, height: 640, minWidth: 270, minHeight: 480, show: false, backgroundColor: '#080611', title: 'LIRIEN · Ventana vertical 9:16', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  verticalWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  verticalWindow.webContents.on('will-navigate', (event, url) => { if (!isLocalOverlayUrl(url)) event.preventDefault(); });
  verticalWindow.webContents.on('will-redirect', (event, url) => { if (!isLocalOverlayUrl(url)) event.preventDefault(); });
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
  app.whenReady().then(async () => {
    loadRuntimeSettings(); loadGeminiModel(); loadGiftConfig(); loadActionRules(); loadOverlayLayout();
    const environmentGeminiKey = String(process.env.LIRIEN_GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
    const clearGeminiKey = process.env.LIRIEN_GEMINI_CLEAR_API_KEY === '1';
    const legacyGenericSettings = {
      endpoint: String(process.env.LIRIEN_AI_ENDPOINT || '').trim(),
      apiKey: String(process.env.LIRIEN_AI_API_KEY || '').trim(),
      model: String(process.env.LIRIEN_AI_MODEL || '').trim(),
    };
    geminiCredentialStore = createGeminiCredentialStore({ app, safeStorage });
    const geminiConfigured = geminiCredentialStore.initialize({ apiKey: environmentGeminiKey, clear: clearGeminiKey });
    delete process.env.LIRIEN_GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.LIRIEN_GEMINI_CLEAR_API_KEY;
    const providerMode = ['auto', 'gemini', 'generic'].includes(String(process.env.LIRIEN_AI_PROVIDER || '').toLowerCase()) ? String(process.env.LIRIEN_AI_PROVIDER || 'auto').toLowerCase() : 'auto';
    const legacyGenericConfigured = Boolean(legacyGenericSettings.endpoint || legacyGenericSettings.apiKey);
    delete process.env.LIRIEN_AI_API_KEY;
    const useLegacyGeneric = providerMode === 'generic' || (providerMode === 'auto' && !geminiConfigured && !environmentGeminiKey && legacyGenericConfigured);
    const getAiTimeoutMs = () => Math.max(25, runtimeSettings.aiTimeoutMs - 250);
    geminiProvider = createGeminiProvider({ getApiKey: () => geminiCredentialStore?.getApiKey(), getModel: () => geminiModel });
    geminiAiInterpreter = createAiInterpreter({ provider: geminiProvider, getTimeoutMs: getAiTimeoutMs });
    if (useLegacyGeneric) {
      defaultAiInterpreter = createAiInterpreter({ ...legacyGenericSettings, getTimeoutMs: getAiTimeoutMs });
      defaultAiProvider = 'generic';
    } else {
      defaultAiInterpreter = geminiAiInterpreter;
      defaultAiProvider = 'gemini';
    }
    activeAiInterpreter = defaultAiInterpreter;
    aiProvider = defaultAiProvider;
    aiConnectionState = geminiConfigured ? 'configured' : 'unconfigured';
    aiError = undefined;
    music = createMusicController(runtimeSettings, (state) => {
      runtimeSettings = normalizeRuntimeSettings({ ...runtimeSettings, ...state, musicPlaying: state.musicPlaying });
      emitUi('musicState', state);
    });
    ttsPlayback = createTtsPlaybackCoordinator({
      tts,
      getSettings: () => runtimeSettings,
      getExperienceState: () => {
        const state = experienceEngine?.getState?.() || {};
        return { active: state.active, activeSession: state.activeSession, queue: state.queue, queueLength: state.queueLength };
      },
      music,
      emit: emitUi,
    });
    experienceEngine = createExperienceEngine({
      cards: oracleCards,
      actions: actionRules,
      createAdvancedReading: createMaraOracleRuntime(oracleCards),
      interpretReading: aiInterpreter,
      getSettings: () => ({ durationMs: runtimeSettings.responseDuration * 1000, socialCooldownSec: runtimeSettings.eventCooldown, socialInviteRate: runtimeSettings.socialInviteRate, autoResponse: runtimeSettings.autoResponse, fanClubEnabled: runtimeSettings.fanClubEnabled, animationIntensity: runtimeSettings.animationIntensity, cardIntervalMs: runtimeSettings.cardIntervalMs, readingRecoveryMs: runtimeSettings.readingRecoveryMs, queueWaitTimeoutMs: runtimeSettings.queueWaitTimeoutMs, aiTimeoutMs: runtimeSettings.aiTimeoutMs, ttsTimeoutMs: runtimeSettings.ttsTimeoutMs, maxSessionMs: runtimeSettings.maxSessionMs }),
      onReading: applyExperienceReading,
      onReadingEnd: finishExperienceReading,
      onPresentationEnd: finishExperiencePresentation,
      onSessionChange: (session, previousState) => emitUi('sessionTransition', { sessionId: session.sessionId, from: previousState, to: session.state, at: session.updatedAt }),
      onSocialResponse: applySocialResponse,
      stopSpeaking: () => ttsPlayback?.stop(),
      speak: (text, speechOptions = {}) => {
        if (speechOptions.enabled === false || runtimeSettings.voice === 'silent') return undefined;
        return ttsPlayback.speakReading(text, { sessionId: speechOptions.sessionId, signal: speechOptions.signal });
      },
    });
    tiktokAuth = createTikTokAuth({ app, shell, safeStorage, emit: emitUi });
    const auth = tiktokAuth.load();
    sessionState = auth.connected ? 'authorized' : 'idle';
    eventStreamReady = true;
    createWindow();
    await startOverlayServer();
    setInterval(() => { tiktokAuth?.refreshIfNeeded?.().catch((error) => emitUi('tiktokAuthError', { message: error?.message || 'No se pudo renovar la autorización de TikTok.' })); }, 60 * 1000);
  });
  registerMainIpcHandler('mara:status', () => ({ version: APP_VERSION, platform: process.platform, voice: tts.status().available, tts: tts.status(), overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, mobileOverlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/mobile.html`, overlayRunning: overlayListening, overlayError, overlayPort: OVERLAY_PORT, serverState, presetState, verticalWindowOpen: Boolean(verticalWindow && !verticalWindow.isDestroyed()), verticalWindowSize: { width: 360, height: 640 }, outputResolution: '1080x1920', outputAspectRatio: '9:16', tiktokConnected, liveConnectionState, eventStreamReady, connection: liveConnectionState, connectionMode, liveUsername: `@${liveUsername}`, followerCount: liveState.followerCount || 0, sessionState, preset: SESSION_PRESET, tiktokAuth: publicTikTokAuthStatus(tiktokAuth?.status?.() || {}) }));
  registerMainIpcHandler('mara:get-settings', () => runtimeSettings);
  registerMainIpcHandler('mara:ai-status', () => getAiStatus());
  registerMainIpcHandler('mara:ai-configure', (_event, input) => configureAi(input || {}));
  registerMainIpcHandler('mara:ai-reset', () => resetAi());
  registerMainIpcHandler('mara:ai-connection-test', () => testAiConnection());
  registerMainIpcHandler('mara:ai-models', () => listAiModels());
  registerMainIpcHandler('mara:ai-test', () => testAiResponse());
  registerMainIpcHandler('mara:get-diagnostics', () => {
    const engineState = experienceEngine?.getState?.() || {};
    const manager = engineState.sessions || { counts: {}, sessions: [], transitions: [] };
    const sessionRows = manager.sessions || [];
    const lastPresented = engineState.lastPresentedReading;
    return publicDiagnostics({
      generatedAt: Date.now(), eventStats: eventOrchestrator.snapshot(), sessionCounts: manager.counts || {},
      activeSession: sessionRows.find((session) => ['ACTIVE', 'PROCESSING', 'SPEAKING'].includes(session.state)),
      waiting: sessionRows.filter((session) => session.state === 'WAITING').sort((a, b) => (a.queuePosition || 0) - (b.queuePosition || 0)),
      sessionsRecent: sessionRows.slice(0, 30), transitions: manager.transitions || [],
      connectionErrors: connectionErrors.slice(0, 20), ttsActive: ttsPlayback?.status?.().active || false,
      lastPresented: lastPresented ? { sessionId: lastPresented.sessionId, userId: lastPresented.userId || lastPresented.userKey, displayedAt: lastPresented.presentedAt, cardCount: lastPresented.cards?.length || 0 } : undefined,
    });
  });
  registerMainIpcHandler('mara:set-settings', (_event, settings) => { const next = saveRuntimeSettings(settings || {}); music?.setSettings(next); return { ok: true, settings: runtimeSettings }; });
  registerMainIpcHandler('mara:music-state', () => music?.getState() || normalizeMusicSettings(runtimeSettings));
  registerMainIpcHandler('mara:music-play', () => music?.play() || normalizeMusicSettings(runtimeSettings));
  registerMainIpcHandler('mara:music-pause', () => music?.pause() || normalizeMusicSettings(runtimeSettings));
  registerMainIpcHandler('mara:music-resume', () => music?.resume() || normalizeMusicSettings(runtimeSettings));
  registerMainIpcHandler('mara:music-stop', () => music?.stop() || normalizeMusicSettings(runtimeSettings));
  registerMainIpcHandler('mara:music-settings', (_event, settings) => { const next = music?.setSettings(settings || {}) || normalizeMusicSettings({ ...runtimeSettings, ...(settings || {}) }); saveRuntimeSettings({ ...runtimeSettings, ...next }); return next; });
  registerMainIpcHandler('mara:test-tts', async () => ttsPlayback?.test?.() || { ok: false, error: 'El servicio TTS no está inicializado.' });
  registerMainIpcHandler('mara:cancel-test-tts', () => ttsPlayback?.cancelTest?.() || { ok: false, error: 'El servicio TTS no está inicializado.' });
  registerMainIpcHandler('mara:start-overlay', async () => { const ok = await startOverlayServer(); return { overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, overlayRunning: ok && overlayListening, overlayError, overlayPort: OVERLAY_PORT, serverState, presetState, preset: SESSION_PRESET }; });
  registerMainIpcHandler('mara:restart-overlay', async () => { stopOverlayServer(); const ok = await startOverlayServer(); return { overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/lirien-overlay/index.html`, overlayRunning: ok && overlayListening, overlayError, overlayPort: OVERLAY_PORT, serverState, presetState, preset: SESSION_PRESET }; });
  registerMainIpcHandler('mara:open-vertical-window', async () => { const ok = await startOverlayServer(); return { ok: ok && openVerticalWindow(), verticalWindowOpen: Boolean(verticalWindow && !verticalWindow.isDestroyed()), outputResolution: '1080x1920', outputAspectRatio: '9:16' }; });
  registerMainIpcHandler('mara:close-vertical-window', () => ({ ok: closeVerticalWindow(), verticalWindowOpen: false }));
  registerMainIpcHandler('mara:connect-live', async (_event, username) => { try { return await connectLive(username); } catch (error) { const message = error?.message || 'No se pudo conectar al LIVE.'; emitUi('connectionError', { message, reason: isOfflineError(error) ? 'offline' : 'error' }); return { connected: false, error: message }; } });
  registerMainIpcHandler('mara:disconnect-live', () => { disconnectLive(); return { connected: false, sessionState }; });
  registerMainIpcHandler('mara:set-connection-mode', (_event, mode) => { connectionMode = connectionModes.has(String(mode)) ? String(mode) : 'fallback'; return { ok: true, connectionMode }; });
  registerMainIpcHandler('mara:tiktok-auth-status', () => publicTikTokAuthStatus(tiktokAuth?.status?.() || {}));
  registerMainIpcHandler('mara:configure-tiktok-auth', (_event, credentials) => { try { return { ok: true, auth: publicTikTokAuthStatus(tiktokAuth.saveConfig(credentials)) }; } catch (error) { return { ok: false, error: error?.message || 'No se pudieron guardar las credenciales de TikTok.', auth: publicTikTokAuthStatus(tiktokAuth.status()) }; } });
  registerMainIpcHandler('mara:reset-tiktok-auth-config', () => { try { return { ok: true, auth: publicTikTokAuthStatus(tiktokAuth.clearConfig()) }; } catch (error) { return { ok: false, error: error?.message || 'No se pudieron restablecer las credenciales de TikTok.', auth: publicTikTokAuthStatus(tiktokAuth.status()) }; } });
  registerMainIpcHandler('mara:start-tiktok-auth', async () => { try { const result = await tiktokAuth.start(); return { ok: result.ok === true, pending: result.pending === true, error: result.error, auth: publicTikTokAuthStatus(result.auth || tiktokAuth.status()) }; } catch (error) { const message = error?.message || 'No se pudo iniciar la autorización de TikTok.'; emitUi('tiktokAuthError', { message }); return { ok: false, error: message, auth: publicTikTokAuthStatus(tiktokAuth.status()) }; } });
  registerMainIpcHandler('mara:cancel-tiktok-auth', () => publicTikTokAuthStatus(tiktokAuth?.cancel?.() || {}));
  registerMainIpcHandler('mara:logout-tiktok', async () => { if (tiktokConnected) disconnectLive(); sessionState = 'idle'; return publicTikTokAuthStatus(await tiktokAuth.logout()); });
  registerMainIpcHandler('mara:get-gift-config', () => giftConfig);
  registerMainIpcHandler('mara:set-gift-config', (_event, config) => { giftConfig = reconcileGiftConfig(normalizeGiftConfig({ ...defaultGiftConfig, ...(config || {}) }), actionRules, actionRules); saveGiftConfig(); return { ok: true, config: giftConfig }; });
  registerMainIpcHandler('mara:get-action-rules', () => actionRules);
  registerMainIpcHandler('mara:set-action-rules', (_event, rules) => { const previous = actionRules; const next = normalizeActionRules(rules || {}); giftConfig = reconcileGiftConfig(giftConfig, next, previous); for (const key of Object.keys(actionRules)) delete actionRules[key]; Object.assign(actionRules, next); saveActionRules(); saveGiftConfig(); return { ok: true, rules: actionRules }; });
  registerMainIpcHandler('mara:get-overlay-layout', () => overlayLayout);
  registerMainIpcHandler('mara:set-overlay-layout', (_event, layout) => saveOverlayLayout(layout));
  registerMainIpcHandler('mara:get-gifts', async (_event, username) => {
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
  registerMainIpcHandler('mara:test-event', (_event, kind) => simulateEvent(kind));
  app.on('window-all-closed', () => { disconnectLive(); ttsPlayback?.stop?.(); stopOverlayServer(); if (process.platform !== 'darwin') app.quit(); });
}

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');

let win;
let overlayServer;
let overlayListening = false;
let liveConnection;
let liveUsername = 'mragew.games';
let tiktokConnected = false;
const OVERLAY_PORT = 8790;
const defaultGiftConfig = {
  follow: { action: 'preguntas simples ilimitadas', cards: 0, queueMove: 0, animation: 'violet', response: true },
  taps1000: { action: 'persona activa aleatoria', cards: 1, queueMove: 0, animation: 'scan', response: false },
  rosita: { action: 'lectura', cards: 1, queueMove: 0, animation: 'rose', response: false },
  quiereMe: { action: 'lectura + Fan Club', cards: 2, queueMove: 0, animation: 'heart', response: false },
  corazonCoreano: { action: 'lectura', cards: 1, queueMove: 1, animation: 'rise', response: false },
  rosquilla: { action: 'lectura', cards: 2, queueMove: 3, animation: 'gold', response: false },
  corazonManos: { action: 'lectura completa', cards: 3, queueMove: 0, animation: 'burst', response: true },
};
let giftConfig = { ...defaultGiftConfig };
function giftConfigFile() { return path.join(app.getPath('userData'), 'mara-gift-config.json'); }
function loadGiftConfig() { try { giftConfig = { ...defaultGiftConfig, ...JSON.parse(fs.readFileSync(giftConfigFile(), 'utf8')) }; } catch {} }
function saveGiftConfig() { try { fs.mkdirSync(path.dirname(giftConfigFile()), { recursive: true }); fs.writeFileSync(giftConfigFile(), JSON.stringify(giftConfig, null, 2)); } catch {} }

const liveState = {
  version: '1.0.4', connection: 'waiting', username: '@mragew.games', roomId: undefined,
  viewerCount: 0, chat: [], queue: ['@carlosm', '@sofi.yang', '@luisortiz', '@mariana', '@diegom', '@valentina'],
  ticker: 'MARA está lista para recibir el próximo evento del LIVE', fanTicker: 'FAN CLUB · Esperando nuevos miembros',
  activeEvent: 'idle', activeUser: '@usuario', activeGift: '', cards: 0, readingTitle: 'ESPERANDO LECTURA',
  readingText: 'Las preguntas generales pueden participar gratuitamente. Las cartas se activan mediante las dinámicas del LIVE, los taps o los regalos disponibles.',
  animation: 'ambient', timestamp: Date.now(),
};

function rendererRoot() { return path.join(app.getAppPath(), 'dist', 'public'); }
function mimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2' })[ext] || 'application/octet-stream';
}
function updateState(type, data = {}) {
  const user = data.user || data.username || liveState.activeUser || '@usuario';
  const eventMap = {
    chat: { activeEvent: 'NUEVA CONSULTA', activeUser: user, ticker: `NUEVA CONSULTA · ${user} · ${data.comment || 'mensaje recibido'}`, cards: 0, readingTitle: 'CONSEJO BREVE', animation: 'scan' },
    follow: { activeEvent: 'NUEVO SEGUIDOR', activeUser: user, ticker: `NUEVO SEGUIDOR · ${user}`, cards: 0, readingTitle: 'CONSEJO BREVE', animation: 'violet' },
    like: { activeEvent: 'TAPS DEL LIVE', activeUser: user, ticker: `TAPS · ${user} · ${data.count || 1}`, cards: 0, animation: 'scan' },
    gift: { activeEvent: String(data.gift || 'REGALO').toUpperCase(), activeUser: user, activeGift: data.gift || 'regalo', ticker: `${String(data.gift || 'REGALO').toUpperCase()} · ${user}`, cards: data.cards ?? 1, readingTitle: data.cards > 2 ? 'LECTURA COMPLETA' : data.cards > 1 ? 'DOS CARTAS' : 'UNA CARTA', animation: data.animation || 'rose' },
    member: { activeEvent: 'NUEVO MIEMBRO FAN CLUB', activeUser: user, fanTicker: `NUEVO MIEMBRO FAN CLUB · ${user}`, ticker: `QUIÉREME · ${user} · Fan Club`, cards: 2, readingTitle: 'DOS CARTAS', animation: 'heart' },
    share: { activeEvent: 'NUEVO SHARE', activeUser: user, ticker: `NUEVO SHARE · ${user}`, animation: 'violet' },
  };
  if (eventMap[type]) Object.assign(liveState, eventMap[type]);
  if (type === 'gift') {
    const key = String(data.giftId || data.gift || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    const match = Object.entries(giftConfig).find(([name]) => key.includes(name.toLowerCase().replace(/[^a-z0-9]+/g, '')))?.[1];
    if (match) Object.assign(liveState, { cards: match.cards, animation: match.animation, readingTitle: match.cards > 2 ? 'LECTURA COMPLETA' : match.cards > 1 ? 'DOS CARTAS' : match.cards ? 'UNA CARTA' : 'CONSEJO BREVE' });
  }
  if (type === 'viewers') liveState.viewerCount = Number(data.count || 0);
  if (type === 'chat' && data.comment) liveState.chat = [{ user, comment: data.comment }, ...liveState.chat].slice(0, 6);
  if (['follow', 'gift', 'member'].includes(type) && user !== '@usuario') liveState.queue = [user, ...liveState.queue.filter((item) => item !== user)].slice(0, 6);
  if (type === 'streamEnd') { liveState.connection = 'ended'; liveState.ticker = `LIVE FINALIZADO · ${liveUsername}`; liveState.animation = 'ambient'; }
  liveState.timestamp = Date.now();
}
function emit(type, data = {}) { updateState(type, data); win?.webContents.send('mara:event', { type, data, username: liveUsername, timestamp: Date.now() }); }

function serveFile(relativePath, response) {
  const root = path.resolve(rendererRoot());
  const filePath = path.resolve(root, `.${relativePath}`);
  if (!filePath.startsWith(root)) { response.writeHead(403); response.end('Forbidden'); return; }
  fs.readFile(filePath, (error, data) => {
    if (error) { response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('MARA overlay resource not found'); return; }
    response.writeHead(200, { 'Content-Type': mimeType(filePath), 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(data);
  });
}
function startOverlayServer() {
  if (overlayListening) return true;
  if (overlayServer) { try { overlayServer.close(); } catch {} overlayServer = undefined; }
  overlayServer = http.createServer((request, response) => {
    const requestUrl = new URL(request.url || '/', `http://127.0.0.1:${OVERLAY_PORT}`);
    if (requestUrl.pathname === '/api/mara/state') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); response.end(JSON.stringify({ ...liveState, version: app.getVersion(), username: `@${liveUsername}`, connection: tiktokConnected ? 'connected' : liveState.connection })); return; }
    if (requestUrl.pathname === '/api/mara/health') { response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' }); response.end(JSON.stringify({ ok: true, overlay: true, port: OVERLAY_PORT })); return; }
    let relativePath = decodeURIComponent(requestUrl.pathname);
    if (relativePath === '/' || relativePath === '/mara-overlay' || relativePath === '/mara-overlay/' || relativePath === '/mara-overlay/index.html') relativePath = '/index.html';
    serveFile(relativePath, response);
  });
  overlayServer.on('listening', () => { overlayListening = true; win?.webContents.send('mara:event', { type: 'overlayReady', data: { port: OVERLAY_PORT }, timestamp: Date.now() }); });
  overlayServer.on('error', (error) => { overlayListening = false; if (error.code === 'EADDRINUSE') emit('overlayError', { message: `El puerto ${OVERLAY_PORT} está ocupado. Cierra otra instancia de MARA o usa Reiniciar overlay.` }); else emit('overlayError', { message: error.message || 'No se pudo iniciar el servidor overlay.' }); });
  try { overlayServer.listen(OVERLAY_PORT, '127.0.0.1'); return true; } catch (error) { emit('overlayError', { message: error.message }); return false; }
}
function stopOverlayServer() { if (!overlayServer) return; try { overlayServer.close(); } catch {} overlayListening = false; overlayServer = undefined; }
function disconnectLive() {
  if (liveConnection) { try { liveConnection.disconnect(); } catch {} liveConnection.removeAllListeners(); liveConnection = undefined; }
  tiktokConnected = false; liveState.connection = 'disconnected'; liveState.timestamp = Date.now(); emit('connection', { connected: false, username: liveUsername });
}
function isOfflineError(error) { return /not online|offline|couldn't find|no live/i.test(String(error?.message || error || '')); }
async function connectLive(username) {
  const normalized = String(username || '').trim().replace(/^@/, '');
  if (!normalized) throw new Error('Escribe un usuario de TikTok LIVE.');
  disconnectLive(); liveUsername = normalized; liveState.username = `@${normalized}`; liveState.connection = 'searching'; emit('connectionSearching', { username: normalized });
  liveConnection = new TikTokLiveConnection(normalized, { enableExtendedGiftInfo: true });
  liveConnection.on(ControlEvent.ERROR, (error) => emit('error', { message: error?.message || 'Error del conector LIVE' }));
  liveConnection.on(WebcastEvent.CHAT, (data) => emit('chat', { user: data?.user?.uniqueId || data?.user?.nickname || '@usuario', comment: data?.comment || '' }));
  liveConnection.on(WebcastEvent.GIFT, (data) => emit('gift', { user: data?.user?.uniqueId || '@usuario', giftId: data?.giftId || data?.giftDetails?.giftId, gift: data?.giftDetails?.giftName || data?.giftName || 'regalo', giftDetails: data?.giftDetails, repeatEnd: data?.repeatEnd, repeatCount: data?.repeatCount || 1 }));
  liveConnection.on(WebcastEvent.FOLLOW, (data) => emit('follow', { user: data?.user?.uniqueId || '@usuario' }));
  liveConnection.on(WebcastEvent.LIKE, (data) => emit('like', { user: data?.user?.uniqueId || '@usuario', count: data?.likeCount || 1 }));
  liveConnection.on(WebcastEvent.SHARE, (data) => emit('share', { user: data?.user?.uniqueId || '@usuario' }));
  liveConnection.on(WebcastEvent.MEMBER, (data) => emit('member', { user: data?.user?.uniqueId || '@usuario' }));
  liveConnection.on(WebcastEvent.ROOM_USER, (data) => emit('viewers', { count: data?.viewerCount || 0 }));
  liveConnection.on(WebcastEvent.STREAM_END, () => { tiktokConnected = false; emit('streamEnd', {}); });
  try {
    const state = await liveConnection.connect();
    tiktokConnected = true; liveState.connection = 'connected'; liveState.roomId = state.roomId; emit('connection', { connected: true, roomId: state.roomId, username: normalized });
    return { connected: true, username: normalized, roomId: state.roomId };
  } catch (error) {
    tiktokConnected = false; liveState.connection = isOfflineError(error) ? 'offline' : 'error'; liveState.timestamp = Date.now();
    const message = isOfflineError(error) ? `No se encontró un LIVE activo para @${normalized}. Verifica que la cuenta esté transmitiendo.` : (error?.message || 'No se pudo conectar al LIVE.');
    emit('connectionError', { message, reason: isOfflineError(error) ? 'offline' : 'error' });
    if (liveConnection) { try { liveConnection.removeAllListeners(); } catch {} liveConnection = undefined; }
    return { connected: false, error: message };
  }
}
function createWindow() {
  win = new BrowserWindow({ width: 1500, height: 960, minWidth: 1180, minHeight: 760, backgroundColor: '#080611', title: 'MARA-ADMIN : El Oráculo Digital de AGEW MARK', icon: path.join(app.getAppPath(), 'build', 'icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.loadFile(path.join(app.getAppPath(), 'dist', 'public', 'index.html'));
}
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { loadGiftConfig(); startOverlayServer(); createWindow(); });
  ipcMain.handle('mara:status', () => ({ version: app.getVersion(), platform: process.platform, voice: 'Motor local preparado', overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/mara-overlay/index.html`, overlayRunning: overlayListening, overlayPort: OVERLAY_PORT, tiktokConnected, connection: tiktokConnected ? 'connected' : liveState.connection, liveUsername: `@${liveUsername}` }));
  ipcMain.handle('mara:start-overlay', () => { startOverlayServer(); return { overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/mara-overlay/index.html`, overlayRunning: overlayListening, overlayPort: OVERLAY_PORT }; });
  ipcMain.handle('mara:restart-overlay', () => { stopOverlayServer(); startOverlayServer(); return { overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/mara-overlay/index.html`, overlayRunning: overlayListening, overlayPort: OVERLAY_PORT }; });
  ipcMain.handle('mara:connect-live', async (_event, username) => { try { return await connectLive(username); } catch (error) { const message = error?.message || 'No se pudo conectar al LIVE.'; emit('connectionError', { message, reason: isOfflineError(error) ? 'offline' : 'error' }); return { connected: false, error: message }; } });
  ipcMain.handle('mara:disconnect-live', () => { disconnectLive(); return { connected: false }; });
  ipcMain.handle('mara:get-gift-config', () => giftConfig);
  ipcMain.handle('mara:set-gift-config', (_event, config) => { giftConfig = { ...defaultGiftConfig, ...(config || {}) }; saveGiftConfig(); return { ok: true }; });
  ipcMain.handle('mara:get-gifts', async (_event, username) => {
    const normalized = String(username || liveUsername || '').trim().replace(/^@/, '');
    if (!normalized) return { ok: false, error: 'Indica un usuario LIVE.' };
    try {
      const probe = new TikTokLiveConnection(normalized, { enableExtendedGiftInfo: true });
      const gifts = await probe.fetchAvailableGifts();
      try { probe.disconnect(); } catch {}
      return { ok: true, gifts: (gifts || []).map((gift) => ({ id: String(gift.id || gift.giftId || ''), name: gift.name || gift.giftName || 'Regalo TikTok', icon: gift.icon?.urlList?.[0] || gift.icon || '', diamondCount: Number(gift.diamondCount || gift.diamondCost || 0) })) };
    } catch (error) { return { ok: false, error: error?.message || 'TikTok no devolvió el catálogo de regalos.' }; }
  });
  ipcMain.handle('mara:test-event', (_event, kind) => { const testUsers = { chat: '@sofi.yang', follow: '@nuevo.seguidor', taps: '@usuario.activo', rosita: '@carlosm', quiereMe: '@sofi.yang', corazonCoreano: '@luisortiz', rosquilla: '@mariana', corazonManos: '@valentina' }; emit(kind === 'quiereMe' ? 'member' : kind === 'taps' ? 'like' : kind, { user: testUsers[kind] || '@prueba.mara', comment: '¿Cómo va mi empresa?', gift: kind === 'rosita' ? 'Rosita' : kind === 'quiereMe' ? 'Quiéreme' : kind === 'rosquilla' ? 'Rosquilla' : kind === 'corazonCoreano' ? 'Corazón coreano' : kind === 'corazonManos' ? 'Corazón con las manos' : undefined, count: 1000 }); return { ok: true, kind, timestamp: Date.now() }; });
  app.on('window-all-closed', () => { disconnectLive(); stopOverlayServer(); if (process.platform !== 'darwin') app.quit(); });
}

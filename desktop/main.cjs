const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');

let win;
let overlayServer;
let liveConnection;
let liveUsername = 'mragew.games';
let tiktokConnected = false;
const OVERLAY_PORT = 8790;

function rendererRoot() { return path.join(app.getAppPath(), 'dist', 'public'); }
function mimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ({ '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.ico':'image/x-icon', '.svg':'image/svg+xml', '.json':'application/json; charset=utf-8', '.woff2':'font/woff2' })[ext] || 'application/octet-stream';
}
function emit(type, data = {}) { win?.webContents.send('mara:event', { type, data, username: liveUsername, timestamp: Date.now() }); }
function startOverlayServer() {
  if (overlayServer) return;
  overlayServer = http.createServer((request, response) => {
    const requestUrl = new URL(request.url || '/', `http://127.0.0.1:${OVERLAY_PORT}`);
    let relativePath = decodeURIComponent(requestUrl.pathname);
    if (relativePath === '/' || relativePath === '/mara-overlay') relativePath = '/index.html';
    const root = rendererRoot(); const filePath = path.resolve(root, `.${relativePath}`);
    if (!filePath.startsWith(path.resolve(root))) { response.writeHead(403); response.end('Forbidden'); return; }
    fs.readFile(filePath, (error, data) => {
      if (error) { response.writeHead(404, {'Content-Type':'text/plain; charset=utf-8'}); response.end('MARA overlay resource not found'); return; }
      response.writeHead(200, {'Content-Type':mimeType(filePath), 'Cache-Control':'no-store', 'Access-Control-Allow-Origin':'*'}); response.end(data);
    });
  });
  overlayServer.listen(OVERLAY_PORT, '127.0.0.1');
}
function disconnectLive() {
  if (liveConnection) { try { liveConnection.disconnect(); } catch {} liveConnection.removeAllListeners(); liveConnection = undefined; }
  tiktokConnected = false; emit('connection', { connected:false, username:liveUsername });
}
async function connectLive(username) {
  const normalized = String(username || '').trim().replace(/^@/, '');
  if (!normalized) throw new Error('Escribe un usuario de TikTok LIVE.');
  disconnectLive(); liveUsername = normalized;
  liveConnection = new TikTokLiveConnection(normalized, { enableExtendedGiftInfo: true });
  liveConnection.on(ControlEvent.ERROR, (error) => emit('error', { message: error?.message || 'Error del conector LIVE' }));
  liveConnection.on(WebcastEvent.CHAT, (data) => emit('chat', { user: data?.user?.uniqueId || data?.user?.nickname || 'usuario', comment: data?.comment || '' }));
  liveConnection.on(WebcastEvent.GIFT, (data) => emit('gift', { user: data?.user?.uniqueId || 'usuario', gift: data?.giftDetails?.giftName || data?.giftName || 'regalo', repeatCount: data?.repeatCount || 1 }));
  liveConnection.on(WebcastEvent.FOLLOW, (data) => emit('follow', { user: data?.user?.uniqueId || 'usuario' }));
  liveConnection.on(WebcastEvent.LIKE, (data) => emit('like', { user: data?.user?.uniqueId || 'usuario', count: data?.likeCount || 1 }));
  liveConnection.on(WebcastEvent.SHARE, (data) => emit('share', { user: data?.user?.uniqueId || 'usuario' }));
  liveConnection.on(WebcastEvent.MEMBER, (data) => emit('member', { user: data?.user?.uniqueId || 'usuario' }));
  liveConnection.on(WebcastEvent.ROOM_USER, (data) => emit('viewers', { count: data?.viewerCount || 0 }));
  liveConnection.on(WebcastEvent.STREAM_END, () => { tiktokConnected = false; emit('streamEnd', {}); });
  const state = await liveConnection.connect();
  tiktokConnected = true; emit('connection', { connected:true, roomId:state.roomId, username:normalized });
  return { connected:true, username:normalized, roomId:state.roomId };
}
function createWindow() {
  win = new BrowserWindow({ width:1440, height:920, minWidth:1100, minHeight:700, backgroundColor:'#080611', title:'MARA : El Oráculo Digital de AGEW MARK', icon:path.join(app.getAppPath(),'build','icon.png'), webPreferences:{ preload:path.join(__dirname,'preload.cjs'), contextIsolation:true, nodeIntegration:false } });
  win.webContents.setWindowOpenHandler(({url}) => { shell.openExternal(url); return {action:'deny'}; });
  win.loadFile(path.join(app.getAppPath(),'dist','public','index.html'));
}
app.whenReady().then(() => { startOverlayServer(); createWindow(); });
ipcMain.handle('mara:status', () => ({ version:app.getVersion(), platform:process.platform, voice:'Motor local preparado', overlayUrl:`http://127.0.0.1:${OVERLAY_PORT}/mara-overlay`, overlayRunning:Boolean(overlayServer), tiktokConnected, liveUsername:`@${liveUsername}` }));
ipcMain.handle('mara:start-overlay', () => { startOverlayServer(); return { overlayUrl:`http://127.0.0.1:${OVERLAY_PORT}/mara-overlay`, overlayRunning:true }; });
ipcMain.handle('mara:connect-live', async (_event, username) => { try { return await connectLive(username); } catch (error) { tiktokConnected=false; emit('connectionError', { message:error?.message || 'No se pudo conectar al LIVE' }); return { connected:false, error:error?.message || 'No se pudo conectar al LIVE' }; } });
ipcMain.handle('mara:disconnect-live', () => { disconnectLive(); return { connected:false }; });
ipcMain.handle('mara:test-event', (_event, kind) => { emit(kind, { user:'@prueba.mara', comment:'Evento de prueba para MARA' }); return {ok:true, kind, timestamp:Date.now()}; });
app.on('window-all-closed', () => { disconnectLive(); if (overlayServer) overlayServer.close(); if (process.platform !== 'darwin') app.quit(); });

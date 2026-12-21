const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');

let win;
let overlayServer;
const OVERLAY_PORT = 8790;

function rendererRoot() {
  return path.join(app.getAppPath(), 'dist', 'public');
}

function mimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.svg': 'image/svg+xml',
    '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2',
  })[ext] || 'application/octet-stream';
}

function startOverlayServer() {
  if (overlayServer) return;
  overlayServer = http.createServer((request, response) => {
    const requestUrl = new URL(request.url || '/', `http://127.0.0.1:${OVERLAY_PORT}`);
    let relativePath = decodeURIComponent(requestUrl.pathname);
    if (relativePath === '/' || relativePath === '/mara-overlay') relativePath = '/index.html';
    const root = rendererRoot();
    const filePath = path.resolve(root, `.${relativePath}`);
    if (!filePath.startsWith(path.resolve(root))) {
      response.writeHead(403); response.end('Forbidden'); return;
    }
    fs.readFile(filePath, (error, data) => {
      if (error) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('MARA overlay resource not found'); return;
      }
      response.writeHead(200, {
        'Content-Type': mimeType(filePath),
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      response.end(data);
    });
  });
  overlayServer.listen(OVERLAY_PORT, '127.0.0.1');
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#080611',
    title: 'MARA : El Oráculo Digital de AGEW MARK',
    icon: path.join(app.getAppPath(), 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.loadFile(path.join(app.getAppPath(), 'dist', 'public', 'index.html'));
}

app.whenReady().then(() => {
  startOverlayServer();
  createWindow();
});

ipcMain.handle('mara:status', () => ({
  version: app.getVersion(),
  platform: process.platform,
  voice: 'Motor local preparado',
  overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/mara-overlay`,
  overlayRunning: Boolean(overlayServer),
  tiktokConnected: false,
}));

ipcMain.handle('mara:start-overlay', () => {
  startOverlayServer();
  return { overlayUrl: `http://127.0.0.1:${OVERLAY_PORT}/mara-overlay`, overlayRunning: true };
});

ipcMain.handle('mara:test-event', (_event, kind) => ({ ok: true, kind, timestamp: Date.now() }));

app.on('window-all-closed', () => {
  if (overlayServer) overlayServer.close();
  if (process.platform !== 'darwin') app.quit();
});

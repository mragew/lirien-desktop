const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');

const isDev = !app.isPackaged;
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#080611',
    title: 'MARA : El Oráculo Digital de AGEW MARK',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // electron-builder places the app files inside app.asar. The renderer build
  // is therefore resolved relative to this file in both dev and packaged mode.
  win.loadFile(path.join(__dirname, '..', 'dist', 'public', 'index.html'));
}

app.whenReady().then(async () => {
  createWindow();
});

ipcMain.handle('mara:status', () => ({
  version: app.getVersion(),
  platform: process.platform,
  voice: 'Kokoro + sherpa-onnx (preparado)',
  overlayUrl: 'MARA overlay local (servidor WebSocket se incorporará en la siguiente fase)',
}));

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

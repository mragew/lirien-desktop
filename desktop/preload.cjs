const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('maraDesktop', {
  getStatus: () => ipcRenderer.invoke('mara:status'),
  startOverlay: () => ipcRenderer.invoke('mara:start-overlay'),
  restartOverlay: () => ipcRenderer.invoke('mara:restart-overlay'),
  connectLive: (username) => ipcRenderer.invoke('mara:connect-live', username),
  disconnectLive: () => ipcRenderer.invoke('mara:disconnect-live'),
  testEvent: (kind) => ipcRenderer.invoke('mara:test-event', kind),
  onEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('mara:event', listener);
    return () => ipcRenderer.removeListener('mara:event', listener);
  },
});

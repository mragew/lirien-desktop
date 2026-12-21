const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('maraDesktop', {
  getStatus: () => ipcRenderer.invoke('mara:status'),
  startOverlay: () => ipcRenderer.invoke('mara:start-overlay'),
  testEvent: (kind) => ipcRenderer.invoke('mara:test-event', kind),
});

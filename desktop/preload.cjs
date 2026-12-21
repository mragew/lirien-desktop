const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('maraDesktop', {
  getStatus: () => ipcRenderer.invoke('mara:status'),
});

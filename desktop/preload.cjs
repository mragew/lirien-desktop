const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('maraDesktop', {
	getStatus: () => ipcRenderer.invoke('mara:status'),
	getAiStatus: () => ipcRenderer.invoke('mara:ai-status'),
	configureAi: (config) => ipcRenderer.invoke('mara:ai-configure', config),
	resetAi: () => ipcRenderer.invoke('mara:ai-reset'),
	testAi: () => ipcRenderer.invoke('mara:ai-test'),
	getSettings: () => ipcRenderer.invoke('mara:get-settings'),
  setSettings: (settings) => ipcRenderer.invoke('mara:set-settings', settings),
  getMusicState: () => ipcRenderer.invoke('mara:music-state'),
  playMusic: () => ipcRenderer.invoke('mara:music-play'),
  pauseMusic: () => ipcRenderer.invoke('mara:music-pause'),
  resumeMusic: () => ipcRenderer.invoke('mara:music-resume'),
  stopMusic: () => ipcRenderer.invoke('mara:music-stop'),
  setMusicSettings: (settings) => ipcRenderer.invoke('mara:music-settings', settings),
  testTts: () => ipcRenderer.invoke('mara:test-tts'),
  startOverlay: () => ipcRenderer.invoke('mara:start-overlay'),
  restartOverlay: () => ipcRenderer.invoke('mara:restart-overlay'),
  openVerticalWindow: () => ipcRenderer.invoke('mara:open-vertical-window'),
  closeVerticalWindow: () => ipcRenderer.invoke('mara:close-vertical-window'),
  connectLive: (username) => ipcRenderer.invoke('mara:connect-live', username),
  disconnectLive: () => ipcRenderer.invoke('mara:disconnect-live'),
  setConnectionMode: (mode) => ipcRenderer.invoke('mara:set-connection-mode', mode),
  getTikTokAuthStatus: () => ipcRenderer.invoke('mara:tiktok-auth-status'),
  configureTikTokAuth: (credentials) => ipcRenderer.invoke('mara:configure-tiktok-auth', credentials),
  resetTikTokAuthConfig: () => ipcRenderer.invoke('mara:reset-tiktok-auth-config'),
  startTikTokAuth: () => ipcRenderer.invoke('mara:start-tiktok-auth'),
  cancelTikTokAuth: () => ipcRenderer.invoke('mara:cancel-tiktok-auth'),
  logoutTikTok: () => ipcRenderer.invoke('mara:logout-tiktok'),
  getGifts: (username) => ipcRenderer.invoke('mara:get-gifts', username),
  getGiftConfig: () => ipcRenderer.invoke('mara:get-gift-config'),
  setGiftConfig: (config) => ipcRenderer.invoke('mara:set-gift-config', config),
  getActionRules: () => ipcRenderer.invoke('mara:get-action-rules'),
  setActionRules: (rules) => ipcRenderer.invoke('mara:set-action-rules', rules),
  getOverlayLayout: () => ipcRenderer.invoke('mara:get-overlay-layout'),
  setOverlayLayout: (layout) => ipcRenderer.invoke('mara:set-overlay-layout', layout),
  testEvent: (kind) => ipcRenderer.invoke('mara:test-event', kind),
  onEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('mara:event', listener);
    return () => ipcRenderer.removeListener('mara:event', listener);
  },
});

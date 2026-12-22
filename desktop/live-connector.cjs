'use strict';

const { EventEmitter } = require('node:events');
const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');

class LirienLiveConnector extends EventEmitter {
  constructor(options = {}) {
    super();
    this.options = options;
    this.connection = undefined;
    this.username = '';
    this.manualDisconnect = false;
    this.reconnectTimer = undefined;
    this.reconnectAttempt = 0;
    this.maxReconnectAttempts = Number(options.maxReconnectAttempts ?? 5);
    this.reconnectDelayMs = Number(options.reconnectDelayMs ?? 3000);
  }

  normalizeUsername(username) {
    return String(username || '').trim().replace(/^@+/, '');
  }

  bind(connection) {
    const forward = (type, data = {}) => this.emit(type, data);
    connection.on(WebcastEvent.CHAT, (data) => forward('chat', { ...data, comment: data?.comment || '' }));
    connection.on(WebcastEvent.GIFT, (data) => forward('gift', data));
    connection.on(WebcastEvent.FOLLOW, (data) => forward('follow', data));
    connection.on(WebcastEvent.LIKE, (data) => forward('like', data));
    connection.on(WebcastEvent.SHARE, (data) => forward('share', data));
    connection.on(WebcastEvent.MEMBER, (data) => forward('member', data));
    connection.on(WebcastEvent.ROOM_USER, (data) => forward('viewers', { count: data?.viewerCount || 0, followerCount: data?.followerCount }));
    connection.on(WebcastEvent.STREAM_END, () => forward('streamEnd', {}));
    connection.on(ControlEvent.ERROR, (error) => {
      forward('error', { message: error?.message || 'Error del conector TikTok LIVE', error });
      this.emit('transportError', error);
      this.scheduleReconnect();
    });
  }

  clearReconnectTimer() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
  }

  scheduleReconnect() {
    if (this.manualDisconnect || !this.username || this.reconnectTimer || this.reconnectAttempt >= this.maxReconnectAttempts) return;
    this.reconnectAttempt += 1;
    const delay = this.reconnectDelayMs * Math.min(this.reconnectAttempt, 5);
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = undefined;
      try {
        await this.connect(this.username, { reconnect: true });
      } catch {
        this.scheduleReconnect();
      }
    }, delay);
    this.emit('reconnect', { attempt: this.reconnectAttempt, delay, username: this.username });
  }

  async connect(username, options = {}) {
    const normalized = this.normalizeUsername(username || this.username);
    if (!normalized) throw new Error('Escribe un usuario de TikTok LIVE.');
    this.manualDisconnect = false;
    this.clearReconnectTimer();
    if (!options.reconnect) await this.disconnect({ silent: true });
    this.username = normalized;
    const connection = new TikTokLiveConnection(normalized, { enableExtendedGiftInfo: true });
    this.connection = connection;
    this.bind(connection);
    this.emit(options.reconnect ? 'reconnectAttempt' : 'connecting', { username: normalized, attempt: this.reconnectAttempt });
    try {
      const state = await connection.connect();
      this.reconnectAttempt = 0;
      this.emit('connected', { username: normalized, roomId: state.roomId, reconnect: Boolean(options.reconnect) });
      return state;
    } catch (error) {
      if (this.connection === connection) this.connection = undefined;
      try { connection.removeAllListeners(); } catch {}
      this.emit('disconnected', { username: normalized, reason: 'connect-error', error });
      this.scheduleReconnect();
      throw error;
    }
  }

  async fetchAvailableGifts(username = this.username) {
    const normalized = this.normalizeUsername(username);
    if (!normalized) throw new Error('Indica un usuario LIVE.');
    const probe = new TikTokLiveConnection(normalized, { enableExtendedGiftInfo: true });
    try {
      return await probe.fetchAvailableGifts();
    } finally {
      try { probe.disconnect(); } catch {}
    }
  }

  async disconnect(options = {}) {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    const current = this.connection;
    this.connection = undefined;
    if (current) {
      try { current.disconnect(); } catch {}
      try { current.removeAllListeners(); } catch {}
    }
    if (!options.silent) this.emit('disconnected', { username: this.username, reason: 'user' });
  }
}

module.exports = { LirienLiveConnector };

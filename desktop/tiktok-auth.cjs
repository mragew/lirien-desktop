'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/';
const USER_INFO_URL = 'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url';
const CALLBACK_PORT = 8791;

function base64Url(buffer) {
  return Buffer.from(buffer).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function createPkce() {
  const verifier = base64Url(crypto.randomBytes(48));
  // TikTok Desktop PKCE documentation specifies a hex-encoded SHA-256 challenge.
  const challenge = crypto.createHash('sha256').update(verifier).digest('hex');
  return { verifier, challenge };
}

function cleanUsername(value) {
  const text = String(value || '').trim().replace(/^@+/, '');
  return text ? `@${text}` : '';
}

function createTikTokAuth({ app, shell, safeStorage, emit }) {
  let callbackServer;
  let pendingTimer;
  let pending;
  let tokens;
  let storedConfig = {};

  const configFile = () => path.join(app.getPath('userData'), 'tiktok-config.bin');

  const config = () => ({
    clientKey: String(process.env.TIKTOK_CLIENT_KEY || storedConfig.clientKey || '').trim(),
    clientSecret: String(process.env.TIKTOK_CLIENT_SECRET || storedConfig.clientSecret || '').trim(),
    scope: String(process.env.TIKTOK_SCOPES || 'user.info.basic').trim(),
    redirectUri: String(process.env.TIKTOK_REDIRECT_URI || `http://127.0.0.1:${CALLBACK_PORT}/oauth/tiktok/callback`).trim(),
  });

  const tokenFile = () => path.join(app.getPath('userData'), 'tiktok-auth.bin');

  function loadConfig() {
    try {
      const raw = fs.readFileSync(configFile(), 'utf8');
      const encrypted = Buffer.from(raw, 'base64');
      const json = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(encrypted) : raw;
      storedConfig = JSON.parse(json);
    } catch {
      storedConfig = {};
    }
  }

  function saveConfig(next) {
    const clientKey = String(next?.clientKey || '').trim();
    const clientSecret = String(next?.clientSecret || '').trim();
    if (!clientKey || !clientSecret) throw new Error('Escribe el Client Key y el Client Secret de TikTok Developer.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows no tiene disponible el almacenamiento seguro de Electron.');
    const json = JSON.stringify({ clientKey, clientSecret });
    fs.mkdirSync(path.dirname(configFile()), { recursive: true });
    fs.writeFileSync(configFile(), safeStorage.encryptString(json).toString('base64'), { mode: 0o600 });
    storedConfig = { clientKey, clientSecret };
    return status();
  }

  function load() {
    loadConfig();
    try {
      const raw = fs.readFileSync(tokenFile(), 'utf8');
      const encrypted = Buffer.from(raw, 'base64');
      const json = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(encrypted) : raw;
      tokens = JSON.parse(json);
    } catch {
      tokens = undefined;
    }
    return status();
  }

  function save(next) {
    const json = JSON.stringify(next);
    fs.mkdirSync(path.dirname(tokenFile()), { recursive: true });
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows no tiene disponible el almacenamiento seguro de Electron.');
    fs.writeFileSync(tokenFile(), safeStorage.encryptString(json).toString('base64'), { mode: 0o600 });
    tokens = next;
  }

  function status() {
    const configured = Boolean(config().clientKey && config().clientSecret);
    return {
      configured,
      connected: Boolean(tokens?.accessToken),
      pending: Boolean(pending),
      state: pending ? 'awaitingAuthorization' : tokens?.accessToken ? 'authorized' : configured ? 'ready' : 'unconfigured',
      username: cleanUsername(tokens?.displayName),
      openId: tokens?.openId || '',
      scope: tokens?.scope || '',
      expiresAt: Number(tokens?.expiresAt || 0),
      refreshExpiresAt: Number(tokens?.refreshExpiresAt || 0),
      callbackUrl: config().redirectUri,
    };
  }

  function missingConfig() {
    const current = config();
    if (!current.clientKey || !current.clientSecret) return 'Configura TIKTOK_CLIENT_KEY y TIKTOK_CLIENT_SECRET para activar la autorización oficial.';
    if (!current.redirectUri.startsWith('http://127.0.0.1:') && !current.redirectUri.startsWith('http://localhost:')) return 'La redirección de escritorio debe usar http://127.0.0.1 o http://localhost con puerto.';
    return '';
  }

  async function exchange(body) {
    const response = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Cache-Control': 'no-cache' }, body: new URLSearchParams(body) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) throw new Error(payload.error_description || payload.error || `TikTok rechazó el intercambio (${response.status}).`);
    return payload;
  }

  async function fetchProfile(accessToken) {
    const response = await fetch(USER_INFO_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || (payload.error?.code && payload.error.code !== 'ok')) {
      const code = payload.error?.code ? ` [${payload.error.code}]` : '';
      const logId = payload.error?.log_id ? ` · log_id: ${payload.error.log_id}` : '';
      throw new Error(`${payload.error?.message || `TikTok no devolvió el perfil (${response.status}).`}${code}${logId}`);
    }
    return payload.data?.user || {};
  }

  async function persistTokenResponse(payload, previous = {}) {
    let profile = {};
    let profileWarning = '';
    try {
      profile = await fetchProfile(payload.access_token);
    } catch (error) {
      // Login Kit authorization and profile retrieval are independent capabilities.
      // Keep the valid OAuth session even when TikTok has not exposed profile data
      // in the current sandbox/review state.
      profileWarning = error?.message || 'El perfil de TikTok todavía no está disponible.';
    }
    const now = Date.now();
    save({
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token || previous.refreshToken,
      openId: payload.open_id || previous.openId || '',
      scope: payload.scope || previous.scope || '',
      displayName: profile.display_name || previous.displayName || '',
      avatarUrl: profile.avatar_url || previous.avatarUrl || '',
      expiresAt: now + Number(payload.expires_in || 7200) * 1000,
      refreshExpiresAt: now + Number(payload.refresh_expires_in || 15552000) * 1000,
    });
    const authStatus = { ...status(), profileAvailable: Boolean(profile.display_name || profile.avatar_url), profileWarning };
    emit?.('tiktokAuth', authStatus);
    if (profileWarning) emit?.('tiktokAuthProfileWarning', { message: profileWarning });
    return authStatus;
  }

  async function refresh() {
    if (!tokens?.refreshToken) return status();
    const current = config();
    const payload = await exchange({ client_key: current.clientKey, client_secret: current.clientSecret, grant_type: 'refresh_token', refresh_token: tokens.refreshToken });
    return persistTokenResponse(payload, tokens);
  }

  async function refreshIfNeeded() {
    if (!tokens?.accessToken) return status();
    if (tokens.expiresAt && tokens.expiresAt - Date.now() < 5 * 60 * 1000) return refresh();
    return status();
  }

  function closeCallbackServer() {
    if (!callbackServer) return;
    try { callbackServer.close(); } catch {}
    callbackServer = undefined;
  }

  function clearPending() {
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = undefined;
    pending = undefined;
    closeCallbackServer();
  }

  async function completeCallback(url) {
    const query = url.searchParams;
    if (!pending) throw new Error('No hay una autorización de TikTok pendiente.');
    if (query.get('state') !== pending.state) throw new Error('La autorización de TikTok no pasó la validación de seguridad.');
    if (query.get('error')) throw new Error(query.get('error_description') || query.get('error'));
    const code = query.get('code');
    if (!code) throw new Error('TikTok no devolvió un código de autorización.');
    const current = config();
    const payload = await exchange({ client_key: current.clientKey, client_secret: current.clientSecret, code, grant_type: 'authorization_code', redirect_uri: current.redirectUri, code_verifier: pending.verifier });
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = undefined;
    pending = undefined;
    closeCallbackServer();
    return persistTokenResponse(payload);
  }

  async function start() {
    const error = missingConfig();
    if (error) return { ok: false, error, auth: status() };
    closeCallbackServer();
    if (pendingTimer) clearTimeout(pendingTimer);
    const current = config();
    const pkce = createPkce();
    pending = { state: base64Url(crypto.randomBytes(32)), verifier: pkce.verifier };
    pendingTimer = setTimeout(() => {
      pendingTimer = undefined;
      pending = undefined;
      closeCallbackServer();
      emit?.('tiktokAuthError', { message: 'La autorización de TikTok expiró o no devolvió el callback. Verifica la redirect URI y vuelve a intentarlo.', auth: status() });
    }, 2 * 60 * 1000);
    callbackServer = http.createServer(async (request, response) => {
      const url = new URL(request.url || '/', current.redirectUri);
      if (url.pathname !== new URL(current.redirectUri).pathname) { response.writeHead(404); response.end('Not found'); return; }
      try {
        await completeCallback(url);
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<!doctype html><meta charset="utf-8"><title>LIRIEN</title><body style="font-family:system-ui;background:#100b1d;color:#f7efff;display:grid;place-items:center;height:100vh"><main><h1>Autorización completada</h1><p>Puedes volver a LIRIEN Desktop.</p></main></body>');
      } catch (callbackError) {
        clearPending();
        response.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(`<!doctype html><meta charset="utf-8"><title>LIRIEN</title><body style="font-family:system-ui;background:#100b1d;color:#f7efff;display:grid;place-items:center;height:100vh"><main><h1>No se completó la autorización</h1><p>${String(callbackError.message || callbackError).replace(/[<>&]/g, '')}</p></main></body>`);
        emit?.('tiktokAuthError', { message: callbackError.message || 'Autorización no completada.', auth: status() });
      }
    });
    await new Promise((resolve, reject) => { callbackServer.once('listening', resolve); callbackServer.once('error', reject); callbackServer.listen({ host: '127.0.0.1', port: CALLBACK_PORT, exclusive: true }); });
    const authorize = new URL(AUTHORIZE_URL);
    authorize.search = new URLSearchParams({ client_key: current.clientKey, scope: current.scope, response_type: 'code', redirect_uri: current.redirectUri, state: pending.state, code_challenge: pkce.challenge, code_challenge_method: 'S256' }).toString();
    try {
      await shell.openExternal(authorize.toString());
    } catch (error) {
      clearPending();
      throw new Error(error?.message || 'No se pudo abrir la ventana de autorización de TikTok.');
    }
    emit?.('tiktokAuthPending', { callbackUrl: current.redirectUri, auth: status() });
    return { ok: true, pending: true, auth: status(), authorizeUrl: authorize.toString() };
  }

  async function logout() {
    clearPending();
    try { fs.rmSync(tokenFile(), { force: true }); } catch {}
    tokens = undefined;
    emit?.('tiktokAuth', status());
    return status();
  }

  function cancel() {
    clearPending();
    emit?.('tiktokAuthError', { message: 'Autorización de TikTok cancelada. Puedes volver a intentarlo.', auth: status() });
    return status();
  }

  function clearConfig() {
    clearPending();
    try { fs.rmSync(configFile(), { force: true }); } catch {}
    storedConfig = {};
    emit?.('tiktokAuth', status());
    return status();
  }

  return { load, start, refreshIfNeeded, logout, cancel, status, saveConfig, clearConfig };
}

module.exports = { createTikTokAuth, CALLBACK_PORT };

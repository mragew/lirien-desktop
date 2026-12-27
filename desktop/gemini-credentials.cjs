'use strict';

const fs = require('node:fs');
const path = require('node:path');

function createGeminiCredentialStore({ app, safeStorage, fsImpl = fs, processId = process.pid } = {}) {
  if (!app || typeof app.getPath !== 'function') throw new TypeError('Se requiere app.getPath.');
  let cachedApiKey = '';

  function credentialPath() {
    return path.join(app.getPath('userData'), 'gemini-api-key.bin');
  }

  function encryptionAvailable() {
    try { return safeStorage?.isEncryptionAvailable?.() === true; } catch { return false; }
  }

  function load() {
    if (!encryptionAvailable()) {
      cachedApiKey = '';
      return false;
    }
    try {
      const decrypted = safeStorage.decryptString(fsImpl.readFileSync(credentialPath()));
      cachedApiKey = String(decrypted || '').trim();
      return Boolean(cachedApiKey);
    } catch {
      cachedApiKey = '';
      return false;
    }
  }

  function save(apiKey) {
    const secret = String(apiKey || '').trim();
    if (!secret || secret.length > 4096 || !encryptionAvailable()) {
      cachedApiKey = '';
      return false;
    }
    const destination = credentialPath();
    const temporary = `${destination}.${processId}.tmp`;
    try {
      fsImpl.mkdirSync(path.dirname(destination), { recursive: true });
      const encrypted = safeStorage.encryptString(secret);
      fsImpl.writeFileSync(temporary, encrypted, { mode: 0o600 });
      fsImpl.renameSync(temporary, destination);
      cachedApiKey = secret;
      return true;
    } catch {
      cachedApiKey = '';
      try { fsImpl.unlinkSync(temporary); } catch {}
      return false;
    }
  }

  function clear() {
    cachedApiKey = '';
    try { fsImpl.unlinkSync(credentialPath()); } catch (error) { if (error?.code !== 'ENOENT') return false; }
    return true;
  }

  function initialize({ apiKey, clear: clearRequested = false } = {}) {
    if (clearRequested) {
      clear();
      return false;
    }
    const secret = String(apiKey || '').trim();
    if (secret) return save(secret);
    return load();
  }

  function getApiKey() {
    if (cachedApiKey) return cachedApiKey;
    return load() ? cachedApiKey : undefined;
  }

  function isConfigured() {
    return Boolean(getApiKey());
  }

  return { initialize, save, getApiKey, isConfigured, encryptionAvailable, clear };
}

module.exports = { createGeminiCredentialStore };

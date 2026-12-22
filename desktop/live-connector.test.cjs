'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { LirienLiveConnector } = require('./live-connector.cjs');

test('el adaptador normaliza el usuario LIVE como StreamToEarn', () => {
  const connector = new LirienLiveConnector();
  assert.equal(connector.normalizeUsername('@@mragew.games'), 'mragew.games');
  assert.equal(connector.normalizeUsername(''), '');
});

test('la desconexión manual cancela reintentos y no lanza', async () => {
  const connector = new LirienLiveConnector({ maxReconnectAttempts: 2, reconnectDelayMs: 1 });
  connector.username = 'mragew.games';
  connector.reconnectTimer = setTimeout(() => {}, 1000);
  await connector.disconnect();
  assert.equal(connector.reconnectTimer, undefined);
  assert.equal(connector.manualDisconnect, true);
});

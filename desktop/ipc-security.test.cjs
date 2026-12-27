'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { isTrustedMainRendererEvent } = require('./ipc-security.cjs');

const trustedUrl = 'file:///opt/LIRIEN/dist/public/index.html';

test('IPC acepta solo la página principal confiable, ignorando fragmento/consulta', () => {
  assert.equal(isTrustedMainRendererEvent({ senderFrame: { url: `${trustedUrl}?route=home#panel`, parent: null } }, trustedUrl), true);
});

test('IPC rechaza frame ausente, subframe, URL externa y renderer distinto', () => {
  assert.equal(isTrustedMainRendererEvent({}, trustedUrl), false);
  assert.equal(isTrustedMainRendererEvent({ senderFrame: { url: trustedUrl, parent: {} } }, trustedUrl), false);
  assert.equal(isTrustedMainRendererEvent({ senderFrame: { url: 'https://evil.example/index.html', parent: null } }, trustedUrl), false);
  assert.equal(isTrustedMainRendererEvent({ senderFrame: { url: 'file:///tmp/injected.html', parent: null } }, trustedUrl), false);
});

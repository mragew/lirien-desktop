'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { isAllowedOverlayOrigin, overlayRequestPolicy } = require('./overlay-security.cjs');

const port = 8765;

test('solo reconoce los orígenes HTTP loopback en el puerto exacto del overlay', () => {
  assert.equal(isAllowedOverlayOrigin(`http://127.0.0.1:${port}`, port), true);
  assert.equal(isAllowedOverlayOrigin(`http://localhost:${port}`, port), true);
  for (const origin of [
    'https://127.0.0.1:8765', 'http://127.0.0.1:8766', 'http://evil.example:8765',
    'http://127.0.0.1.evil.example:8765', 'null', `http://user:pass@127.0.0.1:${port}`,
  ]) assert.equal(isAllowedOverlayOrigin(origin, port), false, origin);
});

test('la política HTTP permite GET/HEAD públicos y reserva POST al endpoint de prueba', () => {
  assert.deepEqual(overlayRequestPolicy({ method: 'GET', headers: {} }, '/api/lirien/state', port), { allowed: true });
  assert.deepEqual(overlayRequestPolicy({ method: 'HEAD', headers: {} }, '/api/lirien/state', port), { allowed: true });
  assert.deepEqual(overlayRequestPolicy({ method: 'POST', headers: {} }, '/api/lirien/state', port), { allowed: false, status: 405, allow: 'GET, HEAD' });
  assert.deepEqual(overlayRequestPolicy({ method: 'POST', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' } }, '/api/lirien/test-event', port), { allowed: true });
});

test('la simulación mutativa rechaza GET, CSRF, Origin ausente y JSON no declarado', () => {
  assert.deepEqual(overlayRequestPolicy({ method: 'GET', headers: { origin: `http://127.0.0.1:${port}` } }, '/api/lirien/test-event', port), { allowed: false, status: 405, allow: 'POST' });
  assert.deepEqual(overlayRequestPolicy({ method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' } }, '/api/lirien/test-event', port), { allowed: false, status: 403 });
  assert.deepEqual(overlayRequestPolicy({ method: 'POST', headers: { 'content-type': 'application/json' } }, '/api/lirien/test-event', port), { allowed: false, status: 405, allow: 'POST' });
  assert.deepEqual(overlayRequestPolicy({ method: 'POST', headers: { origin: `http://127.0.0.1:${port}`, 'content-type': 'text/plain' } }, '/api/lirien/test-event', port), { allowed: false, status: 415 });
  assert.deepEqual(overlayRequestPolicy({ method: 'OPTIONS', headers: {} }, '/api/lirien/state', port), { allowed: false, status: 405, allow: 'GET, HEAD' });
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createEventOrchestrator, fallbackFingerprint } = require('./event-orchestrator.cjs');

test('un eventId estable se procesa una sola vez incluso ante retransmisión posterior', () => {
  let now = 1000;
  let processed = 0;
  const router = createEventOrchestrator({ now: () => now });
  const event = { source: 'tiktok', type: 'gift', eventId: 'provider-secret-id', eventIdStable: true, userId: 'uid-1', user: '@ana', giftId: '0' };
  assert.equal(router.dispatch(event, () => { processed += 1; }).accepted, true);
  now += 60000;
  assert.equal(router.dispatch(event, () => { processed += 1; }).duplicate, true);
  assert.equal(processed, 1);
  const snapshot = router.snapshot();
  assert.equal(snapshot.duplicatesIgnored, 1);
  assert.equal(snapshot.processed, 1);
  assert.equal(JSON.stringify(snapshot).includes('provider-secret-id'), false);
  assert.equal(JSON.stringify(snapshot).includes('uid-1'), false);
});

test('el fallback considera fuente, tipo, usuario, contenido y una ventana temporal limitada', () => {
  let now = 1000;
  let processed = 0;
  const router = createEventOrchestrator({ now: () => now, fallbackWindowMs: 1200 });
  const event = { source: 'tiktok', type: 'chat', eventId: 'chat:@ana:1', eventIdStable: false, user: '@ana', comment: 'pregunta' };
  router.dispatch(event, () => { processed += 1; });
  now += 700;
  router.dispatch({ ...event, eventId: 'chat:@ana:2', timestamp: 2 }, () => { processed += 1; });
  assert.equal(processed, 1);
  router.dispatch({ ...event, comment: 'otra pregunta' }, () => { processed += 1; });
  assert.equal(processed, 2);
  now += 2000;
  router.dispatch(event, () => { processed += 1; });
  assert.equal(processed, 3);
  const fingerprint = fallbackFingerprint({ type: 'chat', user: '@persona-privada', comment: 'consulta que no debe persistir en claro' });
  assert.equal(fingerprint.includes('@persona-privada'), false);
  assert.equal(fingerprint.includes('consulta que no debe persistir en claro'), false);
});

test('marcas de origen distintas preservan regalos idénticos; una retransmisión con la misma marca se deduplica', () => {
  let now = 2000;
  const router = createEventOrchestrator({ now: () => now, fallbackWindowMs: 1200 });
  let processed = 0;
  const base = { source: 'tiktok', type: 'gift', eventIdStable: false, userId: 'uid-1', user: '@ana', giftId: '7', repeatCount: 1, repeatEnd: true };
  assert.equal(router.dispatch({ ...base, sourceTimestamp: 'provider-time-1' }, () => { processed += 1; }).accepted, true);
  now += 20;
  assert.equal(router.dispatch({ ...base, sourceTimestamp: 'provider-time-2' }, () => { processed += 1; }).accepted, true);
  now += 20;
  assert.equal(router.dispatch({ ...base, sourceTimestamp: 'provider-time-2' }, () => { processed += 1; }).duplicate, true);
  assert.equal(processed, 2);
  assert.equal(router.snapshot().dedupe.fallbackWindowMs, 1200);
});

test('una excepción de un handler se contabiliza y no bloquea el siguiente evento', () => {
  const router = createEventOrchestrator({ now: () => 5 });
  const failed = router.dispatch({ type: 'follow', eventId: 'bad', eventIdStable: true }, () => { throw Object.assign(new Error('detalle privado'), { code: 'RULE_ERROR' }); });
  const success = router.dispatch({ type: 'share', eventId: 'good', eventIdStable: true }, () => 'ok');
  assert.equal(failed.errorCode, 'RULE_ERROR');
  assert.equal(success.result, 'ok');
  assert.equal(router.snapshot().failed, 1);
  assert.equal(router.snapshot().processed, 1);
  assert.equal(JSON.stringify(router.snapshot()).includes('detalle privado'), false);
});

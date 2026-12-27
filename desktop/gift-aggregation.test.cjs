'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeEvent } = require('./event-normalizer.cjs');
const { createEventOrchestrator } = require('./event-orchestrator.cjs');
const { createGiftEmitter } = require('./gift-aggregation.cjs');

function createHarness(options = {}) {
  let now = 1000;
  const routed = [];
  const router = createEventOrchestrator({ now: () => now });
  const emitGift = createGiftEmitter({
    normalize: (data, receivedAt) => normalizeEvent('gift', data, { source: 'tiktok', timestamp: receivedAt }),
    dispatch: (event, handler) => router.dispatch(event, handler),
    route: (event) => routed.push(event),
    now: () => now,
    ...options,
  });
  return { emitGift, routed, router, setNow: (value) => { now = value; }, advance: (ms) => { now += ms; } };
}

function gift(overrides = {}) {
  return { user: { userId: 'uid-1', uniqueId: 'ana' }, giftId: 7, giftDetails: { giftName: 'Rosita' }, repeatCount: 1, repeatEnd: true, ...overrides };
}

test('repeatCount acumulativo y repeatEnd despachan una sola vez con el total final, no la suma de snapshots', () => {
  const h = createHarness();
  h.emitGift(gift({ repeatCount: 1, repeatEnd: false, common: { msgId: 'fragment-1', createTime: '1001' } }));
  h.advance(100);
  h.emitGift(gift({ repeatCount: 2, repeatEnd: false, common: { msgId: 'fragment-2', createTime: '1101' } }));
  h.advance(100);
  h.emitGift(gift({ repeatCount: 2, repeatEnd: true, common: { msgId: 'fragment-end', createTime: '1201' } }));
  assert.equal(h.routed.length, 1);
  assert.equal(h.routed[0].repeatCount, 2);
  assert.equal(h.routed[0].count, 2);
  assert.equal(h.emitGift.snapshot().buffered, 0);
});

test('count sin repeatCount se agrega como fragmento incremental y respeta repeatEnd', () => {
  const h = createHarness({ cooldownMs: 0 });
  h.emitGift(gift({ repeatCount: undefined, count: 1, repeatEnd: false, common: { msgId: 'inc-1', createTime: '1001' } }));
  h.emitGift(gift({ repeatCount: undefined, count: 2, repeatEnd: true, common: { msgId: 'inc-2', createTime: '1002' } }));
  assert.equal(h.routed.length, 1);
  assert.equal(h.routed[0].count, 3);
});

test('el buffer expira a los 10 segundos; el evento final conserva su repeatCount acumulativo', () => {
  const h = createHarness();
  h.emitGift(gift({ repeatCount: 2, repeatEnd: false, common: { msgId: 'old-fragment', createTime: '1001' } }));
  assert.equal(h.emitGift.snapshot().buffered, 1);
  h.advance(10001);
  h.emitGift(gift({ repeatCount: 3, repeatEnd: true, common: { msgId: 'final-after-ttl', createTime: '11002' } }));
  assert.equal(h.routed.length, 1);
  assert.equal(h.routed[0].count, 3);
  assert.equal(h.emitGift.snapshot().buffered, 0);
});

test('cooldown de 4 segundos por persona y giftId se mantiene, y vuelve a aceptar al vencer', () => {
  const h = createHarness();
  h.emitGift(gift({ common: { msgId: 'gift-a', createTime: '1001' } }));
  h.advance(3999);
  h.emitGift(gift({ common: { msgId: 'gift-b', createTime: '5000' } }));
  assert.equal(h.routed.length, 1);
  h.advance(1);
  h.emitGift(gift({ common: { msgId: 'gift-c', createTime: '5001' } }));
  assert.equal(h.routed.length, 2);
});

test('el límite de 1000 buffers expulsa la entrada más antigua sin crecer indefinidamente', () => {
  const h = createHarness();
  for (let index = 0; index < 1001; index += 1) {
    h.emitGift(gift({ giftId: index, repeatCount: 1, repeatEnd: false, common: { msgId: `partial-${index}`, createTime: String(index + 1) } }));
  }
  assert.equal(h.emitGift.snapshot().buffered, 1000);
  h.emitGift(gift({ giftId: 0, repeatCount: 2, repeatEnd: true, common: { msgId: 'first-final', createTime: '2000' } }));
  assert.equal(h.routed.length, 1);
  assert.equal(h.routed[0].giftId, '0');
  assert.equal(h.routed[0].count, 2);
});

test('la retransmisión del mismo common.msgId se deduplica antes de acumular o despachar', () => {
  const h = createHarness();
  const payload = gift({ common: { msgId: 'same-provider-id', createTime: '1001' } });
  h.emitGift(payload);
  h.advance(1500);
  const duplicate = h.emitGift(payload);
  assert.equal(duplicate.duplicate, true);
  assert.equal(h.routed.length, 1);
  assert.equal(h.router.snapshot().duplicatesIgnored, 1);
});

test('regalos idénticos sin ID estable pero con common.createTime distinto se conservan como eventos distintos', () => {
  const h = createHarness({ cooldownMs: 0 });
  h.emitGift(gift({ common: { msgId: '', createTime: '1001' } }));
  h.advance(20);
  const accepted = h.emitGift(gift({ common: { msgId: '', createTime: '1021' } }));
  assert.equal(accepted.accepted, true);
  assert.equal(h.routed.length, 2);
});

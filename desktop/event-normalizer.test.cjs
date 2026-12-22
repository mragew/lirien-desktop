'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeEvent, normalizeGift, normalizeUser } = require('./event-normalizer.cjs');

test('normaliza usuarios con o sin arroba', () => {
  assert.equal(normalizeUser({ user: { uniqueId: 'sofi.yang' } }), '@sofi.yang');
  assert.equal(normalizeUser({ username: '@carlosm' }), '@carlosm');
  assert.equal(normalizeUser({}), '@usuario');
});

test('normaliza un regalo TikTok y conserva repetición y diamantes', () => {
  const event = normalizeEvent('gift', {
    user: { uniqueId: 'mariana' },
    giftDetails: { giftId: 77, giftName: 'Rosquilla', diamondCount: 30 },
    repeatCount: 3,
    repeatEnd: true,
  });
  assert.deepEqual(event, {
    source: 'tiktok',
    type: 'gift',
    eventId: event.eventId,
    timestamp: event.timestamp,
    user: '@mariana',
    giftId: '77',
    gift: 'Rosquilla',
    repeatEnd: true,
    repeatCount: 3,
    diamondCount: 30,
  });
});

test('normaliza eventos simulados con fuente explícita', () => {
  const event = normalizeEvent('chat', { username: '@prueba', comment: '¿Cómo va mi empresa?' }, { source: 'simulation', timestamp: 123 });
  assert.deepEqual(event, {
    source: 'simulation',
    type: 'chat',
    eventId: 'chat:@prueba:123',
    timestamp: 123,
    user: '@prueba',
    comment: '¿Cómo va mi empresa?',
  });
});

test('normaliza likes y viewers a count numérico', () => {
  assert.equal(normalizeEvent('like', { user: { uniqueId: 'ana' }, likeCount: '9' }, { timestamp: 10 }).count, 9);
  assert.equal(normalizeEvent('viewers', { viewerCount: 42 }, { timestamp: 11 }).count, 42);
});

test('normaliza regalos mínimos sin romper el flujo', () => {
  assert.deepEqual(normalizeGift({ gift: 'Rosita' }), {
    giftId: undefined,
    gift: 'Rosita',
    repeatEnd: true,
    repeatCount: 1,
    diamondCount: 0,
  });
});

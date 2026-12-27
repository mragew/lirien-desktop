'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeEvent, normalizeGift, normalizeUser } = require('./event-normalizer.cjs');

test('normaliza usuarios con o sin arroba', () => {
  assert.equal(normalizeUser({ user: { uniqueId: 'sofi.yang' } }), '@sofi.yang');
  assert.equal(normalizeUser({ username: '@carlosm' }), '@carlosm');
  assert.equal(normalizeUser({}), '@usuario');
});

test('normaliza un regalo TikTok, ID de usuario, repetición y diamantes', () => {
  const event = normalizeEvent('gift', {
    user: { uniqueId: 'mariana' },
    giftDetails: { giftId: 77, giftName: 'Rosquilla', diamondCount: 30 },
    repeatCount: 3,
    repeatEnd: true,
  }, { timestamp: 100 });
  assert.deepEqual(event, {
    source: 'tiktok', type: 'gift', eventId: 'gift:id:mariana:100', eventIdStable: false, timestamp: 100,
    user: '@mariana', userId: 'mariana', userKey: 'id:mariana', giftId: '77', gift: 'Rosquilla',
    repeatEnd: true, repeatCount: 3, diamondCount: 30,
  });
});

test('normaliza eventos simulados sin declarar estable un ID de fallback', () => {
  const event = normalizeEvent('chat', { username: '@prueba', comment: '¿Cómo va mi empresa?' }, { source: 'simulation', timestamp: 123 });
  assert.deepEqual(event, {
    source: 'simulation', type: 'chat', eventId: 'chat:@prueba:123', eventIdStable: false, timestamp: 123,
    user: '@prueba', userKey: 'event:simulation:chat:@prueba:123', comment: '¿Cómo va mi empresa?',
  });
});

test('normaliza likes y viewers a count numérico', () => {
  assert.equal(normalizeEvent('like', { user: { uniqueId: 'ana' }, likeCount: '9' }, { timestamp: 10 }).count, 9);
  const viewers = normalizeEvent('viewers', { viewerCount: 42, followerCount: 17 }, { timestamp: 11 });
  assert.equal(viewers.count, 42);
  assert.equal(viewers.followerCount, 17);
  assert.equal('user' in viewers, false);
});

test('conserva IDs de evento estables del proveedor y userId', () => {
  const event = normalizeEvent('like', { user: { userId: 'uid-7', uniqueId: 'ana' }, count: 3, msgId: 'like-123' }, { timestamp: 10 });
  assert.equal(event.eventId, 'like-123');
  assert.equal(event.eventIdStable, true);
  assert.equal(event.userId, 'uid-7');
  assert.equal(event.userKey, 'id:uid-7');
});

test('lee common.msgId y common.createTime del mensaje TikTok sin exponer common completo', () => {
  const event = normalizeEvent('gift', { user: { userId: 'uid-7', uniqueId: 'ana' }, giftId: 7, common: { msgId: 'nested-msg-7', createTime: '1730000000000', openId: 'secret' } }, { timestamp: 99 });
  assert.equal(event.eventId, 'nested-msg-7');
  assert.equal(event.eventIdStable, true);
  assert.equal(event.sourceTimestamp, '1730000000000');
  assert.equal('common' in event, false);
  assert.equal(JSON.stringify(event).includes('secret'), false);
});

test('no combina usuarios con el mismo nombre visible cuando el conector entrega IDs diferentes', () => {
  const first = normalizeEvent('follow', { user: { userId: 'uid-1', nickname: 'Invitado' } }, { timestamp: 10 });
  const second = normalizeEvent('follow', { user: { userId: 'uid-2', nickname: 'Invitado' } }, { timestamp: 11 });
  assert.equal(first.user, second.user);
  assert.notEqual(first.userKey, second.userKey);
});

test('normaliza regalos mínimos y conserva giftId cero', () => {
  assert.deepEqual(normalizeGift({ gift: 'Rosita' }), { giftId: undefined, gift: 'Rosita', repeatEnd: true, repeatCount: 1, diamondCount: 0 });
  assert.equal(normalizeGift({ giftId: 0 }).giftId, '0');
});

test('normaliza estados de conexión y reconexión internos', () => {
  const event = normalizeEvent('connection', { connected: false, username: '@mragew.games', reason: 'user' }, { source: 'system', timestamp: 42 });
  assert.equal(event.type, 'connection');
  assert.equal(event.connected, false);
  assert.equal(event.reason, 'user');
  assert.equal(event.source, 'system');
  assert.equal(normalizeEvent('reconnect', { attempt: 2 }, { source: 'system', timestamp: 42 }).type, 'reconnect');
});

test('normaliza desconexión sin inventar un usuario y errores sin filtrar objetos del conector', () => {
  const disconnected = normalizeEvent('disconnect', { reason: 'user' }, { timestamp: 3 });
  assert.equal(disconnected.connected, false);
  assert.equal('user' in disconnected, false);
  const error = normalizeEvent('error', { message: 'LIVE no disponible', token: 'secret' });
  assert.equal(error.type, 'error');
  assert.equal(error.message, 'LIVE no disponible');
  assert.equal('token' in error, false);
});

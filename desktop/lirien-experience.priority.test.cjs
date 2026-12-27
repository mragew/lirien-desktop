'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createExperienceEngine } = require('./lirien-experience.cjs');

const cards = Array.from({ length: 20 }, (_, index) => ({ name: `Carta ${index + 1}`, centralMeaning: `significado ${index + 1}`, baseAdvice: `consejo ${index + 1}` }));

test('follow queda en prioridad baja y chat no genera lectura', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'chat', user: '@visitante', comment: 'Hola' });
  engine.handle({ type: 'follow', user: '@seguidor' });
  assert.equal(readings.length, 1);
  assert.equal(readings[0].priority, 'low');
});

test('una lectura alta se coloca delante de una lectura baja pendiente', async () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 20, speak: () => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 20)), onReading: (reading) => readings.push(reading) });
  engine.enqueue({ kind: 'follow', user: '@bajo', cards: 1, priority: 'low' });
  engine.enqueue({ kind: 'gift', user: '@medio', cards: 1, priority: 'medium' });
  engine.enqueue({ kind: 'gift', user: '@alto', cards: 2, priority: 'high' });
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(readings[0].user, '@bajo');
  assert.equal(readings[1].user, '@alto');
  assert.equal(readings[1].priority, 'high');
});

test('Corazón en las manos fuerza prioridad inmediata y tres cartas', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 1000, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'follow', user: '@activa' });
  engine.handle({ type: 'gift', user: '@corazon', gift: 'Corazón en las manos', giftId: 'heart-real' }, { cards: 3, responseMode: 'deep', cooldownSec: 0, immediate: true });
  assert.equal(readings[1].priority, 'immediate');
  assert.equal(readings[1].cards.length, 3);
  assert.equal(readings[1].deep, true);
});

test('Rosita queda media y Rosquilla alta aunque ambas usen regalos configurados', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'gift', user: '@rosa', gift: 'Rosita', giftId: 'rose-real' }, { cards: 1, cooldownSec: 0 });
  engine.handle({ type: 'gift', user: '@rosquilla', gift: 'Rosquilla', giftId: 'donut-real' }, { cards: 2, cooldownSec: 0 });
  assert.equal(readings[0].priority, 'medium');
  assert.equal(readings[1].priority, 'high');
});

test('el follow pendiente y su regalo conservan solicitudes y sesiones independientes', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 1000, speak: () => new Promise(() => {}), onReading: (reading) => readings.push(reading) });
  engine.enqueue({ kind: 'follow', user: '@activa', cards: 1, priority: 'low' });
  const pendingFollow = engine.enqueue({ kind: 'follow', user: '@pendiente', userId: 'uid-pendiente', userKey: 'id:uid-pendiente', cards: 1, priority: 'low' });
  const gift = engine.enqueue({ kind: 'gift', user: '@pendiente', userId: 'uid-pendiente', userKey: 'id:uid-pendiente', gift: 'Rosquilla', giftId: 'donut-real', cards: 2, priority: 'high', queueMove: 2 });
  const state = engine.getState();
  const userRequests = state.queue.filter((job) => job.user === '@pendiente');
  assert.equal(state.queueLength, 2);
  assert.equal(userRequests.length, 2);
  assert.deepEqual(userRequests.map((job) => ({ priority: job.priority, cards: job.cards, giftId: job.giftId })), [
    { priority: 'high', cards: 2, giftId: 'donut-real' },
    { priority: 'low', cards: 1, giftId: undefined },
  ]);
  assert.notEqual(pendingFollow.sessionId, gift.sessionId);
});

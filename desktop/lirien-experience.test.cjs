'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createExperienceEngine } = require('./lirien-experience.cjs');

const cards = Array.from({ length: 20 }, (_, index) => ({ name: `Carta ${index + 1}`, centralMeaning: `significado ${index + 1}`, baseAdvice: `consejo ${index + 1}` }));

function setup() {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, onReading: (reading) => readings.push(reading) });
  return { engine, readings };
}

test('seguir genera una lectura de una carta', () => {
  const { engine, readings } = setup();
  engine.handle({ type: 'follow', user: '@ana' });
  assert.equal(readings[0].cards.length, 1);
  assert.equal(readings[0].kind, 'follow');
});

test('cada bloque de 2000 taps genera una lectura para una persona elegible', () => {
  const { engine, readings } = setup();
  engine.handle({ type: 'chat', user: '@ana', comment: '¿Qué ordeno?' });
  engine.handle({ type: 'like', user: '@ana', count: 1999 });
  assert.equal(readings.length, 0);
  engine.handle({ type: 'like', user: '@ana', count: 1 });
  assert.equal(readings.length, 1);
  assert.equal(readings[0].kind, 'taps2000');
  assert.equal(readings[0].cards.length, 1);
});

test('los eventos técnicos y el contador de viewers nunca generan cartas', () => {
  const { engine, readings } = setup();
  for (const type of ['viewers', 'connection', 'reconnect', 'disconnect', 'error', 'streamEnd']) {
    const result = engine.handle({ type, count: 999, connected: true });
    assert.equal(result.technical, true);
    assert.equal(result.generated, false);
  }
  assert.equal(readings.length, 0);
});

test('4.000 taps generan dos lecturas aunque exista cooldown social', () => {
  const readings = [];
  const engine = createExperienceEngine({
    cards,
    durationMs: 0,
    actions: { taps2000: { cards: 1, threshold: 2000, cooldownSec: 60, enabled: true } },
    onReading: (reading) => readings.push(reading),
  });
  engine.handle({ type: 'chat', user: '@ana', comment: 'Pregunta A' });
  engine.handle({ type: 'chat', user: '@bia', comment: 'Pregunta B' });
  engine.handle({ type: 'like', user: '@ana', count: 4000 });
  assert.equal(readings.length, 2);
  assert.equal(readings[0].kind, 'taps2000');
  assert.equal(readings[1].kind, 'taps2000');
});

test('Quiéreme, Rosita, Rosquilla y Corazón en las manos respetan sus cantidades', () => {
  const { engine, readings } = setup();
  engine.handle({ type: 'member', user: '@fan' });
  engine.handle({ type: 'gift', user: '@rosa', gift: 'Rosita', giftId: '1' }, { cards: 1, animation: 'rose' });
  engine.handle({ type: 'gift', user: '@rosquilla', gift: 'Rosquilla', giftId: '2' }, { cards: 2, animation: 'gold' });
  engine.handle({ type: 'gift', user: '@profunda', gift: 'Corazón en las manos', giftId: '3' }, { cards: 3, animation: 'burst' });
  assert.deepEqual(readings.map((reading) => reading.cards.length), [2, 1, 2, 3]);
  assert.equal(readings[3].deep, true);
});

test('regalo no configurado se registra sin generar lectura', () => {
  const { engine, readings } = setup();
  const result = engine.handle({ type: 'gift', user: '@visitante', gift: 'Regalo nuevo', giftId: '999' }, undefined);
  assert.equal(result.configured, false);
  assert.equal(readings.length, 0);
});

test('un nombre visible sin giftId real nunca activa una lectura', () => {
  const { engine, readings } = setup();
  const result = engine.handle({ type: 'gift', user: '@visitante', gift: 'Rosita' }, { cards: 1, cooldownSec: 0 });
  assert.equal(result.configured, false);
  assert.equal(result.reason, 'missing-gift-id');
  assert.equal(readings.length, 0);
});

test('el TTS mantiene el turno ocupado y la cola avanza al finalizar', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 20, speak: () => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 20)), onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'follow', user: '@uno' });
  const queued = engine.handle({ type: 'member', user: '@dos' });
  assert.equal(queued.queued, true);
  assert.equal(readings.length, 1);
  return new Promise((resolve) => setTimeout(() => { assert.equal(readings.length, 2); resolve(); }, 80));
});

test('acciones configurables aplican cooldown y conservan el contrato de la lectura', () => {
  const { readings, engine } = setup();
  const configured = { cards: 2, animation: 'gold', responseMode: 'extended', cooldownSec: 60, name: 'Rosquilla configurada' };
  const first = engine.handle({ type: 'gift', user: '@ana', userId: 'uid-ana', userKey: 'id:uid-ana', gift: 'Rosquilla', giftId: 'real-77' }, configured);
  const second = engine.handle({ type: 'gift', user: '@ana', userId: 'uid-ana', userKey: 'id:uid-ana', gift: 'Rosquilla', giftId: 'real-77' }, configured);
  assert.equal(first.queued, true);
  assert.equal(second.suppressed, true);
  assert.equal(readings[0].cards.length, 2);
  assert.equal(readings[0].animation, 'gold');
});

test('la bolsa de selección de tap tap no repite personas hasta agotarse', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, actions: { taps2000: { cards: 1, threshold: 2000, cooldownSec: 0, enabled: true } }, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'chat', user: '@ana', comment: 'Pregunta A' });
  engine.handle({ type: 'chat', user: '@bia', comment: 'Pregunta B' });
  const originalRandom = Math.random;
  Math.random = () => 0;
  try { engine.handle({ type: 'like', user: '@ana', count: 4000 }); } finally { Math.random = originalRandom; }
  assert.equal(readings.length, 2);
  assert.notEqual(readings[0].user, readings[1].user);
});

test('pregunta aleatoria usa una variante y share respeta su regla configurable', () => {
  const readings = [];
  const engine = createExperienceEngine({
    cards,
    durationMs: 0,
    actions: { share: { enabled: true, cards: 1, responseMode: 'brief', questionMode: 'random', cooldownSec: 0 } },
    onReading: (reading) => readings.push(reading),
  });
  engine.handle({ type: 'share', user: '@compartido' });
  assert.equal(readings.length, 1);
  assert.match(readings[0].question, /^¿/);
  assert.equal(readings[0].responseMode, 'brief');
});

test('tts false no invoca voz y respuesta brief limita el texto hablado', () => {
  const spoken = [];
  const engine = createExperienceEngine({
    cards,
    durationMs: 0,
    speak: (text) => spoken.push(text),
    actions: { follow: { cards: 1, responseMode: 'brief', tts: false, cooldownSec: 0 } },
  });
  engine.handle({ type: 'follow', user: '@silenciosa' });
  assert.equal(spoken.length, 0);

  const briefSpoken = [];
  const briefEngine = createExperienceEngine({
    cards,
    durationMs: 0,
    speak: (text) => briefSpoken.push(text),
    actions: { follow: { cards: 1, responseMode: 'brief', tts: true, cooldownSec: 0 } },
  });
  briefEngine.handle({ type: 'follow', user: '@breve' });
  assert.equal(briefSpoken.length, 1);
  assert.equal(briefSpoken[0], briefSpoken[0].split(/(?<=[.!?])\s+/)[0]);
});

test('queueMove adelanta solo dentro de su prioridad y immediate interrumpe la activa', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 1000, speak: () => new Promise(() => {}), onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'follow', user: '@primera' });
  engine.enqueue({ kind: 'gift', user: '@alta', cards: 1, priority: 'high' });
  engine.enqueue({ kind: 'gift', user: '@media-a', cards: 1, priority: 'medium' });
  engine.enqueue({ kind: 'gift', user: '@media-b', cards: 1, priority: 'medium' });
  engine.enqueue({ kind: 'gift', user: '@media-movida', cards: 1, priority: 'medium', queueMove: 2 });
  engine.enqueue({ kind: 'gift', user: '@baja', cards: 1, priority: 'low' });
  assert.equal(readings.length, 1);
  assert.deepEqual(engine.getState().queue.map((job) => job.user), ['@alta', '@media-movida', '@media-a', '@media-b', '@baja']);

  const immediateReadings = [];
  const immediateEngine = createExperienceEngine({ cards, durationMs: 1000, speak: () => new Promise(() => {}), onReading: (reading) => immediateReadings.push(reading) });
  immediateEngine.handle({ type: 'follow', user: '@activa' });
  immediateEngine.enqueue({ kind: 'gift', user: '@urgente', cards: 3, immediate: true, responseMode: 'deep' });
  assert.equal(immediateReadings.length, 2);
  assert.equal(immediateReadings[1].user, '@urgente');
});

test('queueMove se aplica por nivel y no se hereda al volver a promocionar una sesión', () => {
  const engine = createExperienceEngine({ cards, durationMs: 1000, speak: () => new Promise(() => {}) });
  engine.handle({ type: 'follow', user: '@activa' });
  const firstMovida = engine.enqueue({ kind: 'gift', user: '@movida', userId: 'stable-movida', cards: 1, priority: 'low', queueMove: 2 });
  engine.enqueue({ kind: 'gift', user: '@alta-a', cards: 1, priority: 'high' });
  engine.enqueue({ kind: 'gift', user: '@alta-b', cards: 1, priority: 'high' });
  const promotedMovida = engine.enqueue({ kind: 'gift', user: '@movida', userId: 'stable-movida', cards: 2, priority: 'high', queueMove: 1 });
  let queue = engine.getState().queue;
  assert.deepEqual(queue.map((job) => job.user), ['@alta-a', '@movida', '@alta-b', '@movida']);
  assert.equal(queue[1].sessionId, promotedMovida.sessionId);
  assert.equal(queue[1].cards, 2);
  assert.equal(queue[3].sessionId, firstMovida.sessionId);
  assert.equal(queue[3].cards, 1);
  engine.enqueue({ kind: 'gift', user: '@inmediata-a', cards: 1, priority: 'immediate' });
  engine.enqueue({ kind: 'gift', user: '@inmediata-b', cards: 1, priority: 'immediate' });
  const urgentMovida = engine.enqueue({ kind: 'gift', user: '@movida', userId: 'stable-movida', cards: 3, priority: 'immediate', queueMove: 0 });
  queue = engine.getState().queue;
  assert.deepEqual(queue.map((job) => job.user), ['@inmediata-a', '@inmediata-b', '@movida', '@alta-a', '@movida', '@alta-b', '@movida']);
  assert.equal(queue[2].sessionId, urgentMovida.sessionId);
  assert.deepEqual(queue.filter((job) => job.user === '@movida').map((job) => job.priority), ['immediate', 'high', 'low']);
});

test('un evento de prioridad menor conserva la sesión alta y crea una solicitud independiente', () => {
  const engine = createExperienceEngine({ cards, durationMs: 1000, speak: () => new Promise(() => {}) });
  engine.handle({ type: 'follow', user: '@activa' });
  const firstHigh = engine.enqueue({ kind: 'gift', user: '@consolidada', userId: 'stable-consolidada', cards: 1, priority: 'high' });
  engine.enqueue({ kind: 'gift', user: '@alta-b', cards: 1, priority: 'high' });
  engine.enqueue({ kind: 'gift', user: '@alta-c', cards: 1, priority: 'high' });
  const before = engine.getState().queue.map((job) => job.user);
  const lowerRequest = engine.enqueue({ kind: 'gift', user: '@consolidada', userId: 'stable-consolidada', cards: 1, priority: 'low', queueMove: 2 });
  let queue = engine.getState().queue;
  assert.deepEqual(queue.slice(0, 3).map((job) => job.user), before);
  assert.equal(queue.length, before.length + 1);
  assert.equal(queue[0].sessionId, firstHigh.sessionId);
  assert.equal(queue[0].priority, 'high');
  assert.equal(queue[3].sessionId, lowerRequest.sessionId);
  assert.equal(queue[3].priority, 'low');
  assert.notEqual(firstHigh.sessionId, lowerRequest.sessionId);
  engine.enqueue({ kind: 'gift', user: '@inmediata-a', cards: 1, priority: 'immediate' });
  engine.enqueue({ kind: 'gift', user: '@inmediata-b', cards: 1, priority: 'immediate' });
  const immediateRequest = engine.enqueue({ kind: 'gift', user: '@consolidada', userId: 'stable-consolidada', cards: 1, priority: 'immediate', queueMove: 0 });
  queue = engine.getState().queue;
  assert.deepEqual(queue.slice(0, 3).map((job) => job.user), ['@inmediata-a', '@inmediata-b', '@consolidada']);
  assert.deepEqual(queue.slice(3).map((job) => job.user), ['@consolidada', '@alta-b', '@alta-c', '@consolidada']);
  assert.equal(queue[2].sessionId, immediateRequest.sessionId);
  assert.deepEqual(queue.filter((job) => job.user === '@consolidada').map((job) => job.priority), ['immediate', 'high', 'low']);
});

test('la respuesta y el TTS no repiten literalmente la pregunta de chat', async () => {
  for (const question of ['¿debo cambiar de trabajo ahora?', '¿y?']) {
    const quotedResponse = question === '¿y?'
      ? 'La calma y la confianza te ayudan. Sobre «y», «y?», “¡y!” y (y?), la carta invita a ordenar el siguiente paso.'
      : `Sobre «${question}», la carta invita a ordenar el siguiente paso.`;
    const readings = [];
    const spoken = [];
    const engine = createExperienceEngine({
      cards,
      durationMs: 0,
      onReading: (reading) => readings.push(reading),
      speak: (text) => { spoken.push(text); },
      interpretReading: async ({ fallback }) => ({ ...fallback, fullText: quotedResponse, shortText: quotedResponse, overlayText: quotedResponse }),
    });
    engine.enqueue({ kind: 'gift', user: '@ana', question, cards: 1, priority: 'low' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(readings.length, 1);
    assert.equal(readings[0].response.fullText.includes(question), false);
    assert.equal(spoken[0].includes(question), false);
    if (question === '¿y?') {
      assert.match(readings[0].response.fullText, /La calma y la confianza te ayudan\./i);
      assert.doesNotMatch(readings[0].response.fullText, /tu consulta la confianza/i);
      assert.doesNotMatch(readings[0].response.fullText, /«y»|«y\?»|“¡y!”|\(y\?\)/i);
    }
    assert.match(readings[0].response.fullText, /tu consulta/i);
    engine.reset();
  }
});

test('cancelar el LIVE cierra una presentación visual pendiente una sola vez', () => {
  const readings = [];
  const presentationEnds = [];
  const engine = createExperienceEngine({
    cards,
    durationMs: 60000,
    onReading: (reading) => readings.push(reading),
    onPresentationEnd: (state) => presentationEnds.push(state),
  });
  engine.handle({ type: 'follow', user: '@visual', userId: 'visual-user' });
  assert.equal(readings.length, 1);
  assert.equal(presentationEnds.length, 0);
  engine.cancelAll('LIVE_ENDED');
  assert.equal(presentationEnds.length, 1);
  assert.equal(presentationEnds[0].sessionId, readings[0].sessionId);
  engine.reset();
  assert.equal(presentationEnds.length, 1);

  const instantEnds = [];
  const instantEngine = createExperienceEngine({ cards, durationMs: 0, onPresentationEnd: (state) => instantEnds.push(state) });
  instantEngine.handle({ type: 'follow', user: '@instantanea' });
  assert.equal(instantEnds.length, 1);
  instantEngine.reset();
  assert.equal(instantEnds.length, 1);
});

test('una lectura nueva cierra la presentación reemplazada antes de iniciar la siguiente', async () => {
  const readings = [];
  const presentationEnds = [];
  const speechResolvers = [];
  const engine = createExperienceEngine({
    cards,
    durationMs: 60000,
    onReading: (reading) => readings.push(reading),
    onPresentationEnd: (state) => presentationEnds.push(state),
    speak: () => new Promise((resolve) => speechResolvers.push(resolve)),
  });
  engine.handle({ type: 'follow', user: '@primero', userId: 'first-user' });
  engine.handle({ type: 'follow', user: '@segundo', userId: 'second-user' });
  assert.equal(readings.length, 1);
  speechResolvers[0]({ ok: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(readings.length, 2);
  assert.equal(presentationEnds.length, 1);
  assert.equal(presentationEnds[0].sessionId, readings[0].sessionId);
  assert.equal(presentationEnds[0].reasonCode, 'PRESENTATION_REPLACED');
  engine.cancelAll('LIVE_ENDED');
  assert.equal(presentationEnds.length, 2);
  assert.equal(presentationEnds[1].sessionId, readings[1].sessionId);
});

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

test('un regalo repetido con el mismo eventId no genera dos lecturas', () => {
  const { engine, readings } = setup();
  const event = { type: 'gift', user: '@rosa', gift: 'Rosita', giftId: '77', eventId: 'gift-77-1' };
  const rule = { cards: 1, cooldownSec: 0, responseMode: 'brief' };
  const first = engine.handle(event, rule);
  const second = engine.handle(event, rule);
  assert.equal(first.queued, true);
  assert.equal(second.duplicate, true);
  assert.equal(readings.length, 1);
});

test('un nombre visible sin giftId real nunca activa una lectura', () => {
  const { engine, readings } = setup();
  const result = engine.handle({ type: 'gift', user: '@visitante', gift: 'Rosita' }, { cards: 1, cooldownSec: 0 });
  assert.equal(result.configured, false);
  assert.equal(result.reason, 'missing-gift-id');
  assert.equal(readings.length, 0);
});

test('una lectura activa conserva las siguientes lecturas en cola', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 20, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'follow', user: '@uno' });
  const queued = engine.handle({ type: 'member', user: '@dos' });
  assert.equal(queued.queued, true);
  assert.equal(readings.length, 1);
  return new Promise((resolve) => setTimeout(() => { assert.equal(readings.length, 2); resolve(); }, 80));
});

test('acciones configurables aplican cooldown y conservan el contrato de la lectura', () => {
  const { readings, engine } = setup();
  const configured = { cards: 2, animation: 'gold', responseMode: 'extended', cooldownSec: 60, name: 'Rosquilla configurada' };
  const first = engine.handle({ type: 'gift', user: '@ana', gift: 'Rosquilla', giftId: 'real-77' }, configured);
  const second = engine.handle({ type: 'gift', user: '@ana', gift: 'Rosquilla', giftId: 'real-77' }, configured);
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

test('queueMove reordena una lectura pendiente e immediate interrumpe la activa', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 1000, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'follow', user: '@primera' });
  engine.enqueue({ kind: 'gift', user: '@segunda', cards: 1, queueMove: 1 });
  engine.enqueue({ kind: 'gift', user: '@tercera', cards: 1 });
  assert.equal(readings.length, 1);

  const immediateReadings = [];
  const immediateEngine = createExperienceEngine({ cards, durationMs: 1000, onReading: (reading) => immediateReadings.push(reading) });
  immediateEngine.handle({ type: 'follow', user: '@activa' });
  immediateEngine.enqueue({ kind: 'gift', user: '@urgente', cards: 3, immediate: true, responseMode: 'deep' });
  assert.equal(immediateReadings.length, 2);
  assert.equal(immediateReadings[1].user, '@urgente');
});

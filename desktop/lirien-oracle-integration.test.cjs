'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const cards = require('../client/src/data/mara-cards.json');
const { createMaraOracleRuntime } = require('./mara-oracle-runtime.cjs');
const { createExperienceEngine } = require('./lirien-experience.cjs');

test('runtime Desktop usa dominio y respuesta avanzada para una lectura de negocio', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, createAdvancedReading: createMaraOracleRuntime(cards), onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'chat', user: '@ana', userId: 'uid-ana', userKey: 'id:uid-ana', comment: '¿Cómo está mi empresa según mis redes?' });
  engine.handle({ type: 'gift', user: '@ana', userId: 'uid-ana', userKey: 'id:uid-ana', gift: 'Rosita', giftId: 'rose-real' }, { cards: 1, cooldownSec: 0 });
  assert.equal(readings.length, 1);
  assert.equal(readings[0].domain, 'business');
  assert.equal(readings[0].cards.length, 1);
  assert.equal(readings[0].response.cardSegments.length, 1);
  assert.match(readings[0].response.fullText, /empresarial|negocio|empresa/i);
  assert.match(readings[0].response.gratitude, /apoyar el proyecto/i);
});

test('runtime Desktop conserva tres cartas y lectura profunda con el motor avanzado', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, createAdvancedReading: createMaraOracleRuntime(cards), onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'gift', user: '@ana', gift: 'Corazón en las manos', giftId: 'heart-real' }, { cards: 3, responseMode: 'deep', immediate: true, cooldownSec: 0 });
  assert.equal(readings[0].cards.length, 3);
  assert.equal(readings[0].response.cardSegments.length, 3);
  assert.equal(readings[0].deep, true);
  assert.equal(readings[0].priority, 'immediate');
});

test('simulación de usuario X: una pregunta sola responde sin cartas y los regalos determinan el spread', () => {
  const readings = [];
  const social = [];
  const engine = createExperienceEngine({
    cards,
    durationMs: 0,
    createAdvancedReading: createMaraOracleRuntime(cards),
    onReading: (reading) => readings.push(reading),
    onSocialResponse: (response) => social.push(response),
  });

  engine.handle({ type: 'chat', user: '@usuario.x', comment: '¿Cómo está mi empresa?' });
  engine.handle({ type: 'gift', user: '@usuario.x', gift: 'Rosita', giftId: 'rose-x' }, { cards: 1, cooldownSec: 0 });
  engine.handle({ type: 'gift', user: '@usuario.x', gift: 'Rosquilla', giftId: 'donut-x' }, { cards: 2, cooldownSec: 0 });
  engine.handle({ type: 'gift', user: '@usuario.x', gift: 'Corazón en las manos', giftId: 'heart-x' }, { cards: 3, responseMode: 'deep', immediate: true, cooldownSec: 0 });

  assert.equal(social.length, 1);
  assert.equal(social[0].cards, 0);
  assert.deepEqual(readings.map((reading) => reading.cards.length), [1, 2, 3]);
  assert.ok(readings.every((reading) => reading.cardDetails.length === reading.cards.length));
  assert.ok(readings.every((reading) => reading.cardDetails.every((entry) => entry.orientation === 'upright')));
  assert.ok(readings[1].cardDetails.every((entry) => entry.position));
  assert.equal(readings[2].deep, true);
});

test('el motor conserva orientación y no repite cartas dentro de una lectura', () => {
  const runtime = createMaraOracleRuntime(cards);
  const reading = runtime('¿Qué debe ordenar mi negocio?', 3, { orientations: ['reversed', 'upright', 'reversed'] });
  const ids = reading.cards.map(({ card }) => card.id);
  assert.equal(new Set(ids).size, 3);
  assert.deepEqual(reading.cards.map(({ orientation }) => orientation), ['reversed', 'upright', 'reversed']);
  assert.equal(reading.positions.length, 3);
  assert.equal(reading.response.cardSummaries.length, 3);
});

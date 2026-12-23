'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const cards = require('../client/src/data/mara-cards.json');
const { createMaraOracleRuntime } = require('./mara-oracle-runtime.cjs');
const { createExperienceEngine } = require('./lirien-experience.cjs');

test('runtime Desktop usa dominio y respuesta avanzada para una lectura de negocio', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, createAdvancedReading: createMaraOracleRuntime(cards), onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'chat', user: '@ana', comment: '¿Cómo está mi empresa según mis redes?' });
  engine.handle({ type: 'gift', user: '@ana', gift: 'Rosita', giftId: 'rose-real' }, { cards: 1, cooldownSec: 0 });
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

'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { resolvePresentationTiming } = require('./presentation-timing.cjs');

test('distribuye la duración total entre cartas y pausas configuradas sin sobrepasar el cierre', () => {
  const totalDurationMs = 12000;
  const timing = resolvePresentationTiming(totalDurationMs, 1400, 3);
  assert.deepEqual(timing, { cardIntervalMs: 1400, cardDurationMs: 3066 });
  assert.equal((3 * timing.cardDurationMs) + (2 * timing.cardIntervalMs), 11998);
});

test('limita pausas excesivas para preservar tiempo visible a cada carta', () => {
  const timing = resolvePresentationTiming(5000, 10000, 3);
  assert.deepEqual(timing, { cardIntervalMs: 1250, cardDurationMs: 833 });
  assert.ok((3 * timing.cardDurationMs) + (2 * timing.cardIntervalMs) <= 5000);
});

test('sin cartas conserva el tiempo total de mensaje y no introduce intervalos', () => {
  assert.deepEqual(resolvePresentationTiming(9000, 1400, 0), { cardIntervalMs: 0, cardDurationMs: 9000 });
});

test('normaliza valores inválidos y recorta el conteo a tres cartas', () => {
  assert.deepEqual(resolvePresentationTiming(-1, -20, 8), { cardIntervalMs: 0, cardDurationMs: 0 });
  assert.deepEqual(resolvePresentationTiming(Number.NaN, Number.NaN, Number.NaN), { cardIntervalMs: 0, cardDurationMs: 0 });
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAiInterpreter } = require('./lirien-ai-interpreter.cjs');
const { createExperienceEngine } = require('./lirien-experience.cjs');

const cards = [{ name: 'Carta Uno', centralMeaning: 'claridad', baseAdvice: 'observa el siguiente paso' }];

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

test('proveedor IA enriquece la respuesta sin perder la lectura base', async () => {
  const readings = [];
  const interpret = createAiInterpreter({ provider: async () => 'Una respuesta amable, clara y accionable para este momento.', timeoutMs: 100 });
  const engine = createExperienceEngine({ cards, durationMs: 0, interpretReading: interpret, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'follow', user: '@usuario.x' });
  await wait(20);
  assert.equal(readings.length, 1);
  assert.equal(readings[0].responseSource, 'generated');
  assert.equal(readings[0].response.aiStatus, 'generated');
  assert.match(readings[0].response.fullText, /respuesta amable/i);
  assert.equal(readings[0].cards.length, 1);
});

test('fallo del proveedor IA usa fallback local y no elimina cartas ni consejo', async () => {
  const readings = [];
  const interpret = createAiInterpreter({ provider: async () => { throw new Error('provider down'); }, timeoutMs: 100 });
  const engine = createExperienceEngine({ cards, durationMs: 0, interpretReading: interpret, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'gift', user: '@usuario.x', gift: 'Rosita', giftId: 'rose-real' }, { cards: 1, cooldownSec: 0 });
  await wait(20);
  assert.equal(readings.length, 1);
  assert.equal(readings[0].responseSource, 'fallback');
  assert.equal(readings[0].response.aiStatus, 'fallback');
  assert.equal(readings[0].cards.length, 1);
  assert.ok(readings[0].response.fullText.length > 0);
});

test('proveedor IA lento termina en fallback acotado por timeout', async () => {
  const started = Date.now();
  const interpret = createAiInterpreter({ provider: async () => new Promise((resolve) => setTimeout(() => resolve('tarde'), 80)), timeoutMs: 20 });
  const result = await interpret({ fallback: { fullText: 'respuesta local' } });
  assert.equal(result.aiStatus, 'fallback');
  assert.equal(result.fullText, 'respuesta local');
  assert.ok(Date.now() - started < 70);
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createExperienceEngine, socialResponseFor } = require('./lirien-experience.cjs');

const cards = [
  { name: 'Carta Uno', centralMeaning: 'claridad', baseAdvice: 'ordena tu mensaje' },
  { name: 'Carta Dos', centralMeaning: 'movimiento', baseAdvice: 'avanza paso a paso' },
  { name: 'Carta Tres', centralMeaning: 'expansión', baseAdvice: 'cuida tu dirección' },
];

test('respuesta social cordial puede invitar al follow sin cartas', () => {
  const response = socialResponseFor('@ana', 'Hola', true);
  assert.equal(response.priority, 'null');
  assert.equal(response.inviteFollow, true);
  assert.match(response.text, /seguir/i);
});

test('chat trivial emite una respuesta social sin crear lectura', () => {
  const social = [];
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, socialCooldownSec: 0, socialInviteRate: 1, onSocialResponse: (response) => social.push(response), onReading: (reading) => readings.push(reading) });
  const result = engine.handle({ type: 'chat', user: '@ana', comment: 'Hola' });
  assert.equal(result.social.priority, 'null');
  assert.equal(social.length, 1);
  assert.equal(readings.length, 0);
});

test('pregunta real recibe consejo base sin carta y conserva prioridad baja', () => {
  const social = [];
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, socialCooldownSec: 0, onSocialResponse: (response) => social.push(response), onReading: (reading) => readings.push(reading) });
  const result = engine.handle({ type: 'chat', user: '@ana', comment: '¿Cómo está mi empresa según mi logotipo?' });
  assert.equal(result.social.kind, 'question');
  assert.equal(result.social.priority, 'low');
  assert.equal(result.social.cards, 0);
  assert.equal(social.length, 1);
  assert.equal(readings.length, 0);
});

test('regalo transporta segmentos por carta y agradecimiento', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'gift', user: '@ana', gift: 'Rosita', giftId: 'rose-real' }, { cards: 1, cooldownSec: 0 });
  assert.equal(readings[0].response.cardSegments.length, 1);
  assert.match(readings[0].response.gratitude, /apoyar el proyecto/i);
  assert.match(readings[0].response.fullText, /Gracias por enviar este regalo/i);
});

test('lectura de tres cartas conserva todos los segmentos y respuesta profunda', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'gift', user: '@ana', gift: 'Corazón en las manos', giftId: 'heart-real' }, { cards: 3, responseMode: 'deep', immediate: true, cooldownSec: 0 });
  assert.equal(readings[0].cards.length, 3);
  assert.equal(readings[0].response.cardSegments.length, 3);
  assert.equal(readings[0].deep, true);
});

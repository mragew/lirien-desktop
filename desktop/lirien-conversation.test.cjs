'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyComment, createExperienceEngine } = require('./lirien-experience.cjs');

const cards = [{ name: 'Carta Uno', centralMeaning: 'claridad', baseAdvice: 'observa el siguiente paso' }];

test('clasifica saludos y trivialidades como prioridad nula', () => {
  assert.deepEqual(classifyComment('Hola'), { kind: 'trivial', priority: 'null', usable: false });
  assert.deepEqual(classifyComment('😂😂'), { kind: 'trivial', priority: 'null', usable: false });
  assert.deepEqual(classifyComment('Me encanta'), { kind: 'trivial', priority: 'null', usable: false });
});

test('clasifica preguntas humanas comunes como contexto de baja prioridad', () => {
  assert.equal(classifyComment('¿Qué viene para mi negocio?').kind, 'question');
  assert.equal(classifyComment('Quiero saber si debo cambiar de trabajo').usable, true);
  assert.equal(classifyComment('Como puedo ordenar mi proyecto').priority, 'low');
});

test('un saludo no reemplaza la última pregunta real del usuario', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'chat', user: '@ana', comment: '¿Qué viene para mi proyecto?' });
  const greeting = engine.handle({ type: 'chat', user: '@ana', comment: 'Hola' });
  engine.handle({ type: 'follow', user: '@ana' });
  assert.equal(greeting.classification.kind, 'trivial');
  assert.match(readings[0].response.fullText, /¿Qué viene para mi proyecto\?/);
});

test('un chat nunca crea cartas ni altera la cola de regalos', () => {
  const readings = [];
  const engine = createExperienceEngine({ cards, durationMs: 0, onReading: (reading) => readings.push(reading) });
  const result = engine.handle({ type: 'chat', user: '@visitante', comment: '¿Qué hago ahora?' });
  assert.equal(result.kind, 'chat');
  assert.equal(readings.length, 0);
});

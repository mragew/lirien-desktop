'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { checkSourceIntegrity, EXPECTED_RULES } = require('./preflight.cjs');

test('Fase 6: el código fuente cumple el preflight de entrega', () => {
  const report = checkSourceIntegrity();
  assert.deepEqual(report.errors, [], report.errors.join('\n'));
  assert.equal(report.ok, true);
  assert.equal(report.version, '1.0.4');
  assert.equal(report.cardCount, 20);
  assert.deepEqual(report.rules, Object.keys(EXPECTED_RULES));
});

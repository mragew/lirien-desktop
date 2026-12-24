'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { defaultActionRules, normalizeActionRules } = require('./action-rules.cjs');

test('los defaults de acciones no activan community ni share', () => {
  assert.deepEqual(Object.keys(defaultActionRules).sort(), ['follow', 'member', 'taps2000']);
  const normalized = normalizeActionRules(defaultActionRules);
  assert.equal(normalized.community, undefined);
  assert.equal(normalized.share, undefined);
});

test('los defaults obligatorios conservan cantidades exactas', () => {
  assert.equal(defaultActionRules.follow.cards, 1);
  assert.equal(defaultActionRules.member.cards, 2);
  assert.equal(defaultActionRules.taps2000.threshold, 2000);
  assert.equal(defaultActionRules.taps2000.cards, 1);
});

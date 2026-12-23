'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeVolume, sanitizeText } = require('./tts.cjs');

test('normaliza volumen TTS entre 0 y 1', () => {
  assert.equal(normalizeVolume(-1), 0);
  assert.equal(normalizeVolume(0.65), 0.65);
  assert.equal(normalizeVolume(5), 1);
  assert.equal(normalizeVolume('invalido'), 1);
});

test('sanitiza texto antes de enviarlo al motor TTS', () => {
  assert.equal(sanitizeText('  Hola\n\nLIRIEN\u0000  '), 'Hola LIRIEN');
  assert.equal(sanitizeText(''), '');
});

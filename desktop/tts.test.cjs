'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeVolume, sanitizeText, canStartTestSpeech } = require('./tts.cjs');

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

test('la prueba de voz solo inicia cuando no hay sesión, cola ni reproducción activa', () => {
  assert.deepEqual(canStartTestSpeech({ voice: 'local' }), { ok: true });
  assert.equal(canStartTestSpeech({ voice: 'local', sessionActive: true }).ok, false);
  assert.equal(canStartTestSpeech({ voice: 'local', queuedSessions: 1 }).ok, false);
  assert.equal(canStartTestSpeech({ voice: 'local', ttsActive: true }).ok, false);
  assert.equal(canStartTestSpeech({ voice: 'silent' }).error, 'El modo de voz está configurado como silencioso.');
});

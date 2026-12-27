'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createTtsService } = require('./tts.cjs');
const { createTtsPlaybackCoordinator } = require('./tts-playback.cjs');
const { fakeSpawnFactory } = require('./tts.test-helpers.cjs');

function setup(options = {}) {
  const fake = fakeSpawnFactory();
  const tts = createTtsService({ platform: 'win32', spawnProcess: fake.spawnProcess });
  const duckChanges = [];
  const events = [];
  let state = { active: false, activeSession: null, queue: [] };
  const coordinator = createTtsPlaybackCoordinator({
    tts,
    getSettings: () => ({ voice: 'local', ttsSpeed: 220, ttsVolume: 0.72, ttsTimeoutMs: 10000 }),
    getExperienceState: () => state,
    music: { setDucked: (value) => duckChanges.push(value), getState: () => ({ ducked: duckChanges.at(-1) || false }) },
    emit: (type, payload) => events.push({ type, payload }),
    ...options,
  });
  return { coordinator, fake, tts, duckChanges, events, setState: (next) => { state = next; } };
}

function waitFor(predicate, timeoutMs = 200) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (predicate()) return resolve();
      if (Date.now() - started > timeoutMs) return reject(new Error('Timeout esperando condición de prueba.'));
      setImmediate(tick);
    };
    tick();
  });
}

test('lectura preempta prueba manual y espera cierre sin abrir procesos TTS simultáneos', async () => {
  const h = setup();
  const testPending = h.coordinator.test();
  assert.equal(h.fake.children.length, 1);
  const readingPending = h.coordinator.speakReading('Lectura real', { sessionId: 'private-session' });
  await waitFor(() => h.fake.children.length === 2);
  assert.equal((await testPending).error, 'TTS_PREEMPTED');
  assert.equal(h.coordinator.status().owner, 'reading');
  assert.deepEqual(h.duckChanges, [true, true]);
  assert.equal(h.fake.getMaxActive(), 1);
  h.fake.children[1].emit('close', 0);
  assert.equal((await readingPending).ok, true);
  assert.deepEqual(h.duckChanges, [true, true, false]);
  assert.equal(h.events.filter((event) => event.type === 'ttsEnd').length, 1);
});

test('una lectura nueva reclama propiedad, aborta la anterior y espera su cierre', async () => {
  const h = setup();
  const first = h.coordinator.speakReading('Primera lectura', { sessionId: 'first' });
  assert.equal(h.fake.children.length, 1);
  const second = h.coordinator.speakReading('Segunda lectura', { sessionId: 'second' });
  await waitFor(() => h.fake.children.length === 2);
  assert.equal((await first).error, 'TTS_PREEMPTED');
  assert.equal(h.coordinator.status().owner, 'reading');
  assert.equal(h.fake.getMaxActive(), 1);
  assert.deepEqual(h.duckChanges, [true, true]);
  h.fake.children[1].emit('close', 0);
  assert.equal((await second).ok, true);
  assert.deepEqual(h.duckChanges, [true, true, false]);
});

test('lectura antigua no des-atenúa ni emite fin cuando una reproducción posterior ya es dueña', async () => {
  const h = setup();
  const first = h.coordinator.speakReading('Lectura A', { sessionId: 'A' });
  const second = h.coordinator.speakReading('Lectura B', { sessionId: 'B' });
  await waitFor(() => h.fake.children.length === 2);
  await first;
  assert.deepEqual(h.duckChanges, [true, true]);
  assert.equal(h.events.filter((event) => event.type === 'ttsEnd').length, 0);
  h.fake.children[1].emit('close', 0);
  await second;
  assert.deepEqual(h.duckChanges, [true, true, false]);
});

test('cancelTestTts cancela la misma reproducción manual y finally restaura música una vez', async () => {
  const h = setup();
  const pending = h.coordinator.test();
  assert.equal(h.coordinator.cancelTest().cancelled, true);
  const result = await pending;
  assert.equal(result.error, 'TTS_CANCELLED');
  assert.deepEqual(h.duckChanges, [true, false]);
  assert.equal(h.coordinator.status().active, false);
  assert.equal(h.fake.getMaxActive(), 1);
});

test('timeout manual aborta proceso y devuelve TTS_TIMEOUT', async () => {
  let fireTimeout;
  const h = setup({ setTimer: (callback) => { fireTimeout = callback; return 17; }, clearTimer: () => {} });
  const pending = h.coordinator.test();
  assert.equal(h.fake.children.length, 1);
  fireTimeout();
  assert.equal((await pending).error, 'TTS_TIMEOUT');
  assert.deepEqual(h.duckChanges, [true, false]);
  assert.equal(h.coordinator.status().active, false);
});

test('prueba manual se rechaza durante sesión o con trabajos en cola', async () => {
  const h = setup();
  h.setState({ active: true, activeSession: { sessionId: 'private' }, queue: [] });
  assert.equal((await h.coordinator.test()).ok, false);
  assert.equal(h.fake.children.length, 0);
  h.setState({ active: false, activeSession: null, queue: [{ sessionId: 'private' }] });
  assert.equal((await h.coordinator.test()).ok, false);
  assert.equal(h.fake.children.length, 0);
});

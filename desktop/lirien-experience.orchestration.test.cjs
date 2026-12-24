'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createExperienceEngine } = require('./lirien-experience.cjs');

const cards = Array.from({ length: 30 }, (_, index) => ({ id: `card-${index + 1}`, name: `Carta ${index + 1}`, centralMeaning: `significado ${index + 1}`, baseAdvice: `consejo ${index + 1}` }));
const deferred = () => { let resolve; let reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };
const tick = () => new Promise((resolve) => setImmediate(resolve));

for (const count of [1, 3, 10]) {
  test(`${count} usuario(s): un único turno activo, identidad y relevo deterministas`, async () => {
    const readings = [];
    const speeches = [];
    const engine = createExperienceEngine({
      cards,
      actions: { follow: { cards: 1, cooldownSec: 0, priority: 'low' } },
      queueWaitTimeoutMs: 60000,
      maxSessionMs: 60000,
      ttsTimeoutMs: 60000,
      speak: () => { const speech = deferred(); speeches.push(speech); return speech.promise; },
      onReading: (reading) => readings.push(reading),
    });
    for (let index = 0; index < count; index += 1) {
      engine.handle({ type: 'follow', user: '@visible-igual', userId: `uid-${index}`, userKey: `id:uid-${index}`, eventId: `follow-${index}`, eventIdStable: true });
    }
    const initial = engine.getState();
    assert.equal(initial.activeSession.activeCount, undefined);
    assert.equal(initial.activeSession.userId, 'uid-0');
    assert.equal(initial.queueLength, count - 1);
    assert.equal(initial.sessions.activeCount, 1);
    assert.equal(readings.length, 1);
    assert.equal(new Set(initial.queue.map((job) => job.userId)).size, count - 1);

    for (let index = 0; index < count; index += 1) {
      assert.equal(speeches.length, index + 1);
      speeches[index].resolve({ ok: true });
      await tick();
      if (index + 1 < count) assert.equal(engine.getState().activeSession.userId, `uid-${index + 1}`);
    }
    const completed = engine.getState();
    assert.equal(completed.active, false);
    assert.equal(completed.queueLength, 0);
    assert.equal(completed.sessions.activeCount, 0);
    assert.equal(completed.sessions.counts.COMPLETED, count);
    assert.equal(new Set(readings.map((reading) => reading.sessionId)).size, count);
  });
}

test('nombres visibles iguales con userId distinto no se consolidan ni comparten preguntas', () => {
  const readings = [];
  const speeches = [];
  const engine = createExperienceEngine({
    cards,
    actions: { follow: { cards: 1, cooldownSec: 0 } },
    speak: () => { const speech = deferred(); speeches.push(speech); return speech.promise; },
    onReading: (reading) => readings.push(reading),
  });
  engine.handle({ type: 'chat', user: '@Invitado', userId: 'uid-A', userKey: 'id:uid-A', comment: '¿Qué ocurre con mi trabajo?' });
  engine.handle({ type: 'follow', user: '@Invitado', userId: 'uid-A', userKey: 'id:uid-A', eventId: 'a' });
  engine.handle({ type: 'chat', user: '@Invitado', userId: 'uid-B', userKey: 'id:uid-B', comment: '¿Qué ocurre con mi hogar?' });
  engine.handle({ type: 'follow', user: '@Invitado', userId: 'uid-B', userKey: 'id:uid-B', eventId: 'b' });
  assert.equal(engine.getState().queueLength, 1);
  assert.equal(engine.getState().queue[0].userId, 'uid-B');
  speeches[0].resolve({ ok: true });
  return tick().then(() => {
    assert.equal(readings[1].userId, 'uid-B');
    assert.match(readings[1].question, /hogar/);
  });
});

test('si no hay userId estable, nombres iguales no bastan para consolidar sesiones', () => {
  const speeches = [];
  const engine = createExperienceEngine({
    cards,
    actions: { follow: { cards: 1, cooldownSec: 0 } },
    speak: () => { const speech = deferred(); speeches.push(speech); return speech.promise; },
  });
  engine.handle({ type: 'follow', user: '@mismo-nombre', eventId: 'evt-1' });
  engine.handle({ type: 'follow', user: '@mismo-nombre', eventId: 'evt-2' });
  assert.equal(engine.getState().queueLength, 1);
  assert.equal(engine.getState().queue[0].user, '@mismo-nombre');
  assert.notEqual(engine.getState().activeSession.sessionId, engine.getState().queue[0].sessionId);
  speeches[0].resolve({ ok: true });
  return tick().then(() => { speeches[1].resolve({ ok: true }); return tick(); });
});

test('una respuesta de IA tardía tras expirar no sobrescribe ni contamina la sesión siguiente', async () => {
  let now = 1000;
  const ai = [];
  const readings = [];
  const engine = createExperienceEngine({
    cards,
    now: () => now,
    aiTimeoutMs: 50,
    queueWaitTimeoutMs: 5000,
    maxSessionMs: 5000,
    interpretReading: (input) => { const call = deferred(); ai.push({ ...call, context: input.context, signal: input.signal }); return call.promise; },
    onReading: (reading) => readings.push(reading),
  });
  engine.enqueue({ kind: 'follow', eventType: 'follow', eventId: 'event-a', user: '@ana', userId: 'uid-a', userKey: 'id:uid-a', question: 'Consulta A', cards: 1 });
  engine.enqueue({ kind: 'follow', eventType: 'follow', eventId: 'event-b', user: '@bia', userId: 'uid-b', userKey: 'id:uid-b', question: 'Consulta B', cards: 2 });
  assert.equal(ai.length, 1);
  assert.equal(ai[0].context.userId, 'uid-a');
  assert.equal(ai[0].context.cardCount, 1);
  now += 51;
  engine.checkWatchdog();
  assert.equal(engine.getState().activeSession.userId, 'uid-b');
  assert.equal(ai.length, 2);
  ai[0].resolve({ fullText: 'respuesta tardía de A', aiStatus: 'generated' });
  ai[1].resolve({ fullText: 'respuesta propia de B', aiStatus: 'generated' });
  await tick();
  await tick();
  assert.equal(readings.length, 1);
  assert.equal(readings[0].userId, 'uid-b');
  assert.equal(readings[0].cards.length, 2);
  assert.match(readings[0].response.fullText, /propia de B/);
  assert.doesNotMatch(readings[0].response.fullText, /tardía de A/);
  assert.equal(engine.getState().sessions.counts.EXPIRED, 1);
  assert.equal(engine.getState().sessions.counts.COMPLETED, 1);
});

test('el límite absoluto de sesión libera el turno aunque el timeout de fase sea mayor', async () => {
  let now = 1000;
  const ai = [];
  const engine = createExperienceEngine({
    cards,
    now: () => now,
    maxSessionMs: 50,
    aiTimeoutMs: 10000,
    interpretReading: (input) => { const call = deferred(); ai.push({ ...call, userId: input.context.userId }); return call.promise; },
  });
  engine.enqueue({ kind: 'follow', eventType: 'follow', eventId: 'event-hard-a', user: '@ana', userId: 'uid-a', userKey: 'id:uid-a', question: 'A', cards: 1 });
  engine.enqueue({ kind: 'follow', eventType: 'follow', eventId: 'event-hard-b', user: '@bia', userId: 'uid-b', userKey: 'id:uid-b', question: 'B', cards: 1 });
  now += 51;
  engine.checkWatchdog();
  assert.equal(engine.getState().activeSession.userId, 'uid-b');
  assert.equal(engine.getState().sessions.counts.EXPIRED, 1);
  ai[0].resolve({ fullText: 'respuesta vieja', aiStatus: 'generated' });
  ai[1].resolve({ fullText: 'respuesta vigente', aiStatus: 'generated' });
  await tick();
  await tick();
  assert.equal(engine.getState().sessions.counts.COMPLETED, 1);
  assert.equal(engine.getState().active, false);
});

test('error de TTS conserva la lectura textual, marca FAILED y libera el turno', async () => {
  const readings = [];
  const speeches = [];
  const engine = createExperienceEngine({
    cards,
    ttsTimeoutMs: 1000,
    actions: { follow: { cards: 1, cooldownSec: 0 } },
    speak: () => { const speech = deferred(); speeches.push(speech); return speech.promise; },
    onReading: (reading) => readings.push(reading),
  });
  const first = engine.handle({ type: 'follow', user: '@uno', userId: '1', userKey: 'id:1' });
  engine.handle({ type: 'follow', user: '@dos', userId: '2', userKey: 'id:2' });
  assert.ok(readings[0].response.fullText);
  speeches[0].resolve({ ok: false, error: 'synthetic-audio-error' });
  await tick();
  assert.equal(engine.getState().activeSession.userId, '2');
  assert.equal(engine.getState().sessions.counts.FAILED, 1);
  assert.equal(engine.getState().queueLength, 0);
  assert.ok(first.sessionId);
  speeches[1].resolve({ ok: true });
  await tick();
  assert.equal(engine.getState().active, false);
});

test('regalos del mismo usuario se consolidan en cola manteniendo giftId, cartas máximas y prioridad', () => {
  const speeches = [];
  const engine = createExperienceEngine({
    cards,
    actions: {},
    speak: () => { const speech = deferred(); speeches.push(speech); return speech.promise; },
  });
  engine.enqueue({ kind: 'follow', user: '@activo', userId: 'uid-active', userKey: 'id:uid-active', cards: 1 });
  engine.handle({ type: 'gift', user: '@pendiente', userId: 'uid-p', userKey: 'id:uid-p', gift: 'Rosita', giftId: 'gift-1' }, { cards: 1, priority: 'medium', cooldownSec: 0 });
  const merged = engine.handle({ type: 'gift', user: '@pendiente', userId: 'uid-p', userKey: 'id:uid-p', gift: 'Rosquilla', giftId: 'gift-2' }, { cards: 2, priority: 'high', cooldownSec: 0 });
  assert.equal(merged.coalesced, true);
  assert.equal(engine.getState().queueLength, 1);
  assert.equal(engine.getState().queue[0].giftId, 'gift-2');
  assert.equal(engine.getState().queue[0].cards, 2);
  assert.equal(engine.getState().queue[0].priority, 'high');
});

test('reconectar no cancela una lectura; desconectar o finalizar el LIVE cancela y libera todas las sesiones', () => {
  const speeches = [];
  const engine = createExperienceEngine({
    cards,
    actions: { follow: { cards: 1, cooldownSec: 0 } },
    speak: () => { const speech = deferred(); speeches.push(speech); return speech.promise; },
  });
  engine.handle({ type: 'follow', user: '@uno', userId: '1', userKey: 'id:1' });
  engine.handle({ type: 'follow', user: '@dos', userId: '2', userKey: 'id:2' });
  engine.handle({ type: 'reconnect' });
  assert.equal(engine.getState().active, true);
  assert.equal(engine.getState().queueLength, 1);
  engine.handle({ type: 'disconnect' });
  assert.equal(engine.getState().active, false);
  assert.equal(engine.getState().queueLength, 0);
  assert.equal(engine.getState().sessions.counts.CANCELLED, 2);
  speeches[0].resolve({ ok: true });
  return tick().then(() => assert.equal(engine.getState().active, false));
});

test('timeout TTS vence por sessionId, libera al usuario actual y activa el siguiente', () => {
  let now = 1000;
  const speeches = [];
  const engine = createExperienceEngine({
    cards,
    now: () => now,
    ttsTimeoutMs: 50,
    queueWaitTimeoutMs: 1000,
    maxSessionMs: 500,
    speak: () => { const speech = deferred(); speeches.push(speech); return speech.promise; },
  });
  const first = engine.enqueue({ kind: 'follow', user: '@uno', userId: '1', userKey: 'id:1', cards: 1 });
  engine.enqueue({ kind: 'follow', user: '@dos', userId: '2', userKey: 'id:2', cards: 1 });
  now += 51;
  engine.checkWatchdog();
  assert.equal(engine.getState().sessions.counts.EXPIRED, 1);
  assert.equal(engine.getState().activeSession.userId, '2');
  speeches[0].resolve({ ok: true });
  return tick().then(() => {
    assert.equal(engine.getState().activeSession.userId, '2');
    speeches[1].resolve({ ok: true });
    return tick();
  }).then(() => assert.equal(engine.getState().active, false));
});

test('reset cancela turnos pendientes y no restaura sesiones como activas', () => {
  const engine = createExperienceEngine({ cards, speak: () => new Promise(() => {}) });
  engine.enqueue({ kind: 'follow', user: '@uno', userId: '1', userKey: 'id:1', cards: 1 });
  engine.enqueue({ kind: 'follow', user: '@dos', userId: '2', userKey: 'id:2', cards: 1 });
  engine.reset();
  const state = engine.getState();
  assert.equal(state.active, false);
  assert.equal(state.queueLength, 0);
  assert.equal(state.sessions.activeCount, 0);
  assert.equal(state.sessions.counts.CANCELLED, 2);
});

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

test('cancelación externa libera el intérprete aunque el proveedor ignore AbortSignal', async () => {
  const controller = new AbortController();
  const interpret = createAiInterpreter({ provider: () => new Promise(() => {}), timeoutMs: 1000 });
  const pending = interpret({ fallback: { fullText: 'respuesta local' } }, { signal: controller.signal });
  controller.abort();
  const result = await Promise.race([pending, wait(100).then(() => null)]);
  assert.ok(result);
  assert.equal(result.aiStatus, 'fallback');
  assert.equal(result.fullText, 'respuesta local');
});

test('el endpoint y el adapter IA reciben contexto útil sin identificadores estables ni campos de cancelación', async () => {
  const originalFetch = global.fetch;
  let sent;
  global.fetch = async (_url, options) => {
    sent = JSON.parse(options.body);
    return { ok: true, json: async () => ({ response: 'Lectura externa segura.' }) };
  };
  try {
    const interpret = createAiInterpreter({ endpoint: 'https://ai.example.test/interpret', timeoutMs: 100 });
    const result = await interpret({
      sessionId: 'session-private-123',
      job: { eventId: 'event-private-456', userId: 'user-private-789', userKey: 'key-private-abc', giftId: 'gift-private-xyz' },
      reading: { cardDetails: [{ name: 'Carta Uno', meaning: 'claridad' }] },
      context: { sessionId: 'session-private-123', userId: 'user-private-789', reason: '¿Qué necesito observar?', cards: [{ name: 'Carta Uno', meaning: 'claridad' }] },
      fallback: { fullText: 'Respuesta base.' },
      signal: new AbortController().signal,
    });
    const serialized = JSON.stringify(sent);
    for (const privateValue of ['session-private-123', 'event-private-456', 'user-private-789', 'key-private-abc', 'gift-private-xyz']) {
      assert.equal(serialized.includes(privateValue), false);
    }
    assert.equal(JSON.stringify(sent).includes('signal'), false);
    assert.equal(sent.input.context.reason, '¿Qué necesito observar?');
    assert.equal(sent.input.context.cards[0].name, 'Carta Uno');
    assert.equal(result.aiStatus, 'generated');
    let adapterInput;
    const adapter = createAiInterpreter({ provider: async (input) => { adapterInput = input; return 'Lectura del adapter.'; }, timeoutMs: 100 });
    await adapter({ sessionId: 'session-private-123', context: { userId: 'user-private-789', eventId: 'event-private-456', reason: 'consulta útil' }, fallback: {} });
    assert.equal(adapterInput.sessionId, undefined);
    assert.equal(adapterInput.context.userId, undefined);
    assert.equal(adapterInput.context.eventId, undefined);
    assert.equal(adapterInput.signal, undefined);
    assert.equal(adapterInput.context.reason, 'consulta útil');
  } finally {
    global.fetch = originalFetch;
  }
});

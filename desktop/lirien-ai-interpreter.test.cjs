'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAiInterpreter, createAiProvider } = require('./lirien-ai-interpreter.cjs');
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

test('Gemini oficial interpreta JSON estructurado sin exponer la API key en el payload', async () => {
  let request;
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'SECRET-KEY-DO-NOT-LEAK', model: 'gemini-test', fetchImpl: async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ fullText: 'Respuesta Gemini.', overlayText: 'Respuesta Gemini.', shortText: 'Respuesta Gemini.', advice: 'Actúa con claridad.' }) }] } }] }) };
  } });
  const result = await createAiInterpreter({ provider, timeoutMs: 100 })({ job: { user: '@ana', question: '¿Qué observo?' }, reading: { cards: [{ name: 'El Origen', centralMeaning: 'raíz' }] }, fallback: { fullText: 'local' } });
  assert.equal(result.aiSource, 'gemini');
  assert.equal(result.aiStatus, 'generated');
  assert.equal(result.fullText, 'Respuesta Gemini.');
  assert.match(request.url, /gemini-test/);
  assert.doesNotMatch(request.url, /SECRET-KEY-DO-NOT-LEAK/);
  assert.equal(request.options.headers['x-goog-api-key'], 'SECRET-KEY-DO-NOT-LEAK');
  assert.doesNotMatch(request.options.body, /SECRET-KEY-DO-NOT-LEAK/);
});

test('fallback marca exactamente fallback y conserva la respuesta local', async () => {
  const result = await createAiInterpreter({ provider: async () => { throw new Error('offline'); }, timeoutMs: 30 })({ fallback: { fullText: 'Respuesta determinista', overlayText: 'Carta local' } });
  assert.equal(result.aiSource, 'fallback');
  assert.equal(result.aiStatus, 'fallback');
  assert.equal(result.fullText, 'Respuesta determinista');
});

test('cada lectura queda aislada por readingId y la IA no puede cambiar cartas ni dominio', async () => {
  const readings = [];
  const interpret = createAiInterpreter({ provider: async () => ({ fullText: 'Texto enriquecido.', overlayText: 'Texto enriquecido.', shortText: 'Texto enriquecido.', advice: 'Consejo.' }), timeoutMs: 100 });
  const engine = createExperienceEngine({ cards: [{ name: 'Carta A', centralMeaning: 'A', baseAdvice: 'Consejo A' }, { name: 'Carta B', centralMeaning: 'B', baseAdvice: 'Consejo B' }], durationMs: 0, interpretReading: interpret, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'follow', user: '@uno', eventId: 'evt-uno' });
  engine.handle({ type: 'follow', user: '@dos', eventId: 'evt-dos' });
  await wait(30);
  assert.equal(readings.length, 2);
  assert.notEqual(readings[0].readingId, readings[1].readingId);
  assert.equal(readings[0].domain, 'oracle');
  assert.equal(readings[0].cards.length, 1);
  assert.ok(readings[0].response.cardSegments.length >= 1);
});

test('pregunta normal usa el intérprete IA sin generar cartas y conserva usuario', async () => {
  const social = [];
  const interpret = createAiInterpreter({ provider: async () => ({ fullText: 'Gemini responde a la pregunta normal.', shortText: 'Gemini responde a la pregunta normal.', advice: 'Observa tus señales.' }), timeoutMs: 100 });
  const engine = createExperienceEngine({ cards, durationMs: 0, interpretQuestion: interpret, onSocialResponse: (response) => social.push(response) });
  engine.handle({ type: 'chat', user: '@pregunta', comment: '¿Cómo está mi empresa según mis redes?', eventId: 'question-1' });
  await wait(20);
  assert.equal(social.length, 1);
  assert.equal(social[0].user, '@pregunta');
  assert.equal(social[0].aiSource, 'gemini');
  assert.match(social[0].text, /Gemini responde/);
});

test('conexión Gemini válida usa GET y valida el nombre del modelo sin filtrar la clave', async () => {
  let request;
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'VALID-SECRET', model: 'gemini-test', fetchImpl: async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ name: 'models/gemini-test', displayName: 'Gemini Test' }) };
  } });
  const result = await createAiInterpreter({ provider, timeoutMs: 500 }).checkConnection();
  assert.equal(result.ok, true);
  assert.equal(result.result.displayName, 'Gemini Test');
  assert.equal(request.options.method, 'GET');
  assert.match(request.url, /models%2Fgemini-test|models\/gemini-test/);
  assert.equal(request.options.headers['x-goog-api-key'], 'VALID-SECRET');
  assert.doesNotMatch(request.url, /VALID-SECRET/);
  assert.doesNotMatch(JSON.stringify(result), /VALID-SECRET/);
});

test('clave Gemini inválida devuelve error HTTP sanitizado', async () => {
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'INVALID-SECRET', fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ error: { message: 'invalid key' } }) }) });
  const result = await createAiInterpreter({ provider, timeoutMs: 500 }).checkConnection();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'AI_HTTP_401');
  assert.doesNotMatch(JSON.stringify(result), /INVALID-SECRET/);
});

test('timeout de conexión no queda esperando indefinidamente', async () => {
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'TIMEOUT-SECRET', fetchImpl: async () => new Promise(() => {}) });
  const started = Date.now();
  const result = await createAiInterpreter({ provider, timeoutMs: 30 }).checkConnection();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'AI_TIMEOUT');
  assert.ok(Date.now() - started < 200);
});

test('respuesta de conexión sin nombre de modelo se rechaza', async () => {
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'EMPTY-SECRET', fetchImpl: async () => ({ ok: true, json: async () => ({}) }) });
  const result = await createAiInterpreter({ provider, timeoutMs: 500 }).checkConnection();
  assert.equal(result.ok, false);
  assert.equal(result.error, 'AI_INVALID_MODEL_RESPONSE');
});

test('respuesta Gemini vacía o JSON inválido conserva fallback exacto', async () => {
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'EMPTY-RESPONSE-SECRET', fetchImpl: async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'no es json válido' }] } }] }) }) });
  const result = await createAiInterpreter({ provider, timeoutMs: 500 })({ fallback: { fullText: 'Respuesta local segura', overlayText: 'Carta local' } });
  assert.equal(result.aiStatus, 'fallback');
  assert.equal(result.aiSource, 'fallback');
  assert.equal(result.fullText, 'Respuesta local segura');
});

test('lista únicamente modelos Gemini compatibles con generateContent', async () => {
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'MODELS-SECRET', fetchImpl: async () => ({ ok: true, json: async () => ({ models: [
    { name: 'models/gemini-supported', displayName: 'Supported', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/embedding-only', displayName: 'Embedding', supportedGenerationMethods: ['embedContent'] },
  ] }) }) });
  const models = await createAiInterpreter({ provider }).listModels();
  assert.deepEqual(models.map((model) => model.name), ['gemini-supported']);
});

test('reintenta errores transitorios y no reintenta autenticación inválida', async () => {
  let attempts = 0;
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'RETRY-SECRET', maxRetries: 2, retryBaseMs: 0, fetchImpl: async () => {
    attempts += 1;
    if (attempts < 3) return { ok: false, status: 503 };
    return { ok: true, json: async () => ({ name: 'models/gemini-test', supportedGenerationMethods: ['generateContent'] }) };
  } });
  const result = await createAiInterpreter({ provider, timeoutMs: 500 }).checkConnection();
  assert.equal(result.ok, true);
  assert.equal(attempts, 3);

  let authAttempts = 0;
  const authProvider = createAiProvider({ providerName: 'gemini', apiKey: 'AUTH-SECRET', maxRetries: 2, retryBaseMs: 0, fetchImpl: async () => { authAttempts += 1; return { ok: false, status: 401 }; } });
  const authResult = await createAiInterpreter({ provider: authProvider, timeoutMs: 500 }).checkConnection();
  assert.equal(authResult.error, 'AI_HTTP_401');
  assert.equal(authAttempts, 1);
});

test('diagnósticos concurrentes comparten una sola petición', async () => {
  let calls = 0;
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'CONCURRENT-SECRET', fetchImpl: async () => { calls += 1; await wait(10); return { ok: true, json: async () => ({ name: 'models/gemini-test', supportedGenerationMethods: ['generateContent'] }) }; } });
  const interpreter = createAiInterpreter({ provider, timeoutMs: 500 });
  const [first, second] = await Promise.all([interpreter.checkConnection(), interpreter.checkConnection()]);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(calls, 1);
});

test('cancelación externa termina la solicitud sin presentar Gemini como generado', async () => {
  const controller = new AbortController();
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'CANCEL-SECRET', fetchImpl: async (_url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => { const error = new Error('aborted'); error.name = 'AbortError'; reject(error); }, { once: true });
  }) });
  const interpreter = createAiInterpreter({ provider, timeoutMs: 500 });
  const pending = interpreter({ signal: controller.signal, fallback: { fullText: 'Respuesta local' } });
  controller.abort();
  const result = await pending;
  assert.equal(result.aiSource, 'fallback');
  assert.equal(result.aiStatus, 'fallback');
});

test('la petición de interpretación envía systemInstruction, contexto estructurado y límite de salida', async () => {
  let request;
  const provider = createAiProvider({ providerName: 'gemini', apiKey: 'CONTRACT-SECRET', model: 'gemini-test', fetchImpl: async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ fullText: 'Texto completo.', overlayText: 'Texto overlay.', shortText: 'Texto corto.', advice: 'Consejo.' }) }] } }] }) };
  } });
  const result = await createAiInterpreter({ provider, timeoutMs: 500 })({ job: { user: '@ana', question: '¿Qué observo?', giftId: 'rose-real' }, reading: { domain: 'oracle', spread: 'una-carta', cards: [{ name: 'El Origen', centralMeaning: 'raíz', position: 'presente', orientation: 'upright' }], warnings: ['No alterar la carta'] }, fallback: { fullText: 'local' } });
  const body = JSON.parse(request.options.body);
  assert.equal(result.aiSource, 'gemini');
  assert.ok(body.systemInstruction.parts[0].text.includes('No inventes'));
  assert.equal(JSON.parse(body.contents[0].parts[0].text).cards[0].position, 'presente');
  assert.equal(body.generationConfig.maxOutputTokens, 700);
});

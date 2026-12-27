'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createGeminiProvider, GEMINI_INTERACTIONS_URL, extractGeminiText, buildGeminiInput } = require('./gemini-provider.cjs');
const { createGeminiCredentialStore } = require('./gemini-credentials.cjs');
const { createAiInterpreter, buildInterpretationPayload } = require('./lirien-ai-interpreter.cjs');
const { createMaraOracleRuntime } = require('./mara-oracle-runtime.cjs');
const { createExperienceEngine } = require('./lirien-experience.cjs');
const { createEventOrchestrator } = require('./event-orchestrator.cjs');
const { normalizeActionRules, reconcileGiftConfig, resolveGiftRule } = require('./action-rules.cjs');
const maraCards = require('../client/src/data/mara-cards.json');

function waitFor(predicate, timeoutMs = 1000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const poll = () => {
      if (predicate()) return resolve();
      if (Date.now() >= deadline) return reject(new Error('La condición no se cumplió a tiempo.'));
      setTimeout(poll, 5);
    };
    poll();
  });
}

test('serializa la estructura real de MARA con carta, posición, orientación y contexto sin objetos convertidos a texto', () => {
  const question = '¿Qué oportunidades estratégicas puedo abrir para mi negocio?';
  const maraReading = createMaraOracleRuntime(maraCards)(question, 2, { orientations: ['reversed', 'upright'] });
  const payload = buildInterpretationPayload({
    job: { question },
    reading: { ...maraReading, cardDetails: maraReading.cards },
  });

  assert.equal(payload.question, question);
  assert.equal(payload.domain, 'business');
  assert.equal(payload.spread, maraReading.spread);
  assert.equal(payload.cards.length, 2);
  assert.equal(payload.cards[0].name, maraReading.cards[0].card.name);
  assert.equal(payload.cards[0].position, maraReading.cards[0].position.label);
  assert.equal(payload.cards[0].positionKey, maraReading.cards[0].position.key);
  assert.equal(payload.cards[0].positionRole, maraReading.cards[0].position.role);
  assert.equal(payload.cards[0].orientation, 'reversed');
  assert.equal(typeof payload.cards[0].meaning, 'string');
  assert.equal(typeof payload.cards[0].advice, 'string');
  assert.equal(JSON.stringify(payload).includes('[object Object]'), false);
});

test('deshabilitar un regalo lo saca del mapa activo sin detener el siguiente regalo habilitado', async () => {
  const enabledRules = normalizeActionRules({
    'gift-alpha': { id: 'gift-alpha', name: 'Regalo A', type: 'gift', giftId: 'gift-a', giftName: 'Regalo A', enabled: true, cards: 1, responseMode: 'brief', priority: 'medium', queueMove: 0, cooldownSec: 0, tts: false },
    'gift-beta': { id: 'gift-beta', name: 'Regalo B', type: 'gift', giftId: 'gift-b', giftName: 'Regalo B', enabled: true, cards: 2, responseMode: 'extended', priority: 'medium', queueMove: 0, cooldownSec: 0, tts: false },
  });
  let giftConfig = reconcileGiftConfig({}, enabledRules);
  const readings = [];
  const engine = createExperienceEngine({
    cards: maraCards,
    actions: enabledRules,
    createAdvancedReading: (question, count) => createMaraOracleRuntime(maraCards)(question, count),
    onReading: (reading) => readings.push(reading),
    getSettings: () => ({ aiTimeoutMs: 500, maxSessionMs: 2000, queueWaitTimeoutMs: 1000, responseMode: 'brief' }),
  });
  const router = createEventOrchestrator();
  let activeRules = enabledRules;
  const dispatchGift = (giftId, eventId) => router.dispatch({
    type: 'gift', source: 'test', eventId, eventIdStable: true,
    user: 'Persona de prueba', userId: 'test-user-1', giftId, gift: `Regalo ${giftId}`,
  }, (event) => engine.handle(event, resolveGiftRule(event.giftId, giftConfig, activeRules)));

  try {
    assert.equal(dispatchGift('gift-a', 'event-a-1').result.queued, true);
    await waitFor(() => readings.some((reading) => String(reading.giftId) === 'gift-a'));

    const disabledRules = normalizeActionRules({
      'gift-alpha': { ...enabledRules['gift-alpha'], enabled: false },
      'gift-beta': enabledRules['gift-beta'],
    });
    giftConfig = reconcileGiftConfig(giftConfig, disabledRules, enabledRules);
    activeRules = disabledRules;
    assert.equal(Object.hasOwn(giftConfig, 'gift-a'), false);
    assert.equal(resolveGiftRule('gift-a', giftConfig, disabledRules), undefined);
    assert.equal(Boolean(resolveGiftRule('gift-b', giftConfig, disabledRules)), true);

    const disabledResult = dispatchGift('gift-a', 'event-a-2').result;
    assert.equal(disabledResult.configured, false);
    const beforeOtherGift = readings.length;
    assert.equal(dispatchGift('gift-b', 'event-b-1').result.queued, true);
    await waitFor(() => readings.length > beforeOtherGift);
    assert.equal(readings.at(-1).giftId, 'gift-b');
    assert.equal(readings.some((reading) => String(reading.giftId) === 'gift-a'), true);
    assert.equal(readings.filter((reading) => String(reading.giftId) === 'gift-a').length, 1);
  } finally {
    engine.reset();
  }
});

test('envía Interactions API con modelo y store:false, y extrae solo texto de model_output', async () => {
  let request;
  const provider = createGeminiProvider({
    apiKey: 'test-only-google-key-not-real',
    model: 'gemini-3.8-flash',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'completed',
          steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Lectura de prueba.' }] }],
        }),
      };
    },
  });
  const response = await provider({
    question: 'Pregunta de prueba', domain: 'business', spread: 'single-focus',
    cards: [{ name: 'El Origen', position: 'Enfoque', orientation: 'upright' }],
  });

  assert.equal(response, 'Lectura de prueba.');
  assert.equal(request.url, GEMINI_INTERACTIONS_URL);
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['x-goog-api-key'], 'test-only-google-key-not-real');
  const body = JSON.parse(request.options.body);
  assert.equal(body.model, 'gemini-3.8-flash');
  assert.equal(body.store, false);
  assert.match(body.input, /El Origen/);
  assert.equal(body.input.includes('userId'), false);
});

test('rechaza output_text de interacciones fallidas/incompletas y limita el prompt a interpretación AGEW MARK', () => {
  assert.equal(extractGeminiText({ status: 'failed', output_text: 'Texto parcial que no debe presentarse.' }), '');
  assert.equal(extractGeminiText({ status: 'incomplete', output_text: 'Texto parcial.' }), '');
  assert.equal(extractGeminiText({ status: 'cancelled', output_text: 'Texto cancelado.' }), '');
  assert.equal(extractGeminiText({ status: 'completed', output_text: '  Respuesta completa.  ' }), 'Respuesta completa.');
  const input = buildGeminiInput({ question: '¿Qué puedo organizar?', cards: [{ name: 'El Origen', meaning: 'inicio' }] });
  assert.match(input, /LIRIEN.*AGEW MARK/);
  assert.match(input, /AGEW NEWS.*ATTIRE AGEW.*Mr Agew Prod/);
  assert.match(input, /interpretación simbólica/);
  assert.doesNotMatch(input, /userId|sessionId|apiKey/);
});

test('regalo configurado por giftId con cero cartas responde sin invocar el runtime de cartas y conserva gratitud tras Gemini', async () => {
  const rules = normalizeActionRules({
    'gift-no-cards': { id: 'gift-no-cards', type: 'gift', giftId: 'real-gift-zero', giftName: 'Apoyo', enabled: true, cards: 0, cooldownSec: 0, tts: true },
  });
  const giftConfig = reconcileGiftConfig({}, rules);
  const resolved = resolveGiftRule('real-gift-zero', giftConfig, rules);
  assert.equal(resolved.cards, 0);
  const readings = [];
  const spoken = [];
  let cardRuntimeCalls = 0;
  const engine = createExperienceEngine({
    cards: maraCards,
    actions: rules,
    durationMs: 0,
    createAdvancedReading: () => { cardRuntimeCalls += 1; throw new Error('no debe seleccionar cartas'); },
    interpretReading: async () => ({ fullText: 'La recomendación es ordenar primero la propuesta de valor.', shortText: 'Ordena la propuesta de valor.', aiStatus: 'generated', aiSource: 'provider' }),
    onReading: (reading) => readings.push(reading),
    speak: (text) => spoken.push(text),
  });
  try {
    const result = engine.handle({ type: 'gift', user: 'Ariadna', userId: 'user-1', eventId: 'evt-1', gift: 'Apoyo', giftId: 'real-gift-zero' }, resolved);
    assert.equal(result.queued, true);
    await waitFor(() => readings.length === 1);
    assert.equal(cardRuntimeCalls, 0);
    assert.deepEqual(readings[0].cards, []);
    assert.equal(readings[0].response.aiStatus, 'generated');
    assert.match(readings[0].response.fullText, /Gracias por enviar este regalo/);
    assert.match(readings[0].response.shortText, /Gracias por enviar este regalo/);
    assert.match(spoken[0], /Gracias por enviar este regalo/);
  } finally {
    engine.reset();
  }
});

test('lista modelos compatibles y valida acceso al modelo sin filtrar la API key en resultados', async () => {
  const requests = [];
  const provider = createGeminiProvider({
    apiKey: 'test-only-google-key-not-real',
    model: 'gemini-3.8-flash',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return {
        ok: true,
        status: 200,
        json: async () => url.endsWith('/models')
          ? { models: [
            { name: 'models/gemini-3.8-flash', displayName: 'Gemini Flash', description: 'Texto', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/embedding-001', displayName: 'Embedding', supportedGenerationMethods: ['embedContent'] },
          ] }
          : { name: 'models/gemini-3.8-flash', displayName: 'Gemini Flash', supportedGenerationMethods: ['generateContent'] },
      };
    },
  });

  const models = await provider.listModels();
  const connection = await provider.checkConnection();
  const status = await provider.status();

  assert.deepEqual(models.map((model) => model.name), ['gemini-3.8-flash']);
  assert.equal(connection.model, 'gemini-3.8-flash');
  assert.equal(connection.displayName, 'Gemini Flash');
  assert.equal(status.configured, true);
  assert.equal(Object.hasOwn(status, 'apiKey'), false);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, `${require('./gemini-provider.cjs').GEMINI_API_BASE_URL}/models`);
  assert.equal(requests[1].url, `${require('./gemini-provider.cjs').GEMINI_API_BASE_URL}/models/gemini-3.8-flash`);
  assert.equal(requests[0].options.headers['x-goog-api-key'], 'test-only-google-key-not-real');

  const nonGenerative = createGeminiProvider({
    apiKey: 'test-only-google-key-not-real',
    model: 'embedding-001',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] }) }),
  });
  await assert.rejects(nonGenerative.checkConnection(), { message: 'GEMINI_MODEL_NOT_GENERATIVE' });
});

test('errores y timeout del proveedor conservan el fallback local MARA', async () => {
  const fallback = { fullText: 'Respuesta local MARA.', shortText: 'Respuesta local.' };
  const failed = createAiInterpreter({ provider: async () => { throw new Error('GEMINI_HTTP_503'); }, timeoutMs: 100 });
  const failedResult = await failed({ fallback, reading: { cards: [] } });
  assert.equal(failedResult.fullText, fallback.fullText);
  assert.equal(failedResult.aiStatus, 'fallback');
  assert.equal(failedResult.aiSource, 'local');

  const timedOut = createAiInterpreter({
    provider: () => new Promise((resolve) => setTimeout(() => resolve('Respuesta tardía.'), 50)),
    timeoutMs: 10,
  });
  const timeoutResult = await timedOut({ fallback, reading: { cards: [] } });
  assert.equal(timeoutResult.fullText, fallback.fullText);
  assert.equal(timeoutResult.aiStatus, 'fallback');
  assert.equal(timeoutResult.aiSource, 'local');
});

test('el almacén delega el cifrado a safeStorage (stub) y persiste ciphertext, no la clave en claro', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lirien-gemini-test-'));
  const secret = 'test-only-google-key-not-real';
  const safeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: (value) => Buffer.from(Buffer.from(value).toString('base64')),
    decryptString: (value) => Buffer.from(value.toString(), 'base64').toString(),
  };
  const app = { getPath: () => directory };
  const credentialPath = path.join(directory, 'gemini-api-key.bin');

  try {
    const store = createGeminiCredentialStore({ app, safeStorage });
    assert.equal(store.initialize({ apiKey: secret }), true);
    assert.equal(store.encryptionAvailable(), true);
    assert.equal(store.save(secret), true);
    assert.equal(store.getApiKey(), secret);
    const persisted = fs.readFileSync(credentialPath);
    assert.equal(persisted.includes(Buffer.from(secret)), false);
    if (process.platform !== 'win32') assert.equal(fs.statSync(credentialPath).mode & 0o777, 0o600);

    const reloadedStore = createGeminiCredentialStore({ app, safeStorage });
    assert.equal(reloadedStore.initialize(), true);
    assert.equal(reloadedStore.getApiKey(), secret);
    assert.equal(reloadedStore.clear(), true);
    assert.equal(fs.existsSync(credentialPath), false);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

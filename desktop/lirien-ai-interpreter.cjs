'use strict';

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MODEL = 'gemini-2.0-flash';
const MAX_TEXT_LENGTH = 420;
const GEMINI_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    fullText: { type: 'string' },
    overlayText: { type: 'string' },
    shortText: { type: 'string' },
    advice: { type: 'string' },
  },
  required: ['fullText', 'overlayText', 'shortText', 'advice'],
};

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
}

function firstSentence(value) {
  const text = cleanText(value);
  return (text.split(/(?<=[.!?])\s+/)[0] || text).slice(0, MAX_TEXT_LENGTH);
}

function parseJson(value) {
  if (value && typeof value === 'object') return value;
  const text = String(value || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try { return JSON.parse(text); } catch { return undefined; }
}

function extractGeminiText(payload) {
  return payload?.candidates?.[0]?.content?.parts?.map((part) => part?.text || '').join('') || '';
}

function buildPrompt(input) {
  const job = input.job || {};
  const reading = input.reading || {};
  const cards = Array.isArray(reading.cards) ? reading.cards.map((card) => ({ name: card.name, meaning: card.centralMeaning || card.baseAdvice })).slice(0, 3) : [];
  return [
    'Eres LIRIEN: amable, empática, colaboradora y clara. Responde en español latinoamericano.',
    'Mejora únicamente la redacción de esta lectura. No cambies usuario, cartas, cantidad, prioridad, giftId, reglas ni eventos.',
    'Devuelve exclusivamente JSON válido con title, fullText, overlayText, shortText y advice.',
    JSON.stringify({ domain: reading.domain || job.domain || 'oracle', user: job.user, question: job.question, gift: job.gift, cards }),
  ].join('\n');
}

function createGeminiProvider(options = {}) {
  const apiKey = String(options.apiKey || '').trim();
  const model = String(options.model || DEFAULT_MODEL).trim();
  const timeoutMs = Math.max(250, Number(options.timeoutMs || DEFAULT_TIMEOUT_MS));
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  return {
    name: 'gemini',
    status: () => ({ provider: 'gemini', configured: Boolean(apiKey), model, secure: true }),
    async checkConnection() {
      if (!apiKey || typeof fetchImpl !== 'function') throw new Error('AI_NOT_CONFIGURED');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}?key=${encodeURIComponent(apiKey)}`, { method: 'GET', signal: controller.signal });
        if (!response.ok) throw new Error(`AI_HTTP_${response.status}`);
        const payload = await response.json();
        if (!payload?.name) throw new Error('AI_INVALID_MODEL_RESPONSE');
        return { model: payload.name, displayName: payload.displayName || model };
      } finally { clearTimeout(timer); }
    },
    async interpret(input = {}) {
      if (!apiKey || typeof fetchImpl !== 'function') throw new Error('AI_NOT_CONFIGURED');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: buildPrompt(input) }] }], generationConfig: { responseMimeType: 'application/json', responseSchema: GEMINI_SCHEMA, temperature: 0.45 } }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`AI_HTTP_${response.status}`);
        const parsed = parseJson(extractGeminiText(await response.json()));
        if (!parsed?.fullText) throw new Error('AI_INVALID_JSON');
        return parsed;
      } finally { clearTimeout(timer); }
    },
  };
}

function createAiProvider(options = {}) {
  if (typeof options.provider === 'object' && typeof options.provider.interpret === 'function') return options.provider;
  if (typeof options.provider === 'function') return { name: 'injected', status: () => ({ provider: 'injected', configured: true, secure: true }), interpret: options.provider };
  if (String(options.providerName || options.provider || 'gemini') === 'gemini') return createGeminiProvider(options);
  if (options.endpoint) {
    return { name: 'endpoint', status: () => ({ provider: 'endpoint', configured: Boolean(options.endpoint), secure: false }), interpret: async (input) => {
      const response = await fetch(options.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: options.model || DEFAULT_MODEL, input }) });
      if (!response.ok) throw new Error(`AI_HTTP_${response.status}`);
      return (await response.json())?.response;
    } };
  }
  return { name: 'disabled', status: () => ({ provider: 'none', configured: false, secure: true }), checkConnection: async () => { throw new Error('AI_NOT_CONFIGURED'); }, interpret: async () => { throw new Error('AI_NOT_CONFIGURED'); } };
}

function createAiInterpreter(options = {}) {
  const provider = createAiProvider(options);
  const timeoutMs = Math.max(25, Number(options.timeoutMs || DEFAULT_TIMEOUT_MS));
  return Object.assign(async function interpret(input = {}) {
    const fallback = input.fallback || {};
    const startedAt = Date.now();
    try {
      const raw = await Promise.race([Promise.resolve(provider.interpret(input)), new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs))]);
      const value = typeof raw === 'string' ? parseJson(raw) || { fullText: raw } : (raw || {});
      const fullText = cleanText(value.fullText || value.text || value.output_text);
      if (!fullText) throw new Error('AI_EMPTY');
      return { ...fallback, ...value, fullText, overlayText: cleanText(value.overlayText || fullText), shortText: cleanText(value.shortText || firstSentence(fullText)), advice: cleanText(value.advice || fullText), aiStatus: 'generated', aiSource: 'gemini', aiLatencyMs: Date.now() - startedAt };
    } catch {
      return { ...fallback, aiStatus: 'fallback', aiSource: 'fallback', aiLatencyMs: Date.now() - startedAt };
    }
  }, { provider, getStatus: () => provider.status(), checkConnection: async () => {
    const startedAt = Date.now();
    try { const result = await Promise.race([Promise.resolve(typeof provider.checkConnection === 'function' ? provider.checkConnection() : Promise.reject(new Error('AI_CONNECTION_UNSUPPORTED'))), new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs))]); return { ok: true, latencyMs: Date.now() - startedAt, result, status: provider.status() }; }
    catch (error) { return { ok: false, latencyMs: Date.now() - startedAt, error: error?.message === 'AI_NOT_CONFIGURED' ? 'AI_NOT_CONFIGURED' : String(error?.message || 'AI_CONNECTION_FAILED').replace(/[^A-Z0-9_ -]/gi, ''), status: provider.status() }; }
  } });
}

module.exports = { createAiProvider, createAiInterpreter, createGeminiProvider, cleanText, GEMINI_SCHEMA };

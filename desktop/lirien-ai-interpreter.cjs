'use strict';

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MODEL = 'gemini-2.0-flash';
const MAX_TEXT_LENGTH = 420;
const MAX_OUTPUT_TOKENS = 700;
const MAX_RETRIES = 2;
const TRANSIENT_STATUS = new Set([429, 500, 502, 503, 504]);
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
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
  const cards = Array.isArray(reading.cards) ? reading.cards.map((card, index) => ({
    index: index + 1,
    name: card.name,
    meaning: card.centralMeaning || card.baseAdvice,
    position: card.position,
    orientation: card.orientation,
    warning: card.warning,
  })).slice(0, 3) : [];
  return JSON.stringify({
    domain: reading.domain || job.domain || 'oracle',
    user: job.user,
    question: job.question || job.comment,
    gift: job.gift,
    giftId: job.giftId,
    cards,
    cardCount: cards.length,
    spread: reading.spread,
    context: reading.context,
    warnings: reading.warnings,
  });
}

function systemInstruction() {
  return [
    'Eres LIRIEN: amable, empática, colaboradora y clara. Responde en español latinoamericano.',
    'Interpreta exclusivamente los datos recibidos y redacta una respuesta coherente para overlay y TTS.',
    'No inventes, cambies, agregues ni elimines cartas. No alteres usuario, cantidad, prioridad, giftId, reglas, cola ni eventos.',
    'Devuelve exclusivamente JSON válido con title, fullText, overlayText, shortText y advice.',
  ].join('\n');
}

function safeError(error) {
  if (error?.name === 'AbortError') return 'AI_CANCELLED';
  return String(error?.message || 'AI_CONNECTION_FAILED').replace(/[^A-Z0-9_ -]/gi, '').slice(0, 80);
}

function createGeminiProvider(options = {}) {
  const apiKey = String(options.apiKey || '').trim();
  const model = String(options.model || DEFAULT_MODEL).trim();
  const timeoutMs = Math.max(250, Number(options.timeoutMs || DEFAULT_TIMEOUT_MS));
  const maxRetries = Math.max(0, Math.min(MAX_RETRIES, Number(options.maxRetries ?? MAX_RETRIES)));
  const retryBaseMs = Math.max(0, Number(options.retryBaseMs ?? 120));
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  let activeController;

  async function request(path, init = {}, requestOptions = {}) {
    if (!apiKey || typeof fetchImpl !== 'function') throw new Error('AI_NOT_CONFIGURED');
    const externalSignal = requestOptions.signal;
    let attempt = 0;
    while (true) {
      const controller = new AbortController();
      activeController = controller;
      const onExternalAbort = () => controller.abort();
      if (externalSignal) {
        if (externalSignal.aborted) controller.abort();
        else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(`${GEMINI_BASE_URL}${path}`, { ...init, signal: controller.signal });
        if (!response.ok) {
          const error = new Error(`AI_HTTP_${response.status}`);
          error.status = response.status;
          throw error;
        }
        return response;
      } catch (error) {
        if (error?.name === 'AbortError') throw new Error(externalSignal?.aborted ? 'AI_CANCELLED' : 'AI_TIMEOUT');
        if (attempt >= maxRetries || !TRANSIENT_STATUS.has(Number(error?.status))) throw error;
        await new Promise((resolve) => setTimeout(resolve, retryBaseMs * (2 ** attempt)));
        attempt += 1;
      } finally {
        clearTimeout(timer);
        if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
        if (activeController === controller) activeController = undefined;
      }
    }
  }

  return {
    name: 'gemini',
    status: () => ({ provider: 'gemini', configured: Boolean(apiKey), model, secure: true }),
    cancel() { activeController?.abort(); },
    async listModels(requestOptions = {}) {
      const response = await request('/models', { method: 'GET', headers: { 'x-goog-api-key': apiKey } }, requestOptions);
      const payload = await response.json();
      if (!Array.isArray(payload?.models)) throw new Error('AI_INVALID_MODELS_RESPONSE');
      return payload.models.filter((item) => Array.isArray(item.supportedGenerationMethods) && item.supportedGenerationMethods.includes('generateContent')).map((item) => ({
        name: String(item.name || '').replace(/^models\//, ''),
        displayName: String(item.displayName || item.name || ''),
        description: String(item.description || ''),
      })).filter((item) => item.name);
    },
    async checkConnection(requestOptions = {}) {
      const response = await request(`/models/${encodeURIComponent(model)}`, { method: 'GET', headers: { 'x-goog-api-key': apiKey } }, requestOptions);
      const payload = await response.json();
      if (!payload?.name) throw new Error('AI_INVALID_MODEL_RESPONSE');
      if (Array.isArray(payload.supportedGenerationMethods) && !payload.supportedGenerationMethods.includes('generateContent')) throw new Error('AI_MODEL_UNSUPPORTED');
      return { model: payload.name, displayName: payload.displayName || model, supportedGenerationMethods: payload.supportedGenerationMethods || [] };
    },
    async interpret(input = {}, requestOptions = {}) {
      const response = await request(`/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction() }] },
          contents: [{ role: 'user', parts: [{ text: buildPrompt(input) }] }],
          generationConfig: { responseMimeType: 'application/json', responseSchema: GEMINI_SCHEMA, temperature: 0.45, maxOutputTokens: MAX_OUTPUT_TOKENS },
        }),
      }, requestOptions);
      const parsed = parseJson(extractGeminiText(await response.json()));
      if (!parsed?.fullText || !parsed?.overlayText || !parsed?.shortText || !parsed?.advice) throw new Error('AI_INVALID_JSON');
      return parsed;
    },
  };
}

function createAiProvider(options = {}) {
  if (typeof options.provider === 'object' && typeof options.provider.interpret === 'function') return options.provider;
  if (typeof options.provider === 'function') return { name: 'injected', status: () => ({ provider: 'injected', configured: true, secure: true }), interpret: options.provider };
  if (String(options.providerName || options.provider || 'gemini') === 'gemini') return createGeminiProvider(options);
  return { name: 'disabled', status: () => ({ provider: 'none', configured: false, secure: true }), checkConnection: async () => { throw new Error('AI_NOT_CONFIGURED'); }, interpret: async () => { throw new Error('AI_NOT_CONFIGURED'); } };
}

function createAiInterpreter(options = {}) {
  const provider = createAiProvider(options);
  const timeoutMs = Math.max(25, Number(options.timeoutMs || DEFAULT_TIMEOUT_MS));
  let connectionFlight;
  let modelsFlight;
  const interpreter = async function interpret(input = {}) {
    const fallback = input.fallback || {};
    const startedAt = Date.now();
    try {
      const raw = await Promise.race([Promise.resolve(provider.interpret(input, { signal: input.signal })), new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs))]);
      const value = typeof raw === 'string' ? parseJson(raw) || { fullText: raw } : (raw || {});
      const fullText = cleanText(value.fullText || value.text || value.output_text);
      if (!fullText) throw new Error('AI_EMPTY');
      return { ...fallback, ...value, fullText, overlayText: cleanText(value.overlayText || fullText), shortText: cleanText(value.shortText || firstSentence(fullText)), advice: cleanText(value.advice || fullText), aiStatus: 'generated', aiSource: 'gemini', aiLatencyMs: Date.now() - startedAt };
    } catch {
      return { ...fallback, aiStatus: 'fallback', aiSource: 'fallback', aiLatencyMs: Date.now() - startedAt };
    }
  };
  return Object.assign(interpreter, {
    provider,
    getStatus: () => provider.status(),
    cancel: () => provider.cancel?.(),
    listModels: async () => {
      if (!modelsFlight) modelsFlight = Promise.resolve(typeof provider.listModels === 'function' ? provider.listModels() : Promise.reject(new Error('AI_MODELS_UNSUPPORTED'))).finally(() => { modelsFlight = undefined; });
      return modelsFlight;
    },
    checkConnection: async () => {
      if (!connectionFlight) {
        const startedAt = Date.now();
        connectionFlight = (async () => {
          try {
            const result = await Promise.race([Promise.resolve(typeof provider.checkConnection === 'function' ? provider.checkConnection() : Promise.reject(new Error('AI_CONNECTION_UNSUPPORTED'))), new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs))]);
            return { ok: true, latencyMs: Date.now() - startedAt, result, status: provider.status() };
          } catch (error) {
            return { ok: false, latencyMs: Date.now() - startedAt, error: safeError(error), status: provider.status() };
          } finally { connectionFlight = undefined; }
        })();
      }
      return connectionFlight;
    },
  });
}

module.exports = { createAiProvider, createAiInterpreter, createGeminiProvider, cleanText, GEMINI_SCHEMA, MAX_OUTPUT_TOKENS };

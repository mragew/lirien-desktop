'use strict';

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const MODEL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;

function buildGeminiInput(payload = {}) {
  return [
    'Eres el intérprete textual de LIRIEN y MARA. Interpreta únicamente el contexto y las cartas recibidas.',
    'No inventes ni sustituyas cartas, posiciones u orientaciones. No cambies reglas, acciones, cantidades, identidad, prioridad ni cola.',
    'Responde en español claro, natural, cálido y conciso. Devuelve solo la interpretación para la persona.',
    JSON.stringify({
      question: String(payload.question || ''),
      domain: String(payload.domain || ''),
      spread: String(payload.spread || ''),
      cards: Array.isArray(payload.cards) ? payload.cards.slice(0, 3) : [],
    }),
  ].join('\n');
}

function extractGeminiText(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return '';
  if (typeof payload.output_text === 'string') return payload.output_text.trim();
  if (payload.status && payload.status !== 'completed') return '';
  const steps = Array.isArray(payload.steps) ? payload.steps : [];
  return steps
    .filter((step) => step?.type === 'model_output' && Array.isArray(step.content))
    .flatMap((step) => step.content)
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text.trim())
    .filter(Boolean)
    .join('\n');
}

function createGeminiProvider(options = {}) {
  const getApiKey = typeof options.getApiKey === 'function' ? options.getApiKey : () => options.apiKey;
  const getModel = typeof options.getModel === 'function'
    ? options.getModel
    : () => options.model || process.env.LIRIEN_GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const fetchImpl = typeof options.fetchImpl === 'function' ? options.fetchImpl : globalThis.fetch;

  return async function requestGemini(payload, callOptions = {}) {
    const apiKey = String((await getApiKey()) || '').trim();
    if (!apiKey) return undefined;
    if (typeof fetchImpl !== 'function') throw new Error('GEMINI_FETCH_UNAVAILABLE');

    const model = String((await getModel()) || DEFAULT_GEMINI_MODEL).trim();
    if (!MODEL_ID_PATTERN.test(model)) throw new Error('GEMINI_MODEL_INVALID');
    const response = await fetchImpl(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({ model, input: buildGeminiInput(payload), store: false }),
      signal: callOptions.signal,
    });
    if (!response?.ok) throw new Error(`GEMINI_HTTP_${Number(response?.status) || 0}`);
    const responsePayload = await response.json();
    return extractGeminiText(responsePayload);
  };
}

module.exports = { GEMINI_INTERACTIONS_URL, DEFAULT_GEMINI_MODEL, buildGeminiInput, extractGeminiText, createGeminiProvider };

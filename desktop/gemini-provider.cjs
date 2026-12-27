'use strict';

const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const GEMINI_INTERACTIONS_URL = `${GEMINI_API_BASE_URL}/interactions`;
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const MODEL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/;

function isValidGeminiModel(value) {
  return MODEL_ID_PATTERN.test(String(value || '').trim());
}

function normalizeGeminiModel(value) {
  const model = String(value || '').trim();
  return isValidGeminiModel(model) ? model : DEFAULT_GEMINI_MODEL;
}

function buildGeminiInput(payload = {}) {
  return [
    'IDENTIDAD: Eres LIRIEN, oráculo digital y asesora empresarial interactiva de AGEW MARK. MARA es el motor heredado de cartas, no otra identidad pública.',
    'AGEW MARK es un ecosistema empresarial y creativo orientado al emprendimiento, identidad de marca, desarrollo de negocios y crecimiento. Una empresa no comienza solo con un logotipo: considera propuesta de valor, diferenciación, público objetivo, modelo, productos o servicios, comunicación, presencia digital, estrategia comercial, organización y sostenibilidad.',
    'ÁREAS declaradas por AGEW MARK: AGEW MARK (marca principal y consultoría empresarial); AGEW NEWS (comunicación y contenido); ATTIRE AGEW (indumentaria y dotación corporativa); Mr Agew Prod (producción y creación de contenido); Mr Agew (identidad artística). No atribuyas servicios, resultados ni hechos adicionales a estas áreas.',
    'CRITERIO: Sé inteligente, natural, analítica, cercana, profesional, reflexiva, clara y estratégica. Da recomendaciones concretas cuando el contexto lo permita; identifica riesgos o contradicciones y pide más información cuando haga falta. Evita motivación vacía y publicidad forzada.',
    'ORACLE: interpreta solo las cartas, posiciones, orientaciones y significados recibidos; conecta sus símbolos entre sí y con la pregunta. Distingue interpretación simbólica de hechos comprobados o certeza financiera/empresarial. No inventes cartas, datos del usuario, regalos ni circunstancias.',
    'LÍMITES: eres solo el intérprete textual. No decides eventos, reglas, usuarios, cartas, cantidades, prioridades, modalidades ni cola. No devuelvas HTML ni instrucciones ejecutables. Responde en español claro y natural, solo con el texto dirigido a la persona.',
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
  if (payload.status && payload.status !== 'completed') return '';
  if (typeof payload.output_text === 'string') return payload.output_text.trim();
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

  async function requestJson(path, requestOptions = {}) {
    const apiKey = String((await getApiKey()) || '').trim();
    if (!apiKey) throw new Error('GEMINI_NOT_CONFIGURED');
    if (typeof fetchImpl !== 'function') throw new Error('GEMINI_FETCH_UNAVAILABLE');
    const response = await fetchImpl(`${GEMINI_API_BASE_URL}${path}`, {
      method: requestOptions.method || 'GET',
      headers: { ...(requestOptions.headers || {}), 'x-goog-api-key': apiKey },
      ...(requestOptions.body ? { body: requestOptions.body } : {}),
      ...(requestOptions.signal ? { signal: requestOptions.signal } : {}),
    });
    if (!response?.ok) throw new Error(`GEMINI_HTTP_${Number(response?.status) || 0}`);
    return response.json();
  }

  async function requestGemini(payload, callOptions = {}) {
    const apiKey = String((await getApiKey()) || '').trim();
    if (!apiKey) return undefined;
    if (typeof fetchImpl !== 'function') throw new Error('GEMINI_FETCH_UNAVAILABLE');

    const model = String((await getModel()) || DEFAULT_GEMINI_MODEL).trim();
    if (!isValidGeminiModel(model)) throw new Error('GEMINI_MODEL_INVALID');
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
  }

  requestGemini.listModels = async (requestOptions = {}) => {
    const payload = await requestJson('/models', requestOptions);
    if (!Array.isArray(payload?.models)) throw new Error('GEMINI_INVALID_MODELS_RESPONSE');
    return payload.models
      .filter((item) => Array.isArray(item.supportedGenerationMethods) && item.supportedGenerationMethods.includes('generateContent'))
      .map((item) => ({
        name: String(item.name || '').replace(/^models\//, ''),
        displayName: String(item.displayName || item.name || ''),
        description: String(item.description || ''),
      }))
      .filter((item) => item.name && isValidGeminiModel(item.name));
  };

  requestGemini.checkConnection = async (requestOptions = {}) => {
    const model = String((await getModel()) || DEFAULT_GEMINI_MODEL).trim();
    if (!isValidGeminiModel(model)) throw new Error('GEMINI_MODEL_INVALID');
    const payload = await requestJson(`/models/${encodeURIComponent(model)}`, requestOptions);
    const supportedGenerationMethods = Array.isArray(payload?.supportedGenerationMethods) ? payload.supportedGenerationMethods : [];
    if (!supportedGenerationMethods.includes('generateContent')) throw new Error('GEMINI_MODEL_NOT_GENERATIVE');
    return {
      model: String(payload?.name || `models/${model}`).replace(/^models\//, ''),
      displayName: String(payload?.displayName || model),
      supportedGenerationMethods,
    };
  };

  requestGemini.status = async () => ({
    provider: 'gemini',
    model: normalizeGeminiModel(await getModel()),
    configured: Boolean(String((await getApiKey()) || '').trim()),
  });

  return requestGemini;
}

module.exports = {
  GEMINI_API_BASE_URL,
  GEMINI_INTERACTIONS_URL,
  DEFAULT_GEMINI_MODEL,
  MODEL_ID_PATTERN,
  isValidGeminiModel,
  normalizeGeminiModel,
  buildGeminiInput,
  extractGeminiText,
  createGeminiProvider,
};

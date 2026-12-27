'use strict';

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_TEXT_LENGTH = 420;

function cleanText(value) {
  return String(value || '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function firstText(...values) {
  for (const value of values) {
    const text = cleanText(value);
    if (text) return text;
  }
  return '';
}

function buildInterpretationPayload(input = {}) {
  const context = isRecord(input.context) ? input.context : {};
  const job = isRecord(input.job) ? input.job : {};
  const reading = isRecord(input.reading) ? input.reading : {};
  const question = firstText(context.reason, job.question, reading.question, input.question);
  const rawCards = Array.isArray(reading.cardDetails)
    ? reading.cardDetails
    : Array.isArray(context.cards)
      ? context.cards
      : Array.isArray(reading.cards)
        ? reading.cards
        : [];
  const cards = rawCards.slice(0, 3).map((card) => {
    if (typeof card === 'string') {
      const name = cleanText(card);
      return name ? { name } : undefined;
    }
    if (!isRecord(card)) return undefined;
    const allowed = {
      name: firstText(card.name, card.title),
      position: firstText(card.position, card.label),
      meaning: firstText(card.meaning, card.centralMeaning),
      advice: firstText(card.advice, card.baseAdvice),
    };
    return Object.fromEntries(Object.entries(allowed).filter(([, value]) => value));
  }).filter(Boolean);
  return { question, cards };
}

function createAiInterpreter(options = {}) {
  const provider = typeof options.provider === 'function' ? options.provider : undefined;
  const endpoint = String(options.endpoint || process.env.LIRIEN_AI_ENDPOINT || '').trim();
  const apiKey = String(options.apiKey || process.env.LIRIEN_AI_API_KEY || '').trim();
  const model = String(options.model || process.env.LIRIEN_AI_MODEL || 'gpt-4o-mini').trim();
  const getTimeoutMs = typeof options.getTimeoutMs === 'function' ? options.getTimeoutMs : undefined;
  const configuredTimeout = Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS;

  function timeoutValue() {
    const configured = getTimeoutMs ? Number(getTimeoutMs()) : configuredTimeout;
    return Math.max(25, Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TIMEOUT_MS);
  }

  async function requestRemote(payloadInput, signal) {
    if (!endpoint || typeof fetch !== 'function') return undefined;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify({ model, input: payloadInput }),
      signal,
    });
    if (!response.ok) throw new Error(`AI_HTTP_${response.status}`);
    const payload = await response.json();
    return payload?.response || payload?.text || payload?.output_text || payload?.choices?.[0]?.message?.content;
  }

  return async function interpret(input = {}, callOptions = {}) {
    const fallback = input.fallback || {};
    const externalSignal = callOptions.signal || input.signal;
    if (externalSignal?.aborted) return { ...fallback, aiStatus: 'fallback', aiSource: 'local' };
    const controller = new AbortController();
    let rejectCancellation;
    const cancellation = new Promise((_, reject) => { rejectCancellation = reject; });
    const abortFromCaller = () => {
      controller.abort(externalSignal?.reason || 'session-cancelled');
      rejectCancellation(new Error('AI_CANCELLED'));
    };
    externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
    const timeoutMs = timeoutValue();
    let timer;
    try {
      const interpretation = buildInterpretationPayload(input);
      const operation = provider
        ? Promise.resolve(provider(interpretation, { signal: controller.signal }))
        : requestRemote(interpretation, controller.signal);
      const raw = await Promise.race([
        operation,
        cancellation,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            controller.abort('ai-timeout');
            reject(new Error('AI_TIMEOUT'));
          }, timeoutMs);
          timer.unref?.();
        }),
      ]);
      const text = cleanText(typeof raw === 'string' ? raw : raw?.text || raw?.fullText);
      if (!text) return { ...fallback, aiStatus: 'fallback', aiSource: 'local' };
      return {
        ...fallback,
        fullText: text,
        overlayText: text,
        shortText: text.split(/(?<=[.!?])\s+/)[0].slice(0, MAX_TEXT_LENGTH),
        advice: text,
        aiStatus: 'generated',
        aiSource: provider ? 'provider' : 'endpoint',
      };
    } catch {
      return { ...fallback, aiStatus: 'fallback', aiSource: 'local' };
    } finally {
      if (timer) clearTimeout(timer);
      externalSignal?.removeEventListener('abort', abortFromCaller);
    }
  };
}

module.exports = { createAiInterpreter, cleanText, buildInterpretationPayload };

'use strict';

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_TEXT_LENGTH = 420;
const REMOTE_PRIVATE_KEYS = new Set(['signal', 'sessionid', 'userid', 'userkey', 'eventid', 'eventids', 'giftid', 'roomid', 'token', 'accesstoken', 'refreshtoken', 'apikey', 'authorization', 'secret', 'credential', 'credentials', 'clientsecret']);

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
}

function stripRemotePrivateFields(value) {
  if (Array.isArray(value)) return value.map(stripRemotePrivateFields);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !REMOTE_PRIVATE_KEYS.has(key.replace(/[_-]/g, '').toLocaleLowerCase('en')))
    .map(([key, item]) => [key, stripRemotePrivateFields(item)]));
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

  async function requestRemote(input, signal) {
    if (!endpoint || typeof fetch !== 'function') return undefined;
    const safeInput = stripRemotePrivateFields(input);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify({ model, input: safeInput }),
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
      const remoteInput = stripRemotePrivateFields({ ...input, signal: controller.signal });
      const operation = provider
        ? Promise.resolve(provider(remoteInput, { signal: controller.signal }))
        : requestRemote(remoteInput, controller.signal);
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

module.exports = { createAiInterpreter, cleanText };

'use strict';

const DEFAULT_TIMEOUT_MS = 1800;
const MAX_TEXT_LENGTH = 420;

function cleanText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
}

function createAiInterpreter(options = {}) {
  const provider = typeof options.provider === 'function' ? options.provider : undefined;
  const endpoint = String(options.endpoint || process.env.LIRIEN_AI_ENDPOINT || '').trim();
  const apiKey = String(options.apiKey || process.env.LIRIEN_AI_API_KEY || '').trim();
  const model = String(options.model || process.env.LIRIEN_AI_MODEL || 'gpt-4o-mini').trim();
  const timeoutMs = Math.max(25, Number(options.timeoutMs || DEFAULT_TIMEOUT_MS));

  async function requestRemote(input) {
    if (!endpoint || typeof fetch !== 'function') return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
        body: JSON.stringify({ model, input }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`AI_HTTP_${response.status}`);
      const payload = await response.json();
      return payload?.response || payload?.text || payload?.output_text || payload?.choices?.[0]?.message?.content;
    } finally {
      clearTimeout(timer);
    }
  }

  return async function interpret(input = {}) {
    const fallback = input.fallback || {};
    try {
      const raw = provider ? await Promise.race([
        Promise.resolve(provider(input)),
        new Promise((_, reject) => setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs)),
      ]) : await requestRemote(input);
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
    }
  };
}

module.exports = { createAiInterpreter, cleanText };

'use strict';

const ACTION_TYPES = new Set(['follow', 'community', 'member', 'likeThreshold', 'gift', 'chat', 'share', 'viewer']);
const RESPONSE_MODES = new Set(['brief', 'extended', 'deep']);

const defaultActionRules = {
  follow: { id: 'follow', name: 'Seguir', type: 'follow', enabled: true, cards: 1, responseMode: 'brief', questionMode: 'base', queueMove: 0, cooldownSec: 30, animation: 'violet', tts: true, immediate: false, threshold: 1 },
  community: { id: 'community', name: 'Unión a la Comunidad', type: 'community', enabled: true, cards: 1, responseMode: 'brief', questionMode: 'base', queueMove: 0, cooldownSec: 30, animation: 'violet', tts: true, immediate: false, threshold: 1 },
  member: { id: 'member', name: 'Quiéreme / Fan Club', type: 'member', enabled: true, cards: 2, responseMode: 'extended', questionMode: 'base', queueMove: 0, cooldownSec: 30, animation: 'heart', tts: true, immediate: false, threshold: 1 },
  taps2000: { id: 'taps2000', name: 'Cada 2.000 tap tap', type: 'likeThreshold', enabled: true, cards: 1, responseMode: 'brief', questionMode: 'random', queueMove: 0, cooldownSec: 4, animation: 'scan', tts: true, immediate: false, threshold: 2000 },
};

function normalizeAction(rule = {}, fallback = {}) {
  const type = ACTION_TYPES.has(String(rule.type || fallback.type)) ? String(rule.type || fallback.type) : 'gift';
  const responseMode = RESPONSE_MODES.has(String(rule.responseMode || fallback.responseMode)) ? String(rule.responseMode || fallback.responseMode) : 'brief';
  return {
    id: String(rule.id || fallback.id || `${type}-${Date.now()}`),
    name: String(rule.name || fallback.name || 'Nueva acción'),
    type,
    enabled: rule.enabled !== false,
    giftId: rule.giftId == null ? (fallback.giftId == null ? undefined : String(fallback.giftId)) : String(rule.giftId),
    giftName: rule.giftName == null ? (fallback.giftName == null ? undefined : String(fallback.giftName)) : String(rule.giftName),
    cards: Math.max(0, Math.min(3, Number(rule.cards ?? fallback.cards ?? 1) || 0)),
    responseMode,
    questionMode: rule.questionMode === 'random' ? 'random' : 'base',
    queueMove: Number(rule.queueMove ?? fallback.queueMove ?? 0) || 0,
    cooldownSec: Math.max(0, Math.min(3600, Number(rule.cooldownSec ?? fallback.cooldownSec ?? 4) || 0)),
    animation: String(rule.animation || fallback.animation || 'violet'),
    tts: rule.tts !== false,
    immediate: Boolean(rule.immediate ?? fallback.immediate),
    threshold: Math.max(1, Number(rule.threshold ?? fallback.threshold ?? 1) || 1),
  };
}

function normalizeActionRules(input = {}) {
  const source = Array.isArray(input) ? Object.fromEntries(input.map((rule) => [rule.id, rule])) : input;
  const result = {};
  for (const [id, fallback] of Object.entries(defaultActionRules)) result[id] = normalizeAction(source[id], fallback);
  for (const [id, rule] of Object.entries(source || {})) if (!result[id]) result[id] = normalizeAction(rule, { id: String(id) });
  return result;
}

function giftRulesById(rules) {
  return Object.fromEntries(Object.values(normalizeActionRules(rules)).filter((rule) => rule.type === 'gift' && rule.giftId && rule.enabled && rule.cards > 0).map((rule) => [rule.giftId, rule]));
}

module.exports = { ACTION_TYPES, RESPONSE_MODES, defaultActionRules, normalizeAction, normalizeActionRules, giftRulesById };

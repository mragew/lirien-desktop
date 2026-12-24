'use strict';

const { randomUUID } = require('node:crypto');

const SESSION_STATES = Object.freeze(['RECEIVED', 'VALIDATED', 'WAITING', 'ACTIVE', 'PROCESSING', 'SPEAKING', 'COMPLETED', 'EXPIRED', 'CANCELLED', 'FAILED']);
const TERMINAL_STATES = new Set(['COMPLETED', 'EXPIRED', 'CANCELLED', 'FAILED']);
const ALLOWED_TRANSITIONS = Object.freeze({
  RECEIVED: new Set(['VALIDATED', 'FAILED', 'CANCELLED']),
  VALIDATED: new Set(['WAITING', 'ACTIVE', 'FAILED', 'CANCELLED', 'EXPIRED']),
  WAITING: new Set(['ACTIVE', 'FAILED', 'CANCELLED', 'EXPIRED']),
  ACTIVE: new Set(['PROCESSING', 'SPEAKING', 'COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED']),
  PROCESSING: new Set(['SPEAKING', 'COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED']),
  SPEAKING: new Set(['COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED']),
  COMPLETED: new Set(), EXPIRED: new Set(), CANCELLED: new Set(), FAILED: new Set(),
});

function createSessionManager(options = {}) {
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const createId = typeof options.idFactory === 'function' ? options.idFactory : () => `lirien-${randomUUID()}`;
  const maxHistory = Math.max(20, Number(options.maxHistory) || 250);
  const sessions = new Map();
  const order = [];
  const stateCounts = Object.fromEntries(SESSION_STATES.map((state) => [state, 0]));
  let activeSessionId;
  const transitions = [];

  function get(sessionId) { return sessions.get(String(sessionId)); }

  function pruneHistory() {
    while (order.length > maxHistory) {
      const terminalIndex = order.findIndex((id) => id !== activeSessionId && TERMINAL_STATES.has(get(id)?.state));
      if (terminalIndex < 0) break;
      const [oldestTerminal] = order.splice(terminalIndex, 1);
      sessions.delete(oldestTerminal);
    }
  }

  function notify(session, previousState) {
    transitions.unshift({ sessionId: session.sessionId, from: previousState, to: session.state, at: session.updatedAt });
    if (transitions.length > maxHistory * 2) transitions.length = maxHistory * 2;
    try { options.onTransition?.({ ...session }, previousState); } catch { /* el diagnóstico no altera la sesión */ }
  }

  function transition(sessionId, nextState, patch = {}) {
    const session = get(sessionId);
    if (!session || !SESSION_STATES.includes(nextState)) return { ok: false, reason: 'unknown-session-or-state' };
    if (!ALLOWED_TRANSITIONS[session.state]?.has(nextState)) return { ok: false, reason: 'invalid-transition', state: session.state, nextState };
    if (nextState === 'ACTIVE' && activeSessionId && activeSessionId !== session.sessionId) return { ok: false, reason: 'active-turn-occupied', activeSessionId };

    const previousState = session.state;
    const at = now();
    const nextPatch = { ...patch };
    const phaseTimeoutMs = Number(nextPatch.timeoutMs);
    const hardTimeoutMs = Number(nextPatch.hardTimeoutMs);
    delete nextPatch.timeoutMs;
    delete nextPatch.hardTimeoutMs;
    Object.assign(session, nextPatch, { state: nextState, updatedAt: at });
    stateCounts[previousState] = Math.max(0, stateCounts[previousState] - 1);
    stateCounts[nextState] += 1;
    if (nextState === 'ACTIVE') {
      activeSessionId = session.sessionId;
      session.startedAt = session.startedAt || at;
      session.hardDeadlineAt = hardTimeoutMs > 0 ? at + hardTimeoutMs : undefined;
      session.deadlineAt = phaseTimeoutMs > 0 ? at + phaseTimeoutMs : session.hardDeadlineAt;
    } else if (nextState === 'PROCESSING' || nextState === 'SPEAKING') {
      const phaseDeadline = phaseTimeoutMs > 0 ? at + phaseTimeoutMs : undefined;
      session.deadlineAt = session.hardDeadlineAt == null ? phaseDeadline : Math.min(phaseDeadline ?? session.hardDeadlineAt, session.hardDeadlineAt);
    } else if (nextState === 'WAITING') {
      session.deadlineAt = phaseTimeoutMs > 0 ? at + phaseTimeoutMs : undefined;
    } else if (TERMINAL_STATES.has(nextState)) {
      session.deadlineAt = undefined;
      session.hardDeadlineAt = undefined;
      session.finishedAt = at;
      if (activeSessionId === session.sessionId) activeSessionId = undefined;
    }
    notify(session, previousState);
    pruneHistory();
    return { ok: true, session: { ...session } };
  }

  function create(input = {}) {
    const sessionId = String(input.sessionId || createId());
    if (sessions.has(sessionId)) throw new Error(`sessionId duplicado: ${sessionId}`);
    const at = now();
    const session = {
      sessionId,
      eventId: input.eventId ? String(input.eventId) : undefined,
      eventType: String(input.eventType || input.kind || 'unknown'),
      userId: input.userId == null ? undefined : String(input.userId),
      userKey: input.userKey == null ? undefined : String(input.userKey),
      displayName: String(input.displayName || input.user || '@usuario'),
      reason: String(input.reason || input.question || ''),
      ruleId: input.ruleId == null ? undefined : String(input.ruleId),
      giftId: input.giftId == null ? undefined : String(input.giftId),
      cards: Math.max(0, Math.min(3, Number(input.cards) || 0)),
      state: 'RECEIVED',
      queuePosition: undefined,
      createdAt: at,
      updatedAt: at,
      deadlineAt: undefined,
      hardDeadlineAt: undefined,
    };
    sessions.set(sessionId, session);
    order.push(sessionId);
    stateCounts.RECEIVED += 1;
    pruneHistory();
    notify(session, undefined);
    const validated = transition(sessionId, 'VALIDATED');
    return validated.session;
  }

  function updateQueue(queue) {
    const positions = new Map((queue || []).map((item, index) => [String(item.sessionId), index + 1]));
    for (const session of sessions.values()) {
      if (session.state === 'WAITING') session.queuePosition = positions.get(session.sessionId);
    }
  }

  function expired(nowValue = now()) {
    return [...sessions.values()]
      .filter((session) => session.deadlineAt != null && session.deadlineAt <= nowValue && ['WAITING', 'ACTIVE', 'PROCESSING', 'SPEAKING'].includes(session.state))
      .map((session) => ({ ...session, timeoutKind: session.state !== 'WAITING' && session.hardDeadlineAt != null && session.hardDeadlineAt <= nowValue ? 'session-max' : 'phase' }));
  }

  function snapshot() {
    const recent = order.map((id) => sessions.get(id)).filter(Boolean).slice(-60).reverse().map((session) => ({ ...session }));
    return { activeSessionId, activeCount: activeSessionId ? 1 : 0, counts: { ...stateCounts }, sessions: recent, transitions: transitions.slice(0, 80).map((item) => ({ ...item })) };
  }

  return { create, get, transition, updateQueue, expired, snapshot, get activeSessionId() { return activeSessionId; } };
}

module.exports = { SESSION_STATES, ALLOWED_TRANSITIONS, createSessionManager };

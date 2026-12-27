'use strict';

const { createHash } = require('node:crypto');

const LAYOUT_KEYS = ['brand', 'hero', 'question', 'card', 'response', 'ticker', 'fanTicker', 'footer'];
const ANIMATIONS = new Set(['ambient', 'violet', 'rose', 'heart', 'gold', 'burst', 'scan', 'rise', 'glow', 'cosmic']);
const CONNECTION_STATES = new Set(['waiting', 'searching', 'connected', 'offline', 'ended', 'error', 'disconnected']);
const PRIVATE_RENDERER_KEYS = new Set([
  'roomid', 'sessionid', 'activesessionid', 'presentationsessionid', 'eventid', 'eventids', 'userid', 'userkey', 'giftid',
  'displayname', 'comment', 'comments', 'question', 'questions', 'openid', 'scope', 'secuid', 'uniqueid', 'callbackurl', 'authorizeurl',
  'token', 'accesstoken', 'refreshtoken', 'idtoken', 'apikey', 'authorization', 'secret', 'credential', 'credentials',
  'clientsecret', 'reasoning', 'prompt', 'context', 'chat',
]);
const PUBLIC_RENDERER_KEYS = new Set([
  'type', 'data', 'reading', 'username', 'timestamp', 'version', 'connection', 'viewercount', 'followercount', 'queue', 'ticker', 'fanticker',
  'activeevent', 'activeuser', 'activegift', 'cards', 'readingtitle', 'readingtext', 'cardnames', 'cardsegments', 'readingsynthesis',
  'readingadvice', 'gratitude', 'animation', 'readingactive', 'presentationactive', 'readingsequence', 'cardintervalms', 'carddurationms', 'user', 'gift', 'giftname', 'state', 'count', 'repeatcount',
  'repeatend', 'connected', 'configuredrule', 'kind', 'title', 'domain', 'spread', 'positions', 'queuelength', 'response',
  'shorttext', 'fulltext', 'overlaytext', 'advice', 'disclaimer', 'invitefollow', 'text', 'name', 'position', 'meaning',
  'configured', 'pending', 'expiresat', 'refreshexpiresat', 'eventtype', 'code', 'message', 'reason', 'preset', 'port',
  'overlayurl', 'error', 'overlayrunning', 'open', 'width', 'height', 'resolution', 'aspectratio', 'auth', 'music',
  'musictime', 'musicenabled', 'musicvolume', 'musicduckedvolume', 'musicducked', 'musictrack', 'musicloop', 'musicplaying',
  'effectivevolume', 'test', 'timeout', 'ok', 'cancelled', 'engine', 'skipped', 'available', 'platform', 'attempt', 'maxattempts',
]);

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanText(value, maxLength = 1200) {
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function displayText(value) { return cleanText(value, 6000); }
function safeCount(value, max = 1000000) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(max, Math.floor(number))) : 0;
}
function safeTimestamp(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}
function safeAnimation(value) {
  const animation = cleanText(value, 32);
  return ANIMATIONS.has(animation) ? animation : 'ambient';
}

function publicReadingPayload(reading = {}) {
  const response = isRecord(reading.response) ? reading.response : {};
  const segments = Array.isArray(response.cardSegments) ? response.cardSegments.slice(0, 3).map((segment) => ({
    name: cleanText(segment?.name, 100),
    position: cleanText(segment?.position, 100),
    meaning: cleanText(segment?.meaning, 1000),
    advice: cleanText(segment?.advice, 1000),
  })) : [];
  return {
    kind: cleanText(reading.kind, 40),
    title: cleanText(reading.title, 180),
    user: cleanText(reading.user, 120),
    gift: cleanText(reading.gift, 120),
    cards: Array.isArray(reading.cards) ? reading.cards.slice(0, 3).map((card) => ({ name: cleanText(typeof card === 'string' ? card : card?.name, 100) })) : [],
    domain: cleanText(reading.domain, 120),
    spread: cleanText(reading.spread, 120),
    positions: Array.isArray(reading.positions) ? reading.positions.slice(0, 3).map((position) => cleanText(isRecord(position) ? position.label || position.name || position.position : position, 100)) : [],
    animation: safeAnimation(reading.animation),
    queueLength: safeCount(reading.queueLength, 10000),
    response: {
      title: cleanText(response.title, 180),
      shortText: cleanText(response.shortText, 1200),
      fullText: cleanText(response.fullText, 6000),
      overlayText: cleanText(response.overlayText, 6000),
      advice: cleanText(response.advice, 2000),
      disclaimer: cleanText(response.disclaimer, 500),
      gratitude: cleanText(response.gratitude, 300),
      cardSegments: segments,
    },
  };
}

function publicOverlayState(state = {}) {
  const source = isRecord(state) ? state : {};
  return {
    version: cleanText(source.version, 24),
    connection: CONNECTION_STATES.has(source.connection) ? source.connection : 'waiting',
    username: cleanText(source.username, 120),
    viewerCount: safeCount(source.viewerCount),
    followerCount: safeCount(source.followerCount),
    queue: Array.isArray(source.queue) ? source.queue.slice(0, 100).map((item) => cleanText(item, 120)).filter(Boolean) : [],
    ticker: cleanText(source.ticker, 600),
    fanTicker: cleanText(source.fanTicker, 600),
    activeEvent: cleanText(source.activeEvent, 120),
    activeUser: cleanText(source.activeUser, 120),
    activeGift: cleanText(source.activeGift, 120),
    cards: safeCount(source.cards, 3),
    readingTitle: cleanText(source.readingTitle, 180),
    readingText: cleanText(source.readingText, 6000),
    cardNames: Array.isArray(source.cardNames) ? source.cardNames.slice(0, 3).map((item) => cleanText(item, 100)).filter(Boolean) : [],
    cardSegments: Array.isArray(source.cardSegments) ? source.cardSegments.slice(0, 3).map((segment) => ({
      name: cleanText(segment?.name, 100),
      position: cleanText(segment?.position, 100),
      meaning: cleanText(segment?.meaning, 1000),
      advice: cleanText(segment?.advice, 1000),
    })) : [],
    readingSynthesis: cleanText(source.readingSynthesis, 2000),
    readingAdvice: cleanText(source.readingAdvice, 2000),
    gratitude: cleanText(source.gratitude, 300),
    animation: safeAnimation(source.animation),
    readingActive: source.readingActive === true,
    presentationActive: source.presentationActive === true,
    readingSequence: safeCount(source.readingSequence, Number.MAX_SAFE_INTEGER),
    cardIntervalMs: safeCount(source.cardIntervalMs, 10000),
    cardDurationMs: safeCount(source.cardDurationMs, 60000),
    timestamp: safeTimestamp(source.timestamp),
  };
}

function publicEventData(event = {}) {
  const source = isRecord(event) ? event : {};
  const output = {};
  for (const key of ['user', 'username', 'gift', 'giftName', 'state']) {
    if (source[key] !== undefined) output[key] = cleanText(source[key], 180);
  }
  if (source.count !== undefined) output.count = safeCount(source.count, 10000000);
  if (source.repeatCount !== undefined) output.repeatCount = safeCount(source.repeatCount, 10000000);
  if (source.repeatEnd !== undefined) output.repeatEnd = source.repeatEnd === true;
  if (source.timestamp !== undefined) output.timestamp = safeTimestamp(source.timestamp);
  if (source.animation !== undefined) output.animation = safeAnimation(source.animation);
  if (source.connected !== undefined) output.connected = source.connected === true;
  if (source.viewerCount !== undefined) output.viewerCount = safeCount(source.viewerCount);
  if (source.followerCount !== undefined) output.followerCount = safeCount(source.followerCount);
  if (source.cards !== undefined) output.cards = safeCount(source.cards, 3);
  if (source.configuredRule !== undefined) output.configuredRule = source.configuredRule === true;
  return output;
}

function publicActivityPayload(activity) {
  if (!Array.isArray(activity)) return [];
  return activity.slice(0, 100).filter(isRecord).map((item) => ({
    type: cleanText(item.type, 40),
    user: cleanText(item.user, 120),
    gift: cleanText(item.gift, 120),
    action: cleanText(item.action, 240),
    cards: safeCount(item.cards, 3),
    state: cleanText(item.state, 40),
    timestamp: safeTimestamp(item.timestamp),
  }));
}

function publicSocialResponsePayload(response = {}) {
  return {
    kind: cleanText(response.kind, 40),
    user: cleanText(response.user, 120),
    text: cleanText(response.text, 2000),
    inviteFollow: response.inviteFollow === true,
  };
}

function layoutRanges(key) {
  const limits = { x: [0, 94], y: [0, 94], width: [4, 95], height: [2, 50], opacity: [0, 1], rotation: [-12, 12], tone: [-180, 180], scale: [.25, 2], animationSpeed: [.25, 3], fontSize: [70, 220], lineHeight: [.9, 1.8], backgroundOpacity: [0, 1] };
  if (key === 'brand') { limits.width = [60, 95]; limits.height = [5, 14]; limits.fontSize = [90, 130]; }
  if (key === 'hero') { limits.width = [60, 95]; limits.height = [25, 55]; }
  if (key === 'question') { limits.height = [4, 14]; limits.fontSize = [85, 180]; }
  if (key === 'card') { limits.width = [12, 36]; limits.height = [10, 30]; }
  if (key === 'response') { limits.height = [10, 28]; limits.fontSize = [85, 180]; }
  if (key === 'ticker' || key === 'fanTicker') { limits.height = [2, 8]; limits.fontSize = [80, 150]; }
  if (key === 'footer') limits.height = [12, 30];
  return limits;
}

function publicOverlayLayout(layout) {
  const source = isRecord(layout) ? layout : {};
  const result = {};
  for (const key of LAYOUT_KEYS) {
    const item = isRecord(source[key]) ? source[key] : {};
    const ranges = layoutRanges(key);
    const visual = {};
    for (const [field, [min, max]] of Object.entries(ranges)) {
      const value = item[field];
      if (typeof value === 'number' && Number.isFinite(value)) visual[field] = Math.max(min, Math.min(max, value));
    }
    for (const field of ['visible', 'active', 'animationEnabled']) if (typeof item[field] === 'boolean') visual[field] = item[field];
    if (['left', 'center', 'right'].includes(item.textAlign)) visual.textAlign = item.textAlign;
    if (['top', 'center', 'bottom'].includes(item.verticalAlign)) visual.verticalAlign = item.verticalAlign;
    if (['panel', 'transparent', 'violet', 'cyan'].includes(item.background)) visual.background = item.background;
    result[key] = visual;
  }
  return result;
}

function publicTikTokAuthStatus(status = {}) {
  const source = isRecord(status) ? status : {};
  const output = {
    configured: source.configured === true,
    connected: source.connected === true,
    pending: source.pending === true,
  };
  if (['unconfigured', 'ready', 'awaitingAuthorization', 'authorized'].includes(source.state)) output.state = source.state;
  if (source.username != null) output.username = cleanText(source.username, 120);
  for (const key of ['expiresAt', 'refreshExpiresAt']) {
    const value = Number(source[key]);
    if (Number.isFinite(value) && value >= 0) output[key] = value;
  }
  return output;
}

function safeRendererEventData(data = {}) {
  function visit(value, depth = 0) {
    if (depth > 8) return undefined;
    if (typeof value === 'string') {
      return value.replace(/\bBearer\s+[A-Za-z0-9._~+\/-]{8,}=*/gi, 'Bearer [redacted]')
        .replace(/((?:access|refresh)[_-]?token|api[_-]?key|client[_-]?secret|password)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
        .slice(0, 2000);
    }
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    if (typeof value === 'boolean' || value === null) return value;
    if (Array.isArray(value)) return value.slice(0, 100).map((item) => visit(item, depth + 1)).filter((item) => item !== undefined);
    if (!isRecord(value)) return undefined;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      const normalizedKey = key.replace(/[_-]/g, '').toLocaleLowerCase('en');
      if (PRIVATE_RENDERER_KEYS.has(normalizedKey) || !PUBLIC_RENDERER_KEYS.has(normalizedKey)) continue;
      if (normalizedKey === 'reason' && !['offline', 'error', 'user', 'system'].includes(String(item))) continue;
      const safe = visit(item, depth + 1);
      if (safe !== undefined) result[key] = safe;
    }
    return result;
  }
  return visit(data) || {};
}

function diagnosticHash(value, prefix) {
  const digest = createHash('sha256').update(String(value || 'unknown')).digest('hex').slice(0, 12);
  return `${prefix}_${digest}`;
}

function diagnosticStatus(value, allowed, fallback = 'unknown') {
  const status = cleanText(value, 48);
  return allowed.includes(status) ? status : fallback;
}

function publicDiagnostics(snapshot = {}) {
  const source = isRecord(snapshot) ? snapshot : {};
  const statuses = ['WAITING', 'ACTIVE', 'PROCESSING', 'SPEAKING', 'COMPLETED', 'FAILED', 'CANCELLED', 'EXPIRED'];
  const eventTypes = ['gift', 'chat', 'follow', 'member', 'like', 'share', 'reading', 'unknown'];
  const safeSession = (session) => {
    if (!isRecord(session)) return undefined;
    const identity = session.userId || session.userKey || session.sessionId;
    return {
      sessionId: diagnosticHash(session.sessionId, 'sid'),
      eventType: diagnosticStatus(session.eventType, eventTypes),
      userId: identity ? diagnosticHash(identity, 'usr') : undefined,
      displayName: `Usuario ${diagnosticHash(identity, 'usr').slice(-8)}`,
      state: diagnosticStatus(session.state, statuses, 'UNKNOWN'),
      queuePosition: session.queuePosition == null ? undefined : safeCount(session.queuePosition, 10000),
      createdAt: safeTimestamp(session.createdAt),
      startedAt: session.startedAt == null ? undefined : safeTimestamp(session.startedAt),
      finishedAt: session.finishedAt == null ? undefined : safeTimestamp(session.finishedAt),
      errorCode: cleanText(session.errorCode, 48).replace(/[^A-Z0-9_-]/gi, '') || undefined,
      result: diagnosticStatus(session.result, statuses),
      aiStatus: diagnosticStatus(session.aiStatus, ['generated', 'fallback', 'local', 'provider', 'endpoint']),
      aiDurationMs: session.aiDurationMs == null ? undefined : safeCount(session.aiDurationMs, 180000),
      ttsStatus: diagnosticStatus(session.ttsStatus, ['ok', 'active', 'completed', 'failed', 'skipped', 'timeout', 'cancelled']),
      ttsDurationMs: session.ttsDurationMs == null ? undefined : safeCount(session.ttsDurationMs, 180000),
      ttsErrorCode: cleanText(session.ttsErrorCode, 48).replace(/[^A-Z0-9_-]/gi, '') || undefined,
    };
  };
  const eventStats = isRecord(source.eventStats) ? source.eventStats : {};
  const counts = isRecord(eventStats.countsByType) ? eventStats.countsByType : {};
  const sessions = Array.isArray(source.sessionsRecent) ? source.sessionsRecent.map(safeSession).filter(Boolean).slice(0, 30) : [];
  const eventRows = Array.isArray(eventStats.recentEvents) ? eventStats.recentEvents.slice(0, 200).filter(isRecord).map((event) => ({
    eventId: diagnosticHash(event.eventId, 'evt'),
    eventType: diagnosticStatus(event.eventType, eventTypes),
    source: diagnosticStatus(event.source, ['tiktok', 'simulation', 'system']),
    userId: diagnosticHash(event.userId, 'usr'),
    receivedAt: safeTimestamp(event.receivedAt),
    processedAt: event.processedAt == null ? undefined : safeTimestamp(event.processedAt),
    state: diagnosticStatus(event.state, ['received', 'processed', 'duplicate', 'failed']),
    durationMs: safeCount(event.durationMs, 180000),
    reasonCode: cleanText(event.reasonCode, 48).replace(/[^A-Z0-9_-]/gi, '') || undefined,
  })) : [];
  const sessionCounts = {};
  if (isRecord(source.sessionCounts)) for (const status of statuses) sessionCounts[status] = safeCount(source.sessionCounts[status], 1000000);
  const transitions = Array.isArray(source.transitions) ? source.transitions.slice(0, 200).filter(isRecord).map((transition) => ({
    sessionId: diagnosticHash(transition.sessionId, 'sid'),
    from: diagnosticStatus(transition.from, statuses),
    to: diagnosticStatus(transition.to, statuses, 'UNKNOWN'),
    at: safeTimestamp(transition.at),
  })) : [];
  const connectionErrors = Array.isArray(source.connectionErrors) ? source.connectionErrors.slice(0, 20).filter(isRecord).map((error) => ({
    at: safeTimestamp(error.at),
    code: cleanText(error.code, 48).replace(/[^A-Z0-9_-]/gi, '') || 'UNKNOWN',
  })) : [];
  const last = isRecord(source.lastPresented) ? source.lastPresented : undefined;
  return {
    generatedAt: safeTimestamp(source.generatedAt),
    eventStats: {
      received: safeCount(eventStats.received),
      processed: safeCount(eventStats.processed),
      duplicatesIgnored: safeCount(eventStats.duplicatesIgnored),
      failed: safeCount(eventStats.failed),
      countsByType: Object.fromEntries(Object.entries(counts).slice(0, 32).map(([key, value]) => [diagnosticStatus(key, eventTypes), safeCount(value)])),
      recentEvents: eventRows,
    },
    sessionCounts,
    activeSession: safeSession(source.activeSession),
    waiting: Array.isArray(source.waiting) ? source.waiting.map(safeSession).filter(Boolean).slice(0, 100) : [],
    sessionsRecent: sessions,
    transitions,
    connectionErrors,
    ttsActive: source.ttsActive === true,
    lastPresented: last ? {
      sessionId: diagnosticHash(last.sessionId, 'sid'),
      userId: last.userId ? diagnosticHash(last.userId, 'usr') : undefined,
      displayedAt: safeTimestamp(last.displayedAt),
      cardCount: safeCount(last.cardCount, 3),
    } : undefined,
  };
}

function publicOverlayError(error) {
  return error ? 'Error del servidor del overlay.' : '';
}

module.exports = {
  LAYOUT_KEYS,
  publicReadingPayload,
  publicOverlayState,
  publicEventData,
  publicActivityPayload,
  publicOverlayLayout,
  publicSocialResponsePayload,
  publicTikTokAuthStatus,
  safeRendererEventData,
  publicDiagnostics,
  publicOverlayError,
};

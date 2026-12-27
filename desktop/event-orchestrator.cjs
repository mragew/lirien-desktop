'use strict';

const { createHash } = require('node:crypto');

function hash(value) { return createHash('sha256').update(String(value)).digest('hex'); }
function digest(value) { return hash(value).slice(0, 16); }

function safeType(value) {
  return String(value || 'unknown').slice(0, 48);
}

function fallbackFingerprint(event) {
  const type = safeType(event.type);
  const user = event.userId != null ? `id:${event.userId}` : String(event.user || 'system').toLocaleLowerCase('es');
  const content = {
    comment: event.comment || '',
    giftId: event.giftId == null ? '' : String(event.giftId),
    count: Number(event.count || event.repeatCount || 0),
    repeatEnd: event.repeatEnd,
    repeatCount: Number(event.repeatCount || 0),
    connected: event.connected,
    roomId: event.roomId || '',
    reason: event.reason || '',
    message: event.message || '',
    sourceTimestamp: event.sourceTimestamp == null ? '' : String(event.sourceTimestamp),
  };
  return hash(`${String(event.source || 'tiktok')}:${type}:${user}:${JSON.stringify(content)}`);
}

function createEventOrchestrator(options = {}) {
  const clock = typeof options.now === 'function' ? options.now : Date.now;
  const fallbackWindowMs = Math.max(100, Number(options.fallbackWindowMs) || 1200);
  const maxSeen = Math.max(100, Number(options.maxSeen) || 10000);
  const maxHistory = Math.max(20, Number(options.maxHistory) || 200);
  const stableSeen = new Map();
  const fallbackSeen = new Map();
  const history = [];
  const countsByType = Object.create(null);
  let received = 0;
  let processed = 0;
  let duplicatesIgnored = 0;
  let failed = 0;
  let lastProcessedAt;
  let lastErrorCode;

  function trace(event, state, receivedAt, durationMs = 0, reasonCode) {
    const userIdentity = event.userId != null ? `id:${event.userId}` : String(event.userKey || event.user || 'system');
    const stableEvent = event.eventIdStable === true && event.eventId;
    history.unshift({
      eventId: `evt_${digest(stableEvent ? `${event.source}:${event.eventId}` : fallbackFingerprint(event))}`,
      eventType: safeType(event.type),
      source: String(event.source || 'tiktok').slice(0, 24),
      userId: `usr_${digest(userIdentity)}`,
      receivedAt,
      processedAt: state === 'processed' || state === 'failed' ? clock() : undefined,
      state,
      durationMs: Math.max(0, Math.round(Number(durationMs) || 0)),
      reasonCode,
    });
    if (history.length > maxHistory) history.length = maxHistory;
  }

  function pruneFallbackSeen(now) {
    for (const [key, seenAt] of fallbackSeen) {
      if (now - seenAt > fallbackWindowMs) fallbackSeen.delete(key);
    }
  }

  function remember(map, key, value) {
    if (map.has(key)) map.delete(key);
    map.set(key, value);
    while (map.size > maxSeen) map.delete(map.keys().next().value);
  }

  function dispatch(event, handler) {
    const receivedAt = clock();
    const type = safeType(event?.type);
    received += 1;
    countsByType[type] = (countsByType[type] || 0) + 1;
    pruneFallbackSeen(receivedAt);

    const stableEventId = event?.eventIdStable === true && event?.eventId != null ? String(event.eventId) : '';
    const stableKey = stableEventId ? hash(`${String(event.source || 'tiktok')}:${stableEventId}`) : '';
    const fallbackKey = stableEventId ? '' : fallbackFingerprint(event || {});
    const previousAt = stableKey ? stableSeen.get(stableKey) : fallbackSeen.get(fallbackKey);
    const isDuplicate = previousAt != null && (stableKey || receivedAt - previousAt <= fallbackWindowMs);
    if (isDuplicate) {
      duplicatesIgnored += 1;
      trace(event, 'duplicate', receivedAt, 0, 'DUPLICATE_EVENT');
      return { accepted: false, duplicate: true };
    }
    if (stableKey) remember(stableSeen, stableKey, receivedAt);
    else remember(fallbackSeen, fallbackKey, receivedAt);

    const startedAt = clock();
    try {
      const result = typeof handler === 'function' ? handler(event) : undefined;
      processed += 1;
      lastProcessedAt = clock();
      trace(event, 'processed', receivedAt, lastProcessedAt - startedAt);
      return { accepted: true, duplicate: false, result };
    } catch (error) {
      failed += 1;
      lastErrorCode = String(error?.code || 'EVENT_HANDLER_ERROR').slice(0, 48);
      trace(event, 'failed', receivedAt, clock() - startedAt, lastErrorCode);
      try { options.onError?.(error, event); } catch { /* un observer de diagnóstico nunca detiene el router */ }
      return { accepted: true, duplicate: false, errorCode: lastErrorCode };
    }
  }

  function snapshot() {
    return {
      received,
      processed,
      duplicatesIgnored,
      failed,
      countsByType: { ...countsByType },
      lastProcessedAt,
      lastErrorCode,
      recentEvents: history.map((event) => ({ ...event })),
      dedupe: { stableIdsTracked: stableSeen.size, fallbackWindowMs, fallbackFingerprintsTracked: fallbackSeen.size },
    };
  }

  return { dispatch, snapshot, fallbackFingerprint };
}

module.exports = { createEventOrchestrator, fallbackFingerprint };

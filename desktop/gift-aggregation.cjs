'use strict';

const GIFT_COOLDOWN_MS = 4000;
const GIFT_AGGREGATION_TTL_MS = 10000;
const MAX_GIFT_BUFFER = 1000;
const MAX_GIFT_COOLDOWNS = 5000;

function createGiftEmitter({ normalize, dispatch, route, now = Date.now, cooldownMs = GIFT_COOLDOWN_MS, ttlMs = GIFT_AGGREGATION_TTL_MS, maxBuffer = MAX_GIFT_BUFFER, maxCooldowns = MAX_GIFT_COOLDOWNS } = {}) {
  if (typeof normalize !== 'function' || typeof dispatch !== 'function' || typeof route !== 'function') {
    throw new TypeError('createGiftEmitter requiere normalize, dispatch y route.');
  }
  const repeatBuffer = new Map();
  const cooldowns = new Map();

  function prune(at = now()) {
    for (const [key, aggregate] of repeatBuffer) {
      if (at - Number(aggregate.updatedAt ?? at) > ttlMs) repeatBuffer.delete(key);
    }
    for (const [key, until] of cooldowns) if (until <= at) cooldowns.delete(key);
    while (repeatBuffer.size > maxBuffer) repeatBuffer.delete(repeatBuffer.keys().next().value);
    while (cooldowns.size > maxCooldowns) cooldowns.delete(cooldowns.keys().next().value);
  }

  function emitGift(data = {}) {
    const receivedAt = now();
    prune(receivedAt);
    const normalized = normalize(data, receivedAt);
    const identity = normalized.userId || normalized.user || 'unknown';
    const giftIdentity = normalized.giftId ?? normalized.gift;
    const bufferKey = `${identity}:${giftIdentity}`;
    const eventKey = bufferKey;
    const countMode = data?.repeatCount !== undefined && data?.repeatCount !== null ? 'cumulative' : 'incremental';

    return dispatch(normalized, (event) => {
      const previous = repeatBuffer.get(bufferKey);
      const partCount = Math.max(1, Number(event.repeatCount) || 1);
      const count = countMode === 'cumulative'
        ? Math.max(Number(previous?.count) || 0, partCount)
        : (Number(previous?.count) || 0) + partCount;
      const aggregate = { count, updatedAt: receivedAt };

      if (!event.repeatEnd) {
        repeatBuffer.set(bufferKey, aggregate);
        prune(receivedAt);
        return { buffered: true, count };
      }

      repeatBuffer.delete(bufferKey);
      if ((cooldowns.get(eventKey) || 0) > receivedAt) return { suppressed: true, reason: 'GIFT_COOLDOWN' };
      cooldowns.set(eventKey, receivedAt + cooldownMs);
      prune(receivedAt);
      route({ ...event, repeatCount: count, count, timestamp: receivedAt });
      return { dispatched: true, count };
    });
  }

  emitGift.clear = () => { repeatBuffer.clear(); cooldowns.clear(); };
  emitGift.prune = prune;
  emitGift.snapshot = () => ({ buffered: repeatBuffer.size, cooldowns: cooldowns.size });
  return emitGift;
}

module.exports = { createGiftEmitter, GIFT_COOLDOWN_MS, GIFT_AGGREGATION_TTL_MS, MAX_GIFT_BUFFER };

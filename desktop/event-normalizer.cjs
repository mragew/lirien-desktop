'use strict';

const EVENT_TYPES = new Set(['chat', 'gift', 'follow', 'like', 'share', 'member', 'viewers', 'streamEnd', 'connection', 'reconnect', 'disconnect', 'error']);
const USER_EVENT_TYPES = new Set(['chat', 'gift', 'follow', 'like', 'share', 'member']);

function firstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function normalizeUser(data = {}) {
  const raw = firstValue(data?.user?.uniqueId, data?.user?.nickname, data?.uniqueId, data?.username, data?.userName, '@usuario');
  const value = String(raw).trim().replace(/^@+/, '');
  return `@${value || 'usuario'}`;
}

function normalizeUserId(data = {}) {
  const raw = firstValue(
    data?.user?.userId, data?.user?.user_id, data?.user?.id, data?.user?.uid, data?.user?.secUid, data?.user?.uniqueId,
    data?.userId, data?.user_id, data?.uid, data?.secUid, data?.uniqueId,
  );
  return raw == null ? undefined : String(raw);
}

function normalizeGift(data = {}) {
  const details = data?.giftDetails || {};
  const giftObject = data?.gift && typeof data.gift === 'object' ? data.gift : {};
  const giftId = firstValue(data?.giftId, details?.giftId, giftObject?.id);
  const giftName = firstValue(details?.giftName, data?.giftName, typeof data?.gift === 'string' ? data.gift : undefined, giftObject?.name, 'regalo');
  const repeatCount = Number(firstValue(data?.repeatCount, data?.count, 1));
  const diamondCount = Number(firstValue(details?.diamondCount, details?.diamondCost, data?.diamondCount, data?.diamondCost, 0));
  return {
    giftId: giftId == null ? undefined : String(giftId),
    gift: String(giftName),
    repeatEnd: data?.repeatEnd !== false,
    repeatCount: Number.isFinite(repeatCount) ? Math.max(1, repeatCount) : 1,
    diamondCount: Number.isFinite(diamondCount) ? Math.max(0, diamondCount) : 0,
  };
}

function normalizeEvent(type, data = {}, options = {}) {
  const normalizedType = String(type || '').trim();
  if (!EVENT_TYPES.has(normalizedType)) throw new Error(`Tipo de evento no soportado: ${normalizedType || 'vacío'}`);
  const rawTimestamp = Number(firstValue(options.timestamp, data.timestamp, Date.now()));
  const timestamp = Number.isFinite(rawTimestamp) ? rawTimestamp : Date.now();
  const user = USER_EVENT_TYPES.has(normalizedType) ? normalizeUser(data) : undefined;
  const userId = USER_EVENT_TYPES.has(normalizedType) ? normalizeUserId(data) : undefined;
  const source = String(options.source || 'tiktok');
  const sourceEventId = firstValue(data.eventId, data.event_id, data.msgId, data.messageId, data?.common?.msgId, options.eventId);
  const sourceTimestamp = firstValue(data?.common?.createTime, data.sourceTimestamp, data.createTime, data.timestamp);
  const stableEventId = sourceEventId != null;
  const eventId = stableEventId ? String(sourceEventId) : `${normalizedType}:${userId ? `id:${userId}` : user || 'system'}:${timestamp}`;
  const event = { source, type: normalizedType, eventId, eventIdStable: stableEventId, timestamp };
  if (sourceTimestamp != null) event.sourceTimestamp = String(sourceTimestamp);
  if (user) event.user = user;
  if (userId) event.userId = userId;
  if (user) event.userKey = userId ? `id:${userId}` : `event:${source}:${eventId}`;

  if (normalizedType === 'chat') event.comment = String(firstValue(data.comment, data.message, ''));
  if (normalizedType === 'gift') Object.assign(event, normalizeGift(data));
  if (normalizedType === 'like') event.count = Math.max(0, Number(firstValue(data.count, data.likeCount, data.totalLikeCount, 0)) || 0);
  if (normalizedType === 'viewers') {
    event.count = Math.max(0, Number(firstValue(data.count, data.viewerCount, data.viewers, 0)) || 0);
    if (data.followerCount != null) event.followerCount = Math.max(0, Number(data.followerCount) || 0);
  }
  if (['connection', 'reconnect', 'disconnect'].includes(normalizedType)) {
    event.connected = data.connected == null ? normalizedType !== 'disconnect' : Boolean(data.connected);
    if (data.roomId != null) event.roomId = String(data.roomId);
    if (data.reason) event.reason = String(data.reason);
  }
  if (normalizedType === 'error') event.message = String(data.message || data.error || 'Error del conector LIVE');
  if (normalizedType === 'streamEnd') event.user = user === '@usuario' ? undefined : user;
  return event;
}

module.exports = { EVENT_TYPES, normalizeUser, normalizeUserId, normalizeGift, normalizeEvent };

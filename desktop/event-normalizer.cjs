'use strict';

const EVENT_TYPES = new Set(['chat', 'gift', 'follow', 'like', 'share', 'member', 'viewers', 'streamEnd', 'connection', 'reconnect', 'disconnect', 'error']);
const USER_EVENT_TYPES = new Set(['chat', 'gift', 'follow', 'like', 'share', 'member']);

function normalizeUser(data = {}) {
  const raw = data?.user?.uniqueId
    || data?.user?.nickname
    || data?.uniqueId
    || data?.username
    || data?.userName
    || '@usuario';
  const value = String(raw).trim().replace(/^@+/, '');
  return `@${value || 'usuario'}`;
}

function normalizeGift(data = {}) {
  const details = data?.giftDetails || {};
  const giftObject = data?.gift && typeof data.gift === 'object' ? data.gift : {};
  const giftId = data?.giftId || details?.giftId || giftObject?.id || undefined;
  const giftName = details?.giftName || data?.giftName || (typeof data?.gift === 'string' ? data.gift : undefined) || giftObject?.name || 'regalo';
  return {
    giftId: giftId == null ? undefined : String(giftId),
    gift: String(giftName),
    repeatEnd: data?.repeatEnd !== false,
    repeatCount: Math.max(1, Number(data?.repeatCount || data?.count || 1)),
    diamondCount: Number(details?.diamondCount || details?.diamondCost || data?.diamondCount || data?.diamondCost || 0),
  };
}

function firstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function normalizeEvent(type, data = {}, options = {}) {
  const normalizedType = String(type || '').trim();
  if (!EVENT_TYPES.has(normalizedType)) throw new Error(`Tipo de evento no soportado: ${normalizedType || 'vacío'}`);
  const timestamp = Number(options.timestamp || data.timestamp || Date.now());
  const user = USER_EVENT_TYPES.has(normalizedType) ? normalizeUser(data) : undefined;
  const sourceEventId = firstValue(data.eventId, data.event_id, data.msgId, data.messageId, options.eventId);
  const event = {
    source: options.source || 'tiktok',
    type: normalizedType,
    eventId: String(sourceEventId || `${normalizedType}:${user || 'system'}:${timestamp}`),
    timestamp,
  };
  if (user) event.user = user;

  if (normalizedType === 'chat') event.comment = String(data.comment || data.message || '');
  if (normalizedType === 'gift') Object.assign(event, normalizeGift(data));
  if (normalizedType === 'like') event.count = Math.max(0, Number(firstValue(data.count, data.likeCount, data.totalLikeCount) || 0));
  if (normalizedType === 'viewers') {
    event.count = Math.max(0, Number(firstValue(data.count, data.viewerCount, data.viewers) || 0));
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

module.exports = { EVENT_TYPES, normalizeUser, normalizeGift, normalizeEvent };

'use strict';

function displayText(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function publicReadingPayload(reading = {}) {
  const response = reading.response && typeof reading.response === 'object' ? reading.response : {};
  const output = {
    kind: displayText(reading.kind),
    title: displayText(reading.title),
    user: displayText(reading.user),
    gift: displayText(reading.gift),
    cards: Array.isArray(reading.cards) ? reading.cards.slice(0, 12).map((card) => ({ name: displayText(typeof card === 'string' ? card : card?.name) })) : [],
    domain: displayText(reading.domain),
    spread: displayText(reading.spread),
    positions: Array.isArray(reading.positions) ? reading.positions.slice(0, 12).map((position) => displayText(typeof position === 'object' && position ? position.label || position.name || position.position : position)) : [],
    animation: displayText(reading.animation),
    queueLength: Math.max(0, Number(reading.queueLength) || 0),
    response: {
      title: displayText(response.title),
      shortText: displayText(response.shortText),
      fullText: displayText(response.fullText),
      overlayText: displayText(response.overlayText),
      advice: displayText(response.advice),
      disclaimer: displayText(response.disclaimer),
      gratitude: displayText(response.gratitude),
      cardSegments: Array.isArray(response.cardSegments) ? response.cardSegments.slice(0, 12).map((segment) => ({
        name: displayText(segment?.name),
        position: displayText(segment?.position),
        meaning: displayText(segment?.meaning),
        advice: displayText(segment?.advice),
      })) : [],
    },
  };
  return output;
}

function publicOverlayState(state = {}) {
  const { activeSessionId: _activeSessionId, presentationSessionId: _presentationSessionId, roomId: _roomId, chat: _chat, eventId: _eventId, eventIds: _eventIds, userId: _userId, userKey: _userKey, comment: _comment, question: _question, reason: _reason, message: _message, ...visibleState } = state;
  return visibleState;
}

function publicEventData(event = {}) {
  const fields = ['user', 'username', 'gift', 'giftName', 'giftId', 'count', 'repeatCount', 'repeatEnd', 'timestamp', 'animation', 'connected', 'state', 'viewerCount', 'followerCount'];
  return Object.fromEntries(fields.filter((key) => event[key] !== undefined).map((key) => [key, event[key]]));
}

function publicSocialResponsePayload(response = {}) {
  return {
    kind: displayText(response.kind),
    user: displayText(response.user),
    text: displayText(response.text),
    inviteFollow: Boolean(response.inviteFollow),
  };
}

function safeRendererEventData(data = {}) {
  const privateKeys = new Set(['roomid', 'sessionid', 'eventid', 'eventids', 'userid', 'userkey', 'comment', 'question', 'token', 'accesstoken', 'refreshtoken', 'apikey', 'authorization', 'secret', 'credential', 'credentials', 'clientsecret']);
  function visit(value) {
    if (Array.isArray(value)) return value.map(visit);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !privateKeys.has(key.replace(/[_-]/g, '').toLocaleLowerCase('en')))
      .map(([key, item]) => [key, visit(item)]));
  }
  return visit(data);
}

function publicOverlayError(error) {
  return error ? 'Error del servidor del overlay.' : '';
}

module.exports = { publicReadingPayload, publicOverlayState, publicEventData, publicSocialResponsePayload, safeRendererEventData, publicOverlayError };

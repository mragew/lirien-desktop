'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { publicReadingPayload, publicOverlayState, publicEventData, publicSocialResponsePayload, safeRendererEventData, publicOverlayError } = require('./overlay-payload.cjs');

test('el payload público del overlay contiene campos visuales y omite identidad/contexto interno', () => {
  const payload = publicReadingPayload({
    sessionId: 'session-secret',
    userId: 'provider-user-secret',
    userKey: 'identity-key-secret',
    eventId: 'provider-event-secret',
    eventIds: ['gift-event-secret'],
    question: 'pregunta-interna-secreta',
    ruleId: 'rule-secret',
    title: 'LECTURA DE PRUEBA',
    kind: 'gift',
    user: '@ana',
    gift: 'Rosita',
    cards: [{ id: 'card-secret', name: 'La Estrella', internalField: 'card-private' }],
    domain: 'relaciones',
    spread: 'una-carta',
    positions: [{ label: 'Presente', privateField: 'position-private' }],
    animation: 'rose',
    queueLength: 2,
    response: {
      fullText: 'Una lectura clara.',
      overlayText: 'Una lectura clara.',
      apiKey: 'credential-secret',
      cardSegments: [{ name: 'La Estrella', meaning: 'Confianza', advice: 'Avanza', extra: 'segment-private' }],
    },
  });

  assert.equal(payload.user, '@ana');
  assert.deepEqual(payload.cards, [{ name: 'La Estrella' }]);
  assert.deepEqual(payload.positions, ['Presente']);
  assert.deepEqual(payload.response.cardSegments, [{ name: 'La Estrella', position: '', meaning: 'Confianza', advice: 'Avanza' }]);
  const serialized = JSON.stringify(payload);
  for (const secret of ['session-secret', 'provider-user-secret', 'identity-key-secret', 'provider-event-secret', 'gift-event-secret', 'pregunta-interna-secreta', 'rule-secret', 'card-secret', 'card-private', 'position-private', 'credential-secret', 'segment-private']) {
    assert.equal(serialized.includes(secret), false, `payload leaks ${secret}`);
  }
});

test('el estado inicial visible conserva datos de overlay y omite IDs operativos de sesión', () => {
  const state = publicOverlayState({ activeUser: '@ana', activeSessionId: 'active-secret', presentationSessionId: 'presentation-secret', roomId: 'room-secret', chat: [{ comment: 'comment-secret' }], readingActive: true });
  assert.deepEqual(state, { activeUser: '@ana', readingActive: true });
  assert.equal(JSON.stringify(state).includes('secret'), false);
});

test('los eventos y respuestas públicas omiten comentarios, roomId, errores crudos y campos internos', () => {
  const eventData = publicEventData({ type: 'chat', user: '@ana', comment: 'comment-secret', roomId: 'room-secret', message: 'token-secret', reason: 'detail-secret', eventId: 'event-secret' });
  assert.deepEqual(eventData, { user: '@ana' });
  const response = publicSocialResponsePayload({ kind: 'question', user: '@ana', text: 'Respuesta segura.', comment: 'comment-secret', sessionId: 'session-secret', eventId: 'event-secret' });
  assert.deepEqual(response, { kind: 'question', user: '@ana', text: 'Respuesta segura.', inviteFollow: false });
  const serialized = JSON.stringify({ eventData, response });
  for (const secret of ['comment-secret', 'room-secret', 'token-secret', 'detail-secret', 'event-secret', 'session-secret']) assert.equal(serialized.includes(secret), false);
});

test('el canal IPC elimina IDs/secretos anidados y los endpoints públicos no reflejan errores crudos', () => {
  const ipc = safeRendererEventData({ connected: true, roomId: 'room-secret', sessionId: 'session-secret', message: 'Conectado', music: { sessionId: 'nested-secret', access_token: 'token-secret', musicVolume: 0.2 } });
  assert.deepEqual(ipc, { connected: true, message: 'Conectado', music: { musicVolume: 0.2 } });
  assert.equal(publicOverlayError('Bearer credential-secret'), 'Error del servidor del overlay.');
  assert.equal(JSON.stringify({ ipc, error: publicOverlayError('Bearer credential-secret') }).includes('credential-secret'), false);
});

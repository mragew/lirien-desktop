'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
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
} = require('./overlay-payload.cjs');

test('el payload público de lectura conserva solo los datos visuales necesarios', () => {
  const payload = publicReadingPayload({
    sessionId: 'session-secret', userId: 'provider-user-secret', userKey: 'identity-key-secret', eventId: 'provider-event-secret',
    question: 'pregunta-interna-secreta', ruleId: 'rule-secret', title: 'LECTURA DE PRUEBA', kind: 'gift', user: '@ana', gift: 'Rosita',
    cards: [{ id: 'card-secret', name: 'La Estrella', internalField: 'card-private' }], domain: 'relaciones', spread: 'una-carta',
    positions: [{ label: 'Presente', privateField: 'position-private' }], animation: 'rose', queueLength: 2,
    response: { fullText: 'Una lectura clara.', overlayText: 'Una lectura clara.', apiKey: 'credential-secret', cardSegments: [{ name: 'La Estrella', meaning: 'Confianza', advice: 'Avanza', extra: 'segment-private' }] },
  });
  assert.equal(payload.user, '@ana');
  assert.deepEqual(payload.cards, [{ name: 'La Estrella' }]);
  assert.deepEqual(payload.positions, ['Presente']);
  assert.deepEqual(payload.response.cardSegments, [{ name: 'La Estrella', position: '', meaning: 'Confianza', advice: 'Avanza' }]);
  const serialized = JSON.stringify(payload);
  for (const secret of ['session-secret', 'provider-user-secret', 'identity-key-secret', 'provider-event-secret', 'pregunta-interna-secreta', 'rule-secret', 'card-secret', 'card-private', 'position-private', 'credential-secret', 'segment-private']) {
    assert.equal(serialized.includes(secret), false, `payload leaks ${secret}`);
  }
});

test('el evento IPC reading conserva los datos consumidos por Home y sincroniza la presentación visual', () => {
  const projected = safeRendererEventData({
    type: 'reading',
    data: {
      reading: publicReadingPayload({ sessionId: 'private-session', user: '@ana', question: 'private-question', cards: [{ id: 'private-card', name: 'La Visión' }, { name: 'El Cliente' }], response: { fullText: 'Respuesta completa.', shortText: 'Respuesta breve.', cardSegments: [{ name: 'La Visión', position: 'Enfoque', meaning: 'Observa', advice: 'Define prioridad.' }], apiKey: 'private-key' } }),
      state: publicOverlayState({ readingActive: true, presentationActive: true, cardIntervalMs: 1350, cardDurationMs: 12000, activeSessionId: 'private-session' }),
    },
  });
  assert.equal(projected.type, 'reading');
  assert.equal(projected.data.reading.cards.length, 2);
  assert.equal(projected.data.reading.response.fullText, 'Respuesta completa.');
  assert.equal(projected.data.reading.response.cardSegments[0].position, 'Enfoque');
  assert.equal(projected.data.state.presentationActive, true);
  assert.equal(projected.data.state.cardIntervalMs, 1350);
  assert.equal(projected.data.state.cardDurationMs, 12000);
  const serialized = JSON.stringify(projected);
  for (const secret of ['private-session', 'private-question', 'private-card', 'private-key']) assert.equal(serialized.includes(secret), false);
});

test('el estado overlay aplica allowlist de campos visuales y omite preguntas, comentarios e IDs operativos', () => {
  const state = publicOverlayState({
    activeUser: '@ana', readingActive: true, viewerCount: 12, readingText: 'Respuesta pública', queue: ['@sofi'], cards: 3,
    activeSessionId: 'active-secret', presentationSessionId: 'presentation-secret', roomId: 'room-secret', chat: [{ comment: 'comment-secret' }],
    eventId: 'event-secret', userId: 'user-secret', question: 'question-secret', unapproved: 'unexpected-secret',
  });
  assert.equal(state.activeUser, '@ana');
  assert.equal(state.readingActive, true);
  assert.equal(state.viewerCount, 12);
  assert.deepEqual(state.queue, ['@sofi']);
  assert.equal('unapproved' in state, false);
  assert.equal('roomId' in state, false);
  assert.equal(JSON.stringify(state).includes('secret'), false);
});

test('eventos, actividad y respuestas públicas omiten IDs, comentarios y campos ajenos', () => {
  const eventData = publicEventData({ type: 'chat', user: '@ana', comment: 'comment-secret', roomId: 'room-secret', message: 'token-secret', reason: 'detail-secret', eventId: 'event-secret', giftId: 'gift-secret', cards: 8, configuredRule: true });
  assert.deepEqual(eventData, { user: '@ana', cards: 3, configuredRule: true });
  const activity = publicActivityPayload([{ type: 'gift', user: '@ana', gift: 'Rosita', action: 'Regla configurada', cards: 1, state: 'Recibido', timestamp: 100, sessionId: 'session-secret', question: 'private-question' }]);
  assert.deepEqual(activity, [{ type: 'gift', user: '@ana', gift: 'Rosita', action: 'Regla configurada', cards: 1, state: 'Recibido', timestamp: 100 }]);
  const response = publicSocialResponsePayload({ kind: 'question', user: '@ana', text: 'Respuesta segura.', comment: 'comment-secret', sessionId: 'session-secret', eventId: 'event-secret' });
  assert.deepEqual(response, { kind: 'question', user: '@ana', text: 'Respuesta segura.', inviteFollow: false });
  const serialized = JSON.stringify({ eventData, activity, response });
  for (const secret of ['comment-secret', 'room-secret', 'token-secret', 'detail-secret', 'event-secret', 'gift-secret', 'session-secret', 'private-question']) assert.equal(serialized.includes(secret), false);
});

test('el layout público conserva visuales validados, acota rangos y elimina labels, limits y claves desconocidas', () => {
  const layout = publicOverlayLayout({
    brand: { x: 999, y: -4, width: 1000, opacity: 5, tone: 250, textAlign: 'right', verticalAlign: 'bottom', background: 'cyan', visible: true, label: 'private-label', limits: { injected: true }, unknown: 'secret' },
    hero: { x: '75', animationEnabled: false, background: 'url(javascript:alert(1))' },
    evil: { x: 0, sessionId: 'private-session' },
  });
  assert.equal(layout.brand.x, 94);
  assert.equal(layout.brand.y, 0);
  assert.equal(layout.brand.opacity, 1);
  assert.equal(layout.brand.tone, 180);
  assert.equal(layout.brand.textAlign, 'right');
  assert.equal(layout.brand.verticalAlign, 'bottom');
  assert.equal(layout.brand.background, 'cyan');
  assert.equal('label' in layout.brand, false);
  assert.equal('limits' in layout.brand, false);
  assert.equal('unknown' in layout.brand, false);
  assert.equal('x' in layout.hero, false);
  assert.equal(layout.hero.animationEnabled, false);
  assert.equal('background' in layout.hero, false);
  assert.equal('evil' in layout, false);
  assert.equal(JSON.stringify(layout).includes('private-session'), false);
});

test('el estado OAuth enviado a UI excluye openId, scope, callback y secretos', () => {
  const auth = publicTikTokAuthStatus({ configured: true, connected: true, pending: false, state: 'authorized', username: '@lirien', openId: 'openid-secret', scope: 'user.info', expiresAt: 1234, callbackUrl: 'https://local/callback?code=secret', clientSecret: 'client-secret' });
  assert.deepEqual(auth, { configured: true, connected: true, pending: false, state: 'authorized', username: '@lirien', expiresAt: 1234 });
  assert.equal(JSON.stringify(auth).includes('secret'), false);
});

test('el canal IPC quita IDs/secretos anidados y los errores públicos no exponen detalle', () => {
  const ipc = safeRendererEventData({
    connected: true, roomId: 'room-secret', sessionId: 'session-secret', openId: 'openid-secret', callbackUrl: 'https://local/secret', unexpected: 'top-secret',
    message: 'Conectado con Bearer credential-secret-value', music: { sessionId: 'nested-secret', access_token: 'token-secret', musicVolume: 0.2, devicePassword: 'private', nested: { credentialDump: 'hidden' } },
    auth: { connected: true, unexpected: 'question-secret', nested: { providerPayload: 'private' } },
  });
  assert.deepEqual(ipc, { connected: true, message: 'Conectado con Bearer [redacted]', music: { musicVolume: 0.2 }, auth: { connected: true } });
  assert.equal(publicOverlayError('Bearer credential-secret'), 'Error del servidor del overlay.');
  const serialized = JSON.stringify({ ipc, error: publicOverlayError('Bearer credential-secret') });
  for (const privateValue of ['credential-secret', 'top-secret', 'devicePassword', 'credentialDump', 'providerPayload', 'question-secret', 'session-secret']) {
    assert.equal(serialized.includes(privateValue), false, `IPC exposes ${privateValue}`);
  }
});

test('diagnósticos IPC hashean IDs de sesión y usuario y proyectan estados/campos admitidos', () => {
  const diagnostics = publicDiagnostics({
    generatedAt: 100,
    eventStats: { received: 1, processed: 1, duplicatesIgnored: 0, failed: 0, countsByType: { gift: 1 }, recentEvents: [{ eventId: 'raw-event-id', eventType: 'gift', source: 'tiktok', userId: 'raw-user-id', receivedAt: 10, state: 'processed', durationMs: 2 }] },
    sessionCounts: { COMPLETED: 1, EVIL: 999 },
    activeSession: { sessionId: 'raw-session-id', userId: 'raw-user-id', displayName: '@private-alias', eventType: 'gift', state: 'SPEAKING', question: 'private-question', startedAt: 20 },
    waiting: [{ sessionId: 'waiting-session-id', userId: 'waiting-user-id', displayName: 'private-name', eventType: 'gift', state: 'WAITING', queuePosition: 1 }],
    sessionsRecent: [{ sessionId: 'recent-session-id', userId: 'recent-user-id', displayName: '@not-for-ipc', eventType: 'gift', state: 'COMPLETED', result: 'COMPLETED', createdAt: 1, ttsStatus: 'ok' }],
    transitions: [{ sessionId: 'raw-session-id', from: 'ACTIVE', to: 'SPEAKING', at: 22, question: 'private-question' }],
    connectionErrors: [{ at: 23, code: 'LIVE_CONNECTOR_ERROR', secret: 'private-secret' }],
    ttsActive: true,
    lastPresented: { sessionId: 'raw-session-id', userId: 'raw-user-id', displayedAt: 24, cardCount: 2, secret: 'private-secret' },
  });
  assert.match(diagnostics.activeSession.sessionId, /^sid_[a-f0-9]{12}$/);
  assert.match(diagnostics.activeSession.userId, /^usr_[a-f0-9]{12}$/);
  assert.equal(diagnostics.activeSession.displayName.includes('private-alias'), false);
  assert.equal(diagnostics.sessionsRecent[0].ttsStatus, 'ok');
  const ttsStatuses = publicDiagnostics({ sessionsRecent: [{ sessionId: 'active', ttsStatus: 'active' }, { sessionId: 'done', ttsStatus: 'completed' }] }).sessionsRecent.map((item) => item.ttsStatus);
  assert.deepEqual(ttsStatuses, ['active', 'completed']);
  assert.equal(diagnostics.sessionCounts.EVIL, undefined);
  assert.equal(diagnostics.lastPresented.sessionId, diagnostics.transitions[0].sessionId);
  const serialized = JSON.stringify(diagnostics);
  for (const privateValue of ['raw-session-id', 'waiting-session-id', 'recent-session-id', 'raw-user-id', 'private-alias', 'private-name', 'private-question', 'raw-event-id', 'private-secret']) {
    assert.equal(serialized.includes(privateValue), false, `diagnostics expose ${privateValue}`);
  }
});

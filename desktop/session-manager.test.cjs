'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSessionManager } = require('./session-manager.cjs');

test('valida el recorrido de estados y libera el turno al completar', () => {
  let now = 100;
  const manager = createSessionManager({ now: () => now, idFactory: () => 's1' });
  const session = manager.create({ eventType: 'follow', userId: 'uid-1', displayName: '@ana' });
  assert.equal(session.state, 'VALIDATED');
  assert.equal(manager.transition('s1', 'WAITING', { timeoutMs: 500 }).ok, true);
  now += 20;
  assert.equal(manager.transition('s1', 'ACTIVE', { timeoutMs: 1000 }).ok, true);
  assert.equal(manager.activeSessionId, 's1');
  assert.equal(manager.transition('s1', 'PROCESSING', { timeoutMs: 300 }).ok, true);
  assert.equal(manager.transition('s1', 'SPEAKING', { timeoutMs: 400 }).ok, true);
  assert.equal(manager.transition('s1', 'COMPLETED', { result: 'completed' }).ok, true);
  assert.equal(manager.activeSessionId, undefined);
  assert.equal(manager.get('s1').state, 'COMPLETED');
});

test('rechaza transiciones inválidas y no permite dos sesiones ACTIVE', () => {
  const manager = createSessionManager({ idFactory: (() => { let i = 0; return () => `s${++i}`; })() });
  manager.create({ displayName: '@uno' });
  manager.create({ displayName: '@dos' });
  assert.equal(manager.transition('s1', 'SPEAKING').ok, false);
  assert.equal(manager.transition('s1', 'ACTIVE').ok, true);
  assert.equal(manager.transition('s2', 'ACTIVE').ok, false);
  manager.transition('s1', 'COMPLETED');
  assert.equal(manager.transition('s1', 'WAITING').ok, false, 'una sesión terminal no puede reingresar a la cola');
  manager.transition('s2', 'WAITING');
  assert.equal(manager.transition('s2', 'ACTIVE').ok, true);
  assert.equal(manager.activeSessionId, 's2');
  assert.equal(manager.transition('s1', 'FAILED').ok, false);
  assert.equal(manager.transition('s2', 'COMPLETED').ok, true);
});

test('el deadline máximo de sesión prevalece sobre renovaciones de timeout por fase', () => {
  let now = 1000;
  const manager = createSessionManager({ now: () => now, idFactory: () => 'hard-limit' });
  manager.create({ displayName: '@usuario' });
  manager.transition('hard-limit', 'ACTIVE', { hardTimeoutMs: 500 });
  manager.transition('hard-limit', 'PROCESSING', { timeoutMs: 400 });
  now += 300;
  manager.transition('hard-limit', 'SPEAKING', { timeoutMs: 400 });
  now += 201;
  const [expired] = manager.expired();
  assert.equal(expired.sessionId, 'hard-limit');
  assert.equal(expired.timeoutKind, 'session-max');
});

test('el historial de sesiones terminales se poda al superar su límite', () => {
  let nextId = 0;
  const manager = createSessionManager({ idFactory: () => `history-${++nextId}`, maxHistory: 20 });
  for (let index = 0; index < 30; index += 1) {
    const session = manager.create({ displayName: `@${index}` });
    manager.transition(session.sessionId, 'FAILED', { errorCode: 'TEST' });
  }
  assert.equal(manager.snapshot().sessions.length, 20);
  assert.equal(manager.snapshot().counts.FAILED, 30);
});

test('detecta sesiones vencidas por fase y conserva posición de la cola', () => {
  let now = 1000;
  const manager = createSessionManager({ now: () => now, idFactory: (() => { let i = 0; return () => `s${++i}`; })() });
  manager.create({ displayName: '@uno' });
  manager.create({ displayName: '@dos' });
  manager.transition('s1', 'WAITING', { timeoutMs: 500 });
  manager.transition('s2', 'WAITING', { timeoutMs: 500 });
  manager.updateQueue([{ sessionId: 's1' }, { sessionId: 's2' }]);
  assert.equal(manager.get('s2').queuePosition, 2);
  now += 501;
  assert.deepEqual(manager.expired().map((session) => session.sessionId), ['s1', 's2']);
  manager.expired().forEach((session) => manager.transition(session.sessionId, 'EXPIRED', { errorCode: 'QUEUE_WAIT_TIMEOUT' }));
  assert.equal(manager.snapshot().counts.EXPIRED, 2);
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { normalizeVolume, sanitizeText, canStartTestSpeech, windowsRateFromSpeed, createTtsService } = require('./tts.cjs');

function fakeSpawnFactory() {
  const children = [];
  let active = 0;
  let maxActive = 0;
  const spawnProcess = (command, args) => {
    const child = new EventEmitter();
    child.stderr = new EventEmitter();
    child.killed = false;
    child.command = command;
    child.args = args;
    child.kill = () => {
      if (!child.killed) {
        child.killed = true;
        setImmediate(() => child.emit('close', null));
      }
      return true;
    };
    child.once('close', () => { active = Math.max(0, active - 1); });
    active += 1;
    maxActive = Math.max(maxActive, active);
    children.push(child);
    return child;
  };
  return { children, spawnProcess, getMaxActive: () => maxActive };
}

function waitFor(predicate, timeoutMs = 200) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (predicate()) return resolve();
      if (Date.now() - started > timeoutMs) return reject(new Error('Timeout esperando condición de prueba.'));
      setImmediate(tick);
    };
    tick();
  });
}

test('normaliza volumen TTS entre 0 y 1', () => {
  assert.equal(normalizeVolume(-1), 0);
  assert.equal(normalizeVolume(0.65), 0.65);
  assert.equal(normalizeVolume(5), 1);
  assert.equal(normalizeVolume('invalido'), 1);
});

test('sanitiza texto antes de enviarlo al motor TTS', () => {
  assert.equal(sanitizeText('  Hola\n\nLIRIEN\u0000  '), 'Hola LIRIEN');
  assert.equal(sanitizeText(''), '');
});

test('la prueba de voz solo inicia cuando no hay sesión, cola ni reproducción activa', () => {
  assert.deepEqual(canStartTestSpeech({ voice: 'local' }), { ok: true });
  assert.equal(canStartTestSpeech({ voice: 'local', sessionActive: true }).ok, false);
  assert.equal(canStartTestSpeech({ voice: 'local', queuedSessions: 1 }).ok, false);
  assert.equal(canStartTestSpeech({ voice: 'local', ttsActive: true }).ok, false);
  assert.equal(canStartTestSpeech({ voice: 'silent' }).error, 'El modo de voz está configurado como silencioso.');
});

test('convierte speed 80–220 al Rate -10–10 de System.Speech, incluidos los extremos', () => {
  assert.equal(windowsRateFromSpeed(80), -10);
  assert.equal(windowsRateFromSpeed(150), 0);
  assert.equal(windowsRateFromSpeed(220), 10);
  assert.equal(windowsRateFromSpeed(500), 10);
});

test('la rama Windows usa speed, volumen y salida PowerShell System.Speech', async () => {
  const fake = fakeSpawnFactory();
  const service = createTtsService({ platform: 'win32', spawnProcess: fake.spawnProcess });
  const pending = service.speak('Prueba segura', { speed: 220, volume: 0.65, owner: 'reading' });
  assert.equal(fake.children.length, 1);
  const command = fake.children[0];
  assert.equal(command.command, 'powershell.exe');
  const script = command.args.at(-1);
  assert.match(script, /\$speaker\.Rate = 10/);
  assert.match(script, /\$speaker\.Volume = 65/);
  assert.match(script, /System\.Speech\.Synthesis\.SpeechSynthesizer/);
  command.emit('close', 0);
  assert.deepEqual(await pending, { ok: true, engine: 'powershell.exe' });
  assert.equal(service.status().active, false);
});

test('Windows conserva la velocidad por defecto en cero y privilegia rate explícito solo si se suministra', async () => {
  const fake = fakeSpawnFactory();
  const service = createTtsService({ platform: 'win32', spawnProcess: fake.spawnProcess });
  const pending = service.speak('Lectura', { speed: 150, volume: 1 });
  assert.match(fake.children[0].args.at(-1), /\$speaker\.Rate = 0/);
  fake.children[0].emit('close', 0);
  await pending;
  const second = service.speak('Lectura', { speed: 220, rate: -3, volume: 1 });
  assert.match(fake.children[1].args.at(-1), /\$speaker\.Rate = -3/);
  fake.children[1].emit('close', 0);
  await second;
});

test('el servicio no solapa procesos y mantiene ocupado hasta recibir close tras detener', async () => {
  const fake = fakeSpawnFactory();
  const service = createTtsService({ platform: 'win32', spawnProcess: fake.spawnProcess });
  const first = service.speak('Uno', { owner: 'reading' });
  assert.equal(service.status().active, true);
  assert.deepEqual(await service.speak('Dos', { owner: 'reading' }), { ok: false, error: 'TTS_BUSY' });
  service.stop({ reason: 'TTS_CANCELLED' });
  assert.equal(service.status().active, true);
  const firstResult = await first;
  assert.equal(firstResult.error, 'TTS_CANCELLED');
  assert.equal(service.status().active, false);
  assert.equal(fake.getMaxActive(), 1);
});

test('la voz puede usar la misma instancia después de un cierre y libera su exclusividad', async () => {
  const fake = fakeSpawnFactory();
  const service = createTtsService({ platform: 'win32', spawnProcess: fake.spawnProcess });
  const first = service.speak('Primera', { owner: 'reading' });
  fake.children[0].emit('close', 0);
  assert.equal((await first).ok, true);
  const second = service.speak('Segunda', { owner: 'test' });
  await waitFor(() => fake.children.length === 2);
  fake.children[1].emit('close', 0);
  assert.equal((await second).ok, true);
  assert.equal(service.status().active, false);
});

test('instancias TTS independientes no comparten estado de reproducción', async () => {
  const firstFake = fakeSpawnFactory();
  const secondFake = fakeSpawnFactory();
  const firstService = createTtsService({ platform: 'win32', spawnProcess: firstFake.spawnProcess });
  const secondService = createTtsService({ platform: 'win32', spawnProcess: secondFake.spawnProcess });
  const first = firstService.speak('Servicio uno', { owner: 'reading' });
  assert.equal(firstService.status().active, true);
  assert.equal(secondService.status().active, false);
  const second = secondService.speak('Servicio dos', { owner: 'reading' });
  assert.equal(secondFake.children.length, 1);
  assert.equal(secondService.status().active, true);
  firstFake.children[0].emit('close', 0);
  secondFake.children[0].emit('close', 0);
  assert.equal((await first).ok, true);
  assert.equal((await second).ok, true);
  assert.equal(firstService.status().active, false);
  assert.equal(secondService.status().active, false);
});

test('un error del proceso TTS conserva ownership hasta close', async () => {
  const fake = fakeSpawnFactory();
  const service = createTtsService({ platform: 'win32', spawnProcess: fake.spawnProcess });
  const first = service.speak('Uno', { owner: 'reading' });
  fake.children[0].emit('error', new Error('spawn error'));
  assert.equal(service.status().active, true);
  assert.deepEqual(await service.speak('Dos', { owner: 'reading' }), { ok: false, error: 'TTS_BUSY' });
  fake.children[0].emit('close', -1);
  assert.deepEqual(await first, { ok: false, error: 'spawn error' });
  assert.equal(service.status().active, false);
});

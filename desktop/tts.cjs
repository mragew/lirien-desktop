'use strict';

const { spawn } = require('node:child_process');
const nodeProcess = require('node:process');

const DEFAULT_TEXT = 'LIRIEN está lista para responder.';
const DEFAULT_SPEED = 155;
let requestSequence = 0;

function sanitizeText(value) {
  return String(value || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1200);
}

function normalizeVolume(value = 1) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 1;
}

function normalizeSpeed(value = DEFAULT_SPEED) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(80, Math.min(220, number)) : DEFAULT_SPEED;
}

function windowsRateFromSpeed(speed = DEFAULT_SPEED) {
  const clamped = normalizeSpeed(speed);
  return Math.max(-10, Math.min(10, Math.round(-10 + ((clamped - 80) * 20 / 140))));
}

function windowsRate(options = {}) {
  const explicit = Number(options.rate);
  if (options.rate !== undefined && options.rate !== null && Number.isFinite(explicit)) return Math.max(-10, Math.min(10, Math.round(explicit)));
  return windowsRateFromSpeed(options.speed ?? DEFAULT_SPEED);
}

function canStartTestSpeech({ voice, sessionActive, queuedSessions, ttsActive } = {}) {
  if (voice === 'silent') return { ok: false, error: 'El modo de voz está configurado como silencioso.' };
  if (sessionActive || Number(queuedSessions) > 0 || ttsActive) return { ok: false, error: 'No se puede probar la voz mientras hay una lectura o reproducción activa.' };
  return { ok: true };
}

function getAbortReason(signal) {
  const reason = String(signal?.reason || '');
  return ['TTS_TIMEOUT', 'TTS_PREEMPTED', 'TTS_CANCELLED'].includes(reason) ? reason : 'TTS_CANCELLED';
}

function createTtsService({ platform = nodeProcess.platform, spawnProcess = spawn } = {}) {
  let activeRequest;

  function release(request) {
    if (request.released) return;
    request.released = true;
    if (request.signal && request.abortListener) request.signal.removeEventListener('abort', request.abortListener);
    if (activeRequest === request) activeRequest = undefined;
    request.releaseResolve();
  }

  function settle(request, result) {
    if (request.settled) return;
    request.settled = true;
    if (request.signal && request.abortListener) request.signal.removeEventListener('abort', request.abortListener);
    request.resolve(result);
  }

  function cancelRequest(request, reason = 'TTS_CANCELLED') {
    if (!request || request.released) return false;
    if (!request.cancelReason) request.cancelReason = reason;
    if (!request.child) {
      settle(request, { ok: false, error: request.cancelReason });
      release(request);
      return true;
    }
    try {
      if (!request.child.killed) request.child.kill();
    } catch {
      // Se conserva la exclusividad hasta recibir close/error del proceso.
    }
    return true;
  }

  function commandFor(cleanText, options) {
    if (platform === 'win32') {
      const rate = windowsRate(options);
      const volume = Math.round(normalizeVolume(options.volume) * 100);
      const escaped = cleanText.replace(/'/g, "''");
      const script = `$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Speech; $speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer; $speaker.Rate = ${rate}; $speaker.Volume = ${volume}; $speaker.Speak('${escaped}'); $speaker.Dispose()`;
      return { command: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script] };
    }
    const command = options.engine || 'espeak';
    const args = ['-v', options.language || 'es', '-s', String(normalizeSpeed(options.speed)), '-a', String(Math.round(normalizeVolume(options.volume) * 200)), cleanText];
    return { command, args };
  }

  function startRequest(cleanText, options) {
    const spec = commandFor(cleanText, options);
    return new Promise((resolve) => {
      let errorText = '';
      const request = {
        id: options.requestId || `tts-${++requestSequence}`,
        owner: options.owner || 'reading',
        child: undefined,
        signal: options.signal,
        abortListener: undefined,
        cancelReason: undefined,
        processError: undefined,
        settled: false,
        released: false,
        resolve,
        releasePromise: undefined,
        releaseResolve: undefined,
      };
      request.releasePromise = new Promise((releaseResolve) => { request.releaseResolve = releaseResolve; });
      activeRequest = request;

      request.abortListener = () => cancelRequest(request, getAbortReason(request.signal));
      if (request.signal?.aborted) {
        request.abortListener();
        return;
      }
      if (request.signal) request.signal.addEventListener('abort', request.abortListener, { once: true });

      try {
        request.child = spawnProcess(spec.command, spec.args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
        request.child.stderr?.on('data', (chunk) => { errorText += String(chunk).slice(0, Math.max(0, 2000 - errorText.length)); });
        request.child.on('error', (error) => {
          request.processError = String(error?.message || 'TTS_PROCESS_ERROR');
        });
        request.child.on('close', (code) => {
          if (!request.settled) {
            settle(request, request.cancelReason || request.processError
              ? { ok: false, error: request.cancelReason || request.processError }
              : code === 0
              ? { ok: true, engine: spec.command }
              : { ok: false, error: errorText.trim() || `El motor TTS terminó con código ${code}.` });
          }
          release(request);
        });
      } catch (error) {
        settle(request, { ok: false, error: String(error?.message || 'TTS_SPAWN_FAILED') });
        release(request);
      }
    });
  }

  function waitForRelease(request, signal) {
    return new Promise((resolve) => {
      let finished = false;
      const finish = (result) => {
        if (finished) return;
        finished = true;
        if (signal && abortListener) signal.removeEventListener('abort', abortListener);
        resolve(result);
      };
      const abortListener = () => finish({ ok: false, error: getAbortReason(signal) });
      if (signal?.aborted) {
        abortListener();
        return;
      }
      if (signal) signal.addEventListener('abort', abortListener, { once: true });
      request.releasePromise.then(() => {
        if (signal?.aborted) finish({ ok: false, error: getAbortReason(signal) });
        else if (activeRequest) finish({ ok: false, error: 'TTS_BUSY' });
        else finish(undefined);
      });
    });
  }

  async function speak(text = DEFAULT_TEXT, options = {}) {
    const cleanText = sanitizeText(text);
    if (!cleanText) return { ok: false, error: 'No hay texto para reproducir.' };
    if (options.voice === 'silent') return { ok: true, skipped: true, reason: 'silent' };
    if (options.signal?.aborted) return { ok: false, error: getAbortReason(options.signal) };

    const current = activeRequest;
    if (current) {
      const owner = options.owner || 'reading';
      if (owner !== 'reading' || current.owner !== 'test') return { ok: false, error: 'TTS_BUSY' };
      cancelRequest(current, 'TTS_PREEMPTED');
      const released = await waitForRelease(current, options.signal);
      if (released) return released;
      if (activeRequest) return { ok: false, error: 'TTS_BUSY' };
    }
    return startRequest(cleanText, options);
  }

  function stop({ owner, reason = 'TTS_CANCELLED' } = {}) {
    const current = activeRequest;
    if (!current) return { ok: true, cancelled: false };
    if (owner && current.owner !== owner) return { ok: false, error: 'TTS_OWNER_MISMATCH' };
    cancelRequest(current, reason);
    return { ok: true, cancelled: true, requestId: current.id };
  }

  function status() {
    return {
      available: platform === 'win32' ? 'powershell-system-speech' : 'espeak-or-espeak-ng',
      platform,
      active: Boolean(activeRequest),
      owner: activeRequest?.owner,
    };
  }

  return { speak, stop, status, canStartTestSpeech };
}

const defaultService = createTtsService();
module.exports = {
  ...defaultService,
  createTtsService,
  sanitizeText,
  normalizeVolume,
  normalizeSpeed,
  windowsRateFromSpeed,
  canStartTestSpeech,
};

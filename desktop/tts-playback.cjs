'use strict';

const TEST_TTS_TEXT = 'LIRIEN está lista para responder.';
let playbackSequence = 0;

function clampTimeout(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(1000, Math.min(180000, number)) : 45000;
}

function createTtsPlaybackCoordinator({ tts, getSettings, getExperienceState, music, emit = () => {}, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  if (!tts || typeof tts.speak !== 'function' || typeof getSettings !== 'function') throw new TypeError('Se requieren tts.speak y getSettings.');
  let activePlayback;

  function safeEmit(type, payload) {
    try { emit(type, payload); } catch {}
  }

  function setMusicDucked(ducked) {
    try { music?.setDucked?.(Boolean(ducked)); } catch {}
  }

  function musicState() {
    try { return music?.getState?.(); } catch { return undefined; }
  }

  function speechSettings(owner, requestId, signal, settings = getSettings()) {
    return { owner, requestId, voice: settings.voice, speed: settings.ttsSpeed, volume: settings.ttsVolume, language: 'es', signal };
  }

  function relayAbortSignal(source, target) {
    if (!source) return () => {};
    const relay = () => target.abort(source.reason || 'TTS_CANCELLED');
    if (source.aborted) relay();
    else source.addEventListener('abort', relay, { once: true });
    return () => source.removeEventListener('abort', relay);
  }

  function claimPlayback(owner, requestId) {
    let resolveDone;
    const playback = {
      id: `${owner}:${requestId}:${++playbackSequence}`,
      requestId,
      owner,
      controller: new AbortController(),
      done: new Promise((resolve) => { resolveDone = resolve; }),
      resolveDone: () => resolveDone(),
    };
    const previous = activePlayback;
    activePlayback = playback;
    if (previous) {
      if (!previous.controller.signal.aborted) previous.controller.abort('TTS_PREEMPTED');
      try { tts.stop?.({ owner: previous.owner, reason: 'TTS_PREEMPTED' }); } catch {}
    }
    setMusicDucked(true);
    safeEmit('ttsStart', { ...(owner === 'test' ? { test: true } : { sessionId: requestId }), music: musicState() });
    return { playback, previous };
  }

  function releasePlayback(playback, { removeRelay = () => {}, timer, timedOut = false, test = false } = {}) {
    removeRelay();
    if (timer !== undefined) clearTimer(timer);
    const ownsPlayback = activePlayback?.id === playback.id;
    if (ownsPlayback) {
      activePlayback = undefined;
      setMusicDucked(false);
      safeEmit('ttsEnd', { ...(test ? { test: true } : { sessionId: playback.requestId }), ...(timedOut ? { timeout: true } : {}), music: musicState() });
    }
    playback.resolveDone();
    return ownsPlayback;
  }

  async function speakReading(text, options = {}) {
    const settings = getSettings();
    if (settings.voice === 'silent' || options.enabled === false) return { ok: true, skipped: true, reason: 'silent' };
    const requestId = String(options.sessionId || `reading-${++playbackSequence}`);
    const { playback, previous } = claimPlayback('reading', requestId);
    const removeRelay = relayAbortSignal(options.signal, playback.controller);
    try {
      if (previous) await previous.done;
      if (activePlayback?.id !== playback.id) return { ok: false, error: 'TTS_PREEMPTED' };
      return await tts.speak(text, speechSettings('reading', requestId, playback.controller.signal, settings));
    } finally {
      releasePlayback(playback, { removeRelay });
    }
  }

  async function test() {
    const settings = getSettings();
    const state = getExperienceState?.() || {};
    const guard = tts.canStartTestSpeech?.({
      voice: settings.voice,
      sessionActive: Boolean(state.activeSession || state.active || activePlayback?.owner === 'reading'),
      queuedSessions: Array.isArray(state.queue) ? state.queue.length : Number(state.queueLength) || 0,
      ttsActive: Boolean(tts.status?.().active || activePlayback),
    }) || { ok: true };
    if (!guard.ok) return guard;

    const requestId = `test-${++playbackSequence}`;
    const { playback } = claimPlayback('test', requestId);
    let timedOut = false;
    const timer = setTimer(() => {
      timedOut = true;
      playback.controller.abort('TTS_TIMEOUT');
      try { tts.stop?.({ owner: 'test', reason: 'TTS_TIMEOUT' }); } catch {}
    }, clampTimeout(settings.ttsTimeoutMs));
    try {
      const result = await tts.speak(TEST_TTS_TEXT, speechSettings('test', requestId, playback.controller.signal, settings));
      return timedOut ? { ok: false, error: 'TTS_TIMEOUT' } : result;
    } catch (error) {
      return { ok: false, error: String(error?.message || (timedOut ? 'TTS_TIMEOUT' : 'TTS_TEST_FAILED')) };
    } finally {
      releasePlayback(playback, { timer, timedOut, test: true });
    }
  }

  function cancelTest() {
    if (activePlayback?.owner !== 'test') return { ok: false, error: 'No hay una prueba TTS activa.' };
    activePlayback.controller.abort('TTS_CANCELLED');
    try { tts.stop?.({ owner: 'test', reason: 'TTS_CANCELLED' }); } catch {}
    return { ok: true, cancelled: true };
  }

  function stop() {
    if (!activePlayback) return { ok: true, cancelled: false };
    const playback = activePlayback;
    playback.controller.abort('TTS_CANCELLED');
    try { tts.stop?.({ owner: playback.owner, reason: 'TTS_CANCELLED' }); } catch {}
    return { ok: true, cancelled: true };
  }

  function status() {
    return { active: Boolean(activePlayback), owner: activePlayback?.owner };
  }

  return { speakReading, test, cancelTest, stop, status };
}

module.exports = { createTtsPlaybackCoordinator, clampTimeout, TEST_TTS_TEXT };

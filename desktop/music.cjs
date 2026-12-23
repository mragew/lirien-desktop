'use strict';

const DEFAULT_TRACK = 'audio/lirien-mystic-business.mp3';
const DEFAULTS = {
  musicEnabled: false,
  musicVolume: 0.18,
  musicDuckedVolume: 0.045,
  musicTrack: DEFAULT_TRACK,
  musicLoop: true,
  musicPlaying: false,
  musicDucked: false,
};

function clampVolume(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : fallback;
}

function normalizeMusicSettings(settings = {}) {
  return {
    ...DEFAULTS,
    ...settings,
    musicEnabled: settings.musicEnabled === true,
    musicVolume: clampVolume(settings.musicVolume, DEFAULTS.musicVolume),
    musicDuckedVolume: clampVolume(settings.musicDuckedVolume, DEFAULTS.musicDuckedVolume),
    musicTrack: String(settings.musicTrack || DEFAULT_TRACK),
    musicLoop: settings.musicLoop !== false,
    musicPlaying: settings.musicPlaying === true,
    musicDucked: settings.musicDucked === true,
  };
}

function createMusicController(initial = {}, emit = () => {}) {
  let state = normalizeMusicSettings(initial);
  const publish = () => {
    const snapshot = { ...state, effectiveVolume: state.musicDucked ? state.musicDuckedVolume : state.musicVolume };
    emit(snapshot);
    return snapshot;
  };
  const update = (patch = {}) => { state = normalizeMusicSettings({ ...state, ...patch }); return publish(); };
  return {
    getState: () => ({ ...state, effectiveVolume: state.musicDucked ? state.musicDuckedVolume : state.musicVolume }),
    setSettings: (patch) => update(patch),
    play: () => update({ musicEnabled: true, musicPlaying: true }),
    pause: () => update({ musicPlaying: false }),
    resume: () => update({ musicEnabled: true, musicPlaying: true }),
    stop: () => update({ musicPlaying: false }),
    setDucked: (ducked) => update({ musicDucked: Boolean(ducked) }),
    normalizeMusicSettings,
  };
}

module.exports = { DEFAULT_TRACK, DEFAULTS, clampVolume, normalizeMusicSettings, createMusicController };

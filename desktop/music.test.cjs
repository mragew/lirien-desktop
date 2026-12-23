'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMusicController, normalizeMusicSettings } = require('./music.cjs');

test('normaliza música desactivada y limita volúmenes', () => {
  const settings = normalizeMusicSettings({ musicVolume: 2, musicDuckedVolume: -1 });
  assert.equal(settings.musicEnabled, false);
  assert.equal(settings.musicVolume, 1);
  assert.equal(settings.musicDuckedVolume, 0);
  assert.equal(settings.musicTrack, 'audio/lirien-mystic-business.mp3');
});

test('play, pause, resume y stop son estados independientes del TTS', () => {
  const events = [];
  const music = createMusicController({}, (state) => events.push(state));
  assert.equal(music.getState().musicPlaying, false);
  music.play();
  assert.equal(music.getState().musicPlaying, true);
  music.pause();
  assert.equal(music.getState().musicPlaying, false);
  music.resume();
  assert.equal(music.getState().musicPlaying, true);
  music.stop();
  assert.equal(music.getState().musicPlaying, false);
  assert.ok(events.length >= 4);
});

test('ducking usa volumen reducido y lo restaura al finalizar TTS', () => {
  const music = createMusicController({ musicVolume: 0.2, musicDuckedVolume: 0.03 });
  music.play();
  assert.equal(music.getState().effectiveVolume, 0.2);
  music.setDucked(true);
  assert.equal(music.getState().effectiveVolume, 0.03);
  music.setDucked(false);
  assert.equal(music.getState().effectiveVolume, 0.2);
});

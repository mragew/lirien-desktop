'use strict';

const { spawn } = require('node:child_process');
const process = require('node:process');

const DEFAULT_TEXT = 'LIRIEN está lista para responder.';
let activeProcess;

function sanitizeText(value) {
  return String(value || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1200);
}

function stop() {
  if (activeProcess && !activeProcess.killed) {
    try { activeProcess.kill(); } catch {}
  }
  activeProcess = undefined;
  return { ok: true };
}

function normalizeVolume(value = 1) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 1;
}

function speak(text = DEFAULT_TEXT, options = {}) {
  const cleanText = sanitizeText(text);
  if (!cleanText) return Promise.resolve({ ok: false, error: 'No hay texto para reproducir.' });
  if (options.voice === 'silent') return Promise.resolve({ ok: true, skipped: true, reason: 'silent' });
  stop();

  return new Promise((resolve) => {
    let command;
    let args;
    if (process.platform === 'win32') {
      const rate = Number(options.rate || 0);
      const volume = Math.round(normalizeVolume(options.volume) * 100);
      const escaped = cleanText.replace(/'/g, "''");
      const script = `$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer; $speaker.Rate = ${Math.max(-10, Math.min(10, rate))}; $speaker.Volume = ${volume}; $speaker.Speak('${escaped}'); $speaker.Dispose()`;
      command = 'powershell.exe';
      args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script];
    } else {
      command = options.engine || 'espeak';
      args = ['-v', options.language || 'es', '-s', String(options.speed || 155), '-a', String(Math.round(normalizeVolume(options.volume) * 200)), cleanText];
    }

    activeProcess = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let errorText = '';
    activeProcess.stderr?.on('data', (chunk) => { errorText += String(chunk); });
    activeProcess.on('error', (error) => { activeProcess = undefined; resolve({ ok: false, error: error.message }); });
    activeProcess.on('close', (code) => {
      activeProcess = undefined;
      resolve(code === 0 ? { ok: true, engine: command } : { ok: false, error: errorText.trim() || `El motor TTS terminó con código ${code}.` });
    });
  });
}

function status() {
  return {
    available: process.platform === 'win32' ? 'powershell-system-speech' : 'espeak-or-espeak-ng',
    platform: process.platform,
    active: Boolean(activeProcess),
  };
}

module.exports = { speak, stop, status, sanitizeText, normalizeVolume };

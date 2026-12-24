'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const process = require('node:process');
const crypto = require('node:crypto');

const DEFAULT_TEXT = 'LIRIEN está lista para responder.';
let activeRequest;
let queue = [];
let requestSequence = 0;

function sanitizeText(value) {
  return String(value || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1200);
}

function normalizeVolume(value = 1) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 1;
}

function normalizeRate(value = 155) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(80, Math.min(220, number)) : 155;
}

function escapeVbs(value) {
  return String(value).replace(/"/g, '""');
}

function createWindowsScript(text, options, mode = 'speak') {
  const voice = escapeVbs(options.voiceName || options.voice || '');
  const language = escapeVbs(options.language || 'es');
  const rate = Math.round((normalizeRate(options.speed) - 150) / 10);
  const volume = Math.round(normalizeVolume(options.volume) * 100);
  if (mode === 'voices') {
    return [
      'Option Explicit',
      'Dim voice, token, i, description, language, first',
      'Set voice = CreateObject("SAPI.SpVoice")',
      'first = True',
      'For i = 0 To voice.GetVoices.Count - 1',
      '  Set token = voice.GetVoices.Item(i)',
      '  description = token.GetDescription',
      '  On Error Resume Next',
      '  language = token.GetAttribute("Language")',
      '  On Error GoTo 0',
      '  If Not first Then WScript.StdOut.Write ","',
      '  WScript.StdOut.Write "{""name"":""" & Replace(description, """""", """""""""") & """,""language"":""" & Replace(language, """""", """""""""") & """}"',
      '  first = False',
      'Next',
      'WScript.StdOut.WriteLine',
    ].join('\r\n');
  }
  return [
    'Option Explicit',
    'Dim voice, token, i, description, lang, wantedVoice, wantedLanguage, foundSpanish',
    'Set voice = CreateObject("SAPI.SpVoice")',
    `wantedVoice = "${voice}"`,
    `wantedLanguage = "${language}"`,
    'foundSpanish = False',
    'If wantedVoice <> "" And LCase(wantedVoice) <> "local" Then',
    '  For i = 0 To voice.GetVoices.Count - 1',
    '    Set token = voice.GetVoices.Item(i)',
    '    description = token.GetDescription',
    '    If InStr(1, LCase(description), LCase(wantedVoice), 1) > 0 Then Set voice.Voice = token: Exit For',
    '  Next',
    'End If',
    'If LCase(wantedLanguage) = "es" Then',
    '  For i = 0 To voice.GetVoices.Count - 1',
    '    Set token = voice.GetVoices.Item(i)',
    '    On Error Resume Next',
    '    lang = token.GetAttribute("Language")',
    '    On Error GoTo 0',
    '    If InStr(1, LCase(lang), "0c0a", 1) > 0 Or InStr(1, LCase(lang), "0a", 1) > 0 Then Set voice.Voice = token: foundSpanish = True: Exit For',
    '  Next',
    '  If Not foundSpanish Then WScript.Echo "No hay una voz española instalada en Windows": WScript.Quit 3',
    'End If',
    `voice.Rate = ${Math.max(-10, Math.min(10, rate))}`,
    `voice.Volume = ${volume}`,
    `voice.Speak "${escapeVbs(text)}", 0`,
  ].join('\r\n');
}

function runWindowsSapi(text, options, mode = 'speak') {
  const suffix = mode === 'voices' ? '-voices' : `-${requestSequence += 1}`;
  const file = path.join(os.tmpdir(), `lirien-sapi-${process.pid}-${crypto.randomBytes(6).toString('hex')}${suffix}.vbs`);
  fs.writeFileSync(file, createWindowsScript(text, options, mode), 'utf8');
  return new Promise((resolve) => {
    const child = spawn('cscript.exe', ['//NoLogo', file], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    if (mode === 'speak') activeRequest = { child, resolve };
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => { stdout += String(chunk); });
    child.stderr?.on('data', (chunk) => { stderr += String(chunk); });
    child.on('error', (error) => { try { fs.rmSync(file, { force: true }); } catch {} if (activeRequest?.child === child) activeRequest = undefined; resolve({ ok: false, error: `No se pudo iniciar SAPI de Windows: ${error.message}` }); });
    child.on('close', (code) => { try { fs.rmSync(file, { force: true }); } catch {} if (activeRequest?.child === child) activeRequest = undefined; resolve(code === 0 ? { ok: true, engine: 'windows-sapi', output: stdout.trim() } : { ok: false, error: stderr.trim() || `SAPI terminó con código ${code}.` }); });
  });
}

function runUnixTts(text, options) {
  return new Promise((resolve) => {
    const command = options.engine || 'espeak';
    const child = spawn(command, ['-v', options.language || 'es', '-s', String(normalizeRate(options.speed)), '-a', String(Math.round(normalizeVolume(options.volume) * 200)), text], { stdio: ['ignore', 'ignore', 'pipe'] });
    activeRequest = { child, resolve };
    let errorText = '';
    child.stderr?.on('data', (chunk) => { errorText += String(chunk); });
    child.on('error', (error) => { if (activeRequest?.child === child) activeRequest = undefined; resolve({ ok: false, error: error.message }); });
    child.on('close', (code) => { if (activeRequest?.child === child) activeRequest = undefined; resolve(code === 0 ? { ok: true, engine: command } : { ok: false, error: errorText.trim() || `El motor TTS terminó con código ${code}.` }); });
  });
}

function pump() {
  if (activeRequest || !queue.length) return;
  const request = queue.shift();
  const runner = process.platform === 'win32' ? runWindowsSapi : runUnixTts;
  runner(request.text, request.options).then(request.resolve).catch((error) => request.resolve({ ok: false, error: error.message })).finally(pump);
}

function speak(text = DEFAULT_TEXT, options = {}) {
  const cleanText = sanitizeText(text);
  if (!cleanText) return Promise.resolve({ ok: false, error: 'No hay texto para reproducir.' });
  if (options.voice === 'silent') return Promise.resolve({ ok: true, skipped: true, reason: 'silent' });
  return new Promise((resolve) => { queue.push({ text: cleanText, options: { ...options, speed: options.speed ?? options.rate } , resolve }); pump(); });
}

function stop() {
  queue.splice(0, queue.length).forEach((request) => request.resolve({ ok: false, cancelled: true, error: 'TTS cancelado.' }));
  if (activeRequest?.child && !activeRequest.child.killed) {
    try { activeRequest.child.kill(); } catch {}
  }
  activeRequest = undefined;
  return { ok: true };
}

async function listVoices() {
  if (process.platform !== 'win32') return { ok: false, voices: [], error: 'El listado de voces instaladas solo está disponible en Windows.' };
  const result = await runWindowsSapi('', {}, 'voices');
  if (!result.ok) return { ok: false, voices: [], error: result.error };
  try {
    const voices = JSON.parse(`[${result.output || ''}]`);
    return { ok: true, voices, spanish: voices.filter((voice) => /0c0a|0a|spanish|español|es-/i.test(`${voice.language} ${voice.name}`)) };
  } catch { return { ok: false, voices: [], error: 'SAPI devolvió un listado de voces no válido.' }; }
}

function status() {
  return { available: process.platform === 'win32' ? 'windows-sapi' : 'espeak-or-espeak-ng', platform: process.platform, active: Boolean(activeRequest), queued: queue.length, supportsVoiceListing: process.platform === 'win32' };
}

module.exports = { speak, stop, status, listVoices, sanitizeText, normalizeVolume, normalizeRate };

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createExperienceEngine } = require('./lirien-experience.cjs');
const { createMaraOracleRuntime } = require('./mara-oracle-runtime.cjs');
const { createAiInterpreter } = require('./lirien-ai-interpreter.cjs');

const cards = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'client/src/data/mara-cards.json'), 'utf8'));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('flujo completo mock: motor local selecciona cartas, Gemini redacta y TTS recibe la respuesta', async () => {
  const readings = [];
  const spoken = [];
  const interpreter = createAiInterpreter({ provider: async ({ reading }) => ({
    title: 'Lectura enriquecida',
    fullText: `Gemini interpreta ${reading.cards.length} carta${reading.cards.length === 1 ? '' : 's'}.`,
    overlayText: 'Interpretación para overlay.',
    shortText: 'Interpretación breve.',
    advice: 'Consejo accionable.',
  }), timeoutMs: 100 });
  const engine = createExperienceEngine({
    cards,
    createAdvancedReading: createMaraOracleRuntime(cards),
    durationMs: 0,
    interpretReading: interpreter,
    onReading: (reading) => readings.push(reading),
    speak: (text) => spoken.push(text),
  });
  engine.handle({ type: 'gift', user: '@ana', gift: 'Rosita', giftId: 'rose-real' }, { cards: 1, cooldownSec: 0, responseMode: 'brief' });
  await wait(20);
  assert.equal(readings.length, 1);
  assert.equal(readings[0].cards.length, 1);
  assert.equal(readings[0].response.aiSource, 'gemini');
  assert.equal(readings[0].response.aiStatus, 'generated');
  assert.equal(readings[0].response.cardSegments.length, 1);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0], 'Interpretación breve.');
});

test('pregunta normal usa Gemini sin seleccionar cartas y conserva el usuario', async () => {
  const social = [];
  const interpreter = createAiInterpreter({ provider: async () => ({ fullText: 'Respuesta empresarial.', shortText: 'Respuesta empresarial.', advice: 'Ordena una acción.' }), timeoutMs: 100 });
  const engine = createExperienceEngine({ cards, durationMs: 0, interpretQuestion: interpreter, onSocialResponse: (response) => social.push(response) });
  engine.handle({ type: 'chat', user: '@pregunta', comment: '¿Cómo está mi empresa según mis redes?', eventId: 'question-flow-1' });
  await wait(20);
  assert.equal(social.length, 1);
  assert.equal(social[0].user, '@pregunta');
  assert.equal(social[0].aiSource, 'gemini');
  assert.equal(social[0].aiStatus, 'generated');
  assert.match(social[0].text, /Respuesta empresarial/);
});

test('fallo de Gemini conserva overlay, cartas y TTS local', async () => {
  const readings = [];
  const spoken = [];
  const interpreter = createAiInterpreter({ provider: async () => { throw new Error('AI_HTTP_503'); }, timeoutMs: 100 });
  const engine = createExperienceEngine({ cards, durationMs: 0, interpretReading: interpreter, onReading: (reading) => readings.push(reading), speak: (text) => spoken.push(text) });
  engine.handle({ type: 'follow', user: '@fallback' });
  await wait(20);
  assert.equal(readings.length, 1);
  assert.equal(readings[0].cards.length, 1);
  assert.equal(readings[0].response.aiSource, 'fallback');
  assert.equal(readings[0].response.aiStatus, 'fallback');
  assert.ok(readings[0].response.fullText.length > 0);
  assert.equal(spoken.length, 1);
});

test('dos lecturas simultáneas conservan readingId, usuario y cartas aislados', async () => {
  const readings = [];
  const interpreter = createAiInterpreter({ provider: async ({ job }) => { await wait(job.user === '@uno' ? 12 : 2); return { fullText: `Respuesta para ${job.user}`, shortText: `Respuesta para ${job.user}`, advice: 'Consejo.' }; }, timeoutMs: 100 });
  const engine = createExperienceEngine({ cards, durationMs: 0, interpretReading: interpreter, onReading: (reading) => readings.push(reading) });
  engine.handle({ type: 'follow', user: '@uno', eventId: 'flow-uno' });
  engine.handle({ type: 'follow', user: '@dos', eventId: 'flow-dos' });
  await wait(40);
  assert.equal(readings.length, 2);
  assert.notEqual(readings[0].readingId, readings[1].readingId);
  for (const reading of readings) {
    assert.match(reading.response.fullText, new RegExp(reading.user.replace('@', '@')));
    assert.equal(reading.cards.length, 1);
  }
});

test('auditoría estática: safeStorage e IPC no exponen la API key al renderer ni al overlay', () => {
  const main = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8');
  const preload = fs.readFileSync(path.join(__dirname, 'preload.cjs'), 'utf8');
  const interpreter = fs.readFileSync(path.join(__dirname, 'lirien-ai-interpreter.cjs'), 'utf8');
  assert.match(main, /safeStorage/);
  assert.match(main, /encryptedApiKey/);
  assert.match(main, /mara:ai-configure/);
  assert.doesNotMatch(preload, /encryptedApiKey|safeStorage|apiKey\s*:/);
  assert.doesNotMatch(interpreter, /console\.(log|error).*apiKey/);
  assert.doesNotMatch(interpreter, /localStorage|sessionStorage/);
});

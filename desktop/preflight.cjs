'use strict';

const fs = require('node:fs');
const path = require('node:path');

const EXPECTED_RULES = {
  follow: { cards: 1, queueMove: 0 },
  taps2000: { cards: 1, queueMove: 0 },
  quiereMe: { cards: 2, queueMove: 0 },
  rosita: { cards: 1, queueMove: 1 },
  rosquilla: { cards: 2, queueMove: 2 },
  corazonManos: { cards: 3, queueMove: 0 },
};

function checkSourceIntegrity(root = path.resolve(__dirname, '..')) {
  const errors = [];
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const cards = JSON.parse(fs.readFileSync(path.join(root, 'client', 'src', 'data', 'mara-cards.json'), 'utf8'));
  const publicRoot = path.join(root, 'client', 'public');
  const builderConfig = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  const experienceSource = fs.readFileSync(path.join(root, 'desktop', 'lirien-experience.cjs'), 'utf8');
  const mainSource = fs.readFileSync(path.join(root, 'desktop', 'main.cjs'), 'utf8');
  if (packageJson.version !== '1.0.4') errors.push(`Versión inesperada: ${packageJson.version}`);
  if (packageJson.name !== 'lirien-desktop') errors.push(`Nombre de paquete inesperado: ${packageJson.name}`);
  if (!builderConfig.includes('client/src/data/mara-cards.json')) errors.push('electron-builder.yml no incluye el catálogo de cartas dentro de app.asar');
  if (cards.length !== 20) errors.push(`Se esperaban 20 cartas y hay ${cards.length}`);
  const ids = new Set();
  for (const card of cards) {
    if (!card.id || ids.has(card.id)) errors.push(`ID de carta duplicado o vacío: ${card.id || '(vacío)'}`);
    ids.add(card.id);
    if (!fs.existsSync(path.join(publicRoot, 'assets', 'cards', `${card.id}.jpg`))) errors.push(`Falta imagen de carta: ${card.id}.jpg`);
  }
  for (const asset of ['assets/lirien-hologram-approved.png', 'assets/branding/agew-mark-logo-reference.png']) {
    if (!fs.existsSync(path.join(publicRoot, asset))) errors.push(`Falta asset público: ${asset}`);
  }
  const musicAsset = path.join(publicRoot, 'audio', 'lirien-mystic-business.mp3');
  if (!fs.existsSync(musicAsset) || fs.statSync(musicAsset).size < 1024) errors.push('Falta o está vacío el asset musical lirien-mystic-business.mp3');
  if (!mainSource.includes("audio/mpeg")) errors.push('El servidor overlay no declara MIME audio/mpeg para la música');
  const contract = fs.readFileSync(path.join(root, 'docs', 'lirien-phase-0-contract.md'), 'utf8');
  const contractLabels = {
    follow: 'Seguir',
    taps2000: '2.000 tap tap',
    quiereMe: 'Quiéreme / Club de fans',
    rosita: 'Rosita',
    rosquilla: 'Rosquilla',
    corazonManos: 'Corazón en las manos',
  };
  for (const [key, rule] of Object.entries(EXPECTED_RULES)) {
    if (!contract.includes(contractLabels[key])) errors.push(`La regla ${key} no aparece en el contrato`);
    if (rule.cards < 1) errors.push(`Cantidad inválida para ${key}`);
  }
  if (!/event\.giftId\s*==\s*null/.test(experienceSource)) errors.push('El motor no exige giftId real antes de generar una lectura');
  if (!mainSource.includes('Autoriza primero la cuenta de TikTok')) errors.push('El catálogo no exige autorización TikTok');
  if (!mainSource.includes('Conecta un LIVE activo antes de cargar el catálogo real')) errors.push('El catálogo no exige LIVE activo');
  if (!mainSource.includes('/api/lirien/health')) errors.push('Falta endpoint público de health del overlay');
  return { ok: errors.length === 0, version: packageJson.version, cardCount: cards.length, rules: Object.keys(EXPECTED_RULES), errors };
}

if (require.main === module) {
  const report = checkSourceIntegrity();
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = report.ok ? 0 : 1;
}

module.exports = { EXPECTED_RULES, checkSourceIntegrity };

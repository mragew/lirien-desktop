'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { persistOverlayLayout } = require('./overlay-layout-store.cjs');

test('persiste el layout en el sistema de archivos real creando el directorio destino', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lirien-layout-store-'));
  try {
    const file = path.join(root, 'user-data', 'lirien-overlay-layout.json');
    const layout = { question: { x: 42, visible: true } };
    assert.equal(persistOverlayLayout(file, layout), true);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), layout);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('devuelve fallo y no aparenta guardado cuando el destino no permite escritura', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lirien-layout-store-error-'));
  try {
    const blocker = path.join(root, 'regular-file');
    fs.writeFileSync(blocker, 'no es un directorio', 'utf8');
    const file = path.join(blocker, 'lirien-overlay-layout.json');
    assert.equal(persistOverlayLayout(file, { question: { x: 42 } }), false);
    assert.equal(fs.existsSync(file), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

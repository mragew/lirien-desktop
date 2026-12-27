'use strict';

const fs = require('node:fs');
const path = require('node:path');

function persistOverlayLayout(filePath, layout) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(layout, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

module.exports = { persistOverlayLayout };

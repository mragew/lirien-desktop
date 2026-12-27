'use strict';

function normalizedPageUrl(value) {
  try {
    const url = new URL(String(value || ''));
    url.search = '';
    url.hash = '';
    return url.href;
  } catch {
    return '';
  }
}

function isTrustedMainRendererEvent(event, expectedUrl) {
  const frame = event?.senderFrame;
  if (!frame || frame.parent !== null) return false;
  const actualUrl = normalizedPageUrl(frame.url);
  const trustedUrl = normalizedPageUrl(expectedUrl);
  return Boolean(actualUrl && trustedUrl && actualUrl === trustedUrl);
}

module.exports = { normalizedPageUrl, isTrustedMainRendererEvent };

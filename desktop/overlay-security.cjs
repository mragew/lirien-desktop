'use strict';

function isAllowedOverlayOrigin(origin, port) {
  if (typeof origin !== 'string' || !origin) return false;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'http:'
      && ['127.0.0.1', 'localhost'].includes(parsed.hostname)
      && Number(parsed.port) === Number(port)
      && !parsed.username
      && !parsed.password
      && parsed.origin === origin;
  } catch {
    return false;
  }
}

function overlayRequestPolicy(request, pathname, port) {
  const origin = request?.headers?.origin;
  if (origin && !isAllowedOverlayOrigin(origin, port)) return { allowed: false, status: 403 };
  const isTestEvent = ['/api/mara/test-event', '/api/lirien/test-event'].includes(pathname);
  const allow = isTestEvent ? 'POST' : 'GET, HEAD';
  if (isTestEvent) {
    if (request?.method !== 'POST') return { allowed: false, status: 405, allow };
    if (!isAllowedOverlayOrigin(origin, port)) return { allowed: false, status: 405, allow };
    if (!/^application\/json(?:\s*;|$)/i.test(String(request?.headers?.['content-type'] || ''))) return { allowed: false, status: 415 };
  } else if (!['GET', 'HEAD'].includes(request?.method)) {
    return { allowed: false, status: 405, allow };
  }
  return { allowed: true };
}

module.exports = { isAllowedOverlayOrigin, overlayRequestPolicy };

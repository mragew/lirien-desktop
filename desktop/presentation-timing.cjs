'use strict';

function resolvePresentationTiming(totalDurationMs, configuredIntervalMs, cardCount) {
  const duration = Number.isFinite(Number(totalDurationMs)) ? Math.max(0, Math.floor(Number(totalDurationMs))) : 0;
  const interval = Number.isFinite(Number(configuredIntervalMs)) ? Math.max(0, Math.floor(Number(configuredIntervalMs))) : 0;
  const count = Number.isFinite(Number(cardCount)) ? Math.max(0, Math.min(3, Math.floor(Number(cardCount)))) : 0;
  if (count === 0) return { cardIntervalMs: 0, cardDurationMs: duration };

  const transitions = count - 1;
  const maxInterval = transitions > 0 ? Math.floor(duration / (2 * transitions)) : 0;
  const cardIntervalMs = Math.min(interval, maxInterval);
  const cardDurationMs = Math.floor((duration - (transitions * cardIntervalMs)) / count);
  return { cardIntervalMs, cardDurationMs };
}

module.exports = { resolvePresentationTiming };

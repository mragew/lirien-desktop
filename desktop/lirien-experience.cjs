'use strict';

const { PRIORITY_RANK } = require('./action-rules.cjs');
const { createSessionManager } = require('./session-manager.cjs');
const BASE_QUESTION = '¿Qué necesita observar esta persona en este momento?';

function clean(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function removeExactQuestion(value, question) {
  const source = clean(value);
  const prompt = clean(question);
  if (!source || !prompt) return source;
  const variants = new Set([prompt, prompt.replace(/^[¿¡\s]+|[¿?¡!.,;:\s]+$/g, '').trim()]);
  let result = source;
  for (const variant of variants) {
    if (!variant) continue;
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const shortVariant = Array.from(variant.matchAll(/[\p{L}\p{N}]/gu)).length <= 2;
    const exactPunctuatedPrompt = variant === prompt && /[¿?¡!]/u.test(prompt);
    if (shortVariant && !exactPunctuatedPrompt) {
      const quotedVariant = `[¿¡]?${escaped}[?!.¡¿,;:]*`;
      for (const [open, close] of [['«', '»'], ['“', '”'], ['‘', '’'], ['"', '"'], ["'", "'"]]) {
        result = result.replace(new RegExp(`${open}${quotedVariant}${close}`, 'giu'), 'tu consulta');
      }
      result = result.replace(new RegExp(`\\(\\s*${quotedVariant}\\s*\\)`, 'giu'), 'tu consulta');
      if (clean(result).toLocaleLowerCase() === variant.toLocaleLowerCase()) result = 'tu consulta';
      continue;
    }
    result = result.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu'), 'tu consulta');
  }
  return result;
}

function sanitizeResponseQuestion(value, question) {
  if (typeof value === 'string') return removeExactQuestion(value, question);
  if (Array.isArray(value)) return value.map((item) => sanitizeResponseQuestion(item, question));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeResponseQuestion(item, question)]));
  return value;
}

function classifyComment(value) {
  const comment = clean(value);
  if (!comment) return { kind: 'empty', priority: 'null', usable: false };
  const normalized = comment
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\p{Extended_Pictographic}\p{S}\p{P}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return { kind: 'trivial', priority: 'null', usable: false };

  const trivial = /^(hola+|hey+|holi+|buenas?|buenas noches|buenos dias|jaja+|jeje+|gracias+|linda|hermosa|saludos|ok|okay|si|no|wow|xd|dale|te amo|me encanta)$/i;
  if (trivial.test(normalized)) return { kind: 'trivial', priority: 'null', usable: false };

  const questionSignal = /\b(que|como|cuando|donde|quien|cual|por que|porque|sera|puedo|debo|tengo|necesito|quiero saber|me gustaria|me ira|que viene|que hago|ayudame)\b/i;
  if (/[?¿]/.test(comment) || questionSignal.test(normalized)) return { kind: 'question', priority: 'low', usable: true };
  return { kind: 'social', priority: 'null', usable: false };
}

function defaultGiftPriority(giftName, rule = {}) {
  if (rule.immediate) return 'immediate';
  const name = clean(giftName).toLocaleLowerCase('es');
  if (name.includes('corazón') || name.includes('corazon')) return 'immediate';
  if (name.includes('rosquilla')) return 'high';
  if (name.includes('rosita') || name.includes('quiéreme') || name.includes('quiereme')) return 'medium';
  return Number(rule.cards) >= 3 ? 'immediate' : Number(rule.cards) >= 1 ? 'medium' : 'null';
}

function socialResponseFor(user, comment, inviteFollow = false) {
  const greetings = [
    `Hola ${user}, ¿cómo estás? Espero que tu camino avance con claridad y éxito.`,
    `Qué gusto tenerte aquí, ${user}. LIRIEN te acompaña cuando quieras compartir una pregunta.`,
    `Gracias por estar presente, ${user}. A veces una buena pregunta también abre un nuevo camino.`,
    `Bienvenido a este espacio, ${user}. Observa, participa y deja que la conversación encuentre su momento.`,
  ];
  const invitations = [
    'Si quieres participar en una lectura, puedes seguir la cuenta y compartir tu pregunta.',
    'Cuando quieras recibir una lectura, puedes seguir a LIRIEN y dejar tu pregunta en el chat.',
  ];
  const base = greetings[Math.floor(Math.random() * greetings.length)];
  return { kind: 'social', user, comment, priority: 'null', inviteFollow, text: inviteFollow ? `${base} ${invitations[Math.floor(Math.random() * invitations.length)]}` : base };
}

function baseQuestionResponseFor(user, comment) {
  const responses = [
    `Gracias por compartir tu pregunta, ${user}. Antes de decidir, observa qué mensaje quieres transmitir y qué paso concreto puedes ordenar hoy.`,
    `Tu pregunta merece claridad, ${user}. Revisa el contexto, identifica lo que sí puedes controlar y empieza por una acción pequeña y coherente.`,
    `LIRIEN recibe tu pregunta, ${user}. Hay respuestas que comienzan cuando alineas tu intención con la forma en que estás actuando.`,
  ];
  return { kind: 'question', user, comment, priority: 'low', cards: 0, text: responses[Math.floor(Math.random() * responses.length)] };
}

function createExperienceEngine(options = {}) {
  const cards = Array.isArray(options.cards) ? options.cards : [];
  const actions = options.actions || {};
  const onReading = typeof options.onReading === 'function' ? options.onReading : () => {};
  const onReadingEnd = typeof options.onReadingEnd === 'function' ? options.onReadingEnd : () => {};
  const onPresentationEnd = typeof options.onPresentationEnd === 'function' ? options.onPresentationEnd : () => {};
  const onSessionChange = typeof options.onSessionChange === 'function' ? options.onSessionChange : () => {};
  const onSocialResponse = typeof options.onSocialResponse === 'function' ? options.onSocialResponse : () => {};
  const createAdvancedReading = typeof options.createAdvancedReading === 'function' ? options.createAdvancedReading : undefined;
  const interpretReading = typeof options.interpretReading === 'function' ? options.interpretReading : undefined;
  const speak = typeof options.speak === 'function' ? options.speak : () => undefined;
  const hasSpeaker = typeof options.speak === 'function';
  const stopSpeaking = typeof options.stopSpeaking === 'function' ? options.stopSpeaking : () => {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const sessions = options.sessionManager || createSessionManager({ now, onTransition: (session, previousState) => onSessionChange(session, previousState) });
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => ({
    durationMs: options.durationMs ?? 1200,
    socialCooldownSec: options.socialCooldownSec ?? 18,
    socialInviteRate: options.socialInviteRate ?? 0.25,
    autoResponse: true,
    fanClubEnabled: true,
    queueWaitTimeoutMs: options.queueWaitTimeoutMs ?? 120000,
    aiTimeoutMs: options.aiTimeoutMs ?? 10000,
    ttsTimeoutMs: options.ttsTimeoutMs ?? 30000,
    maxSessionMs: options.maxSessionMs ?? 60000,
  });
  function settings() { return getSettings() || {}; }
  function timeout(name, fallback) { const value = Number(settings()[name]); return Number.isFinite(value) && value > 0 ? value : fallback; }
  const queue = [];
  const questions = new Map();
  const eligibleUsers = new Map();
  const cooldowns = new Map();
  let selectionBag = [];
  let activeJob;
  let cursor = 0;
  let tapCount = 0;
  let watchdogTimer;
  let presentationTimer;
  let presentationOpen = false;
  let presentedSessionId;
  let lastPresentedReading;
  let anonymousIdentityCounter = 0;
  const cancelledIds = new Set();

  function identityFor(input = {}) {
    const user = clean(typeof input === 'string' ? input : input.user || input.username) || '@usuario';
    const userId = typeof input === 'object' && input.userId != null ? String(input.userId) : undefined;
    const userKey = typeof input === 'object' && input.userKey ? String(input.userKey) : userId ? `id:${userId}` : `unidentified:${String(input.eventId || `local-${++anonymousIdentityCounter}`)}`;
    return { user, userId, userKey };
  }

  function rememberUser(input) {
    const identity = identityFor(input);
    if (identity.user !== '@usuario') eligibleUsers.set(identity.userKey, identity);
    while (eligibleUsers.size > 30) eligibleUsers.delete(eligibleUsers.keys().next().value);
    return identity;
  }

  function actionFor(id, fallback) {
    return { ...(actions[id] || fallback), enabled: actions[id]?.enabled !== false };
  }

  function chooseEligibleUser(fallback) {
    const pool = [...eligibleUsers.values()].filter((identity) => identity.user && identity.user !== '@usuario');
    if (!pool.length) return identityFor(fallback?.user ? fallback : clean(fallback) || '@usuario.demo');
    selectionBag = selectionBag.filter((key) => eligibleUsers.has(key) && pool.some((identity) => identity.userKey === key));
    if (!selectionBag.length) selectionBag = pool.map((identity) => identity.userKey);
    const index = Math.floor(Math.random() * selectionBag.length);
    const selectedKey = selectionBag.splice(index, 1)[0];
    return eligibleUsers.get(selectedKey) || pool[0];
  }

  function onCooldown(key, seconds) {
    const currentTime = now();
    for (const [cooldownKey, until] of cooldowns) if (until <= currentTime) cooldowns.delete(cooldownKey);
    const until = cooldowns.get(key) || 0;
    if (until > currentTime) return true;
    cooldowns.set(key, currentTime + Math.max(0, Number(seconds) || 0) * 1000);
    while (cooldowns.size > 5000) cooldowns.delete(cooldowns.keys().next().value);
    return false;
  }

  function questionFor(identity, action, fallback) {
    if (action?.questionMode === 'random') {
      const variants = [
        '¿Qué necesita observar esta persona en este momento?',
        '¿Qué energía está pidiendo atención hoy?',
        '¿Cuál es el siguiente paso que puede ordenar su camino?',
      ];
      return variants[Math.floor(Math.random() * variants.length)];
    }
    return questions.get(identity.userKey) || fallback;
  }

  function chooseCards(count) {
    if (!cards.length) return [];
    const result = [];
    for (let index = 0; index < count; index += 1) result.push(cards[(cursor + index) % cards.length]);
    cursor = (cursor + count) % cards.length;
    return result;
  }

  function buildText(job, selected) {
    const names = selected.map((card) => card.name).join(' · ');
    const meanings = selected.map((card) => clean(card.centralMeaning || card.baseAdvice)).join(' Luego, ');
    const advice = clean(selected.map((card) => card.baseAdvice || card.centralMeaning).join(' '));
    const cardSegments = selected.map((card) => ({ name: card.name, position: '', orientation: 'upright', meaning: clean(card.centralMeaning || card.baseAdvice), advice: clean(card.baseAdvice || card.centralMeaning) }));
    const question = clean(job.question || BASE_QUESTION);
    const title = selected.length === 3 ? 'LECTURA PROFUNDA' : selected.length === 2 ? 'DOS CARTAS' : 'UNA CARTA';
    const text = selected.length === 1
      ? `${question} ${selected[0].name} señala ${meanings}. ${advice}`
      : selected.length === 2
        ? `${question} ${selected[0].name} muestra ${meanings}. En conjunto, ambas cartas piden observar la relación entre lo que ocurre y el siguiente paso. ${advice}`
        : `${question} ${selected[0].name}, ${selected[1].name} y ${selected[2].name} construyen una lectura profunda: ${meanings}. Integra el contexto, la tensión y la acción posible antes de decidir. ${advice}`;
    const gratitude = job.giftId || job.gift ? 'Gracias por enviar este regalo y apoyar el proyecto de LIRIEN. Tu participación ayuda a que este espacio siga creciendo.' : '';
    const fullText = clean([text, gratitude].filter(Boolean).join(' '));
    const shortText = (job.responseMode || settings().responseMode) === 'brief' ? `${fullText.split(/(?<=[.!?])\s+/)[0]}.` : fullText.slice(0, 420);
    return { title, cardNames: names, cardSegments, gratitude, shortText, fullText };
  }

  function updateQueuePositions() { sessions.updateQueue(queue); }

  function scheduleWatchdog() {
    if (watchdogTimer) return;
    watchdogTimer = setInterval(checkWatchdog, Math.max(50, Number(options.watchdogIntervalMs) || 100));
    watchdogTimer.unref?.();
  }

  function ensureCurrent(sessionId, controller) {
    return Boolean(activeJob && activeJob.sessionId === sessionId && activeJob.controller === controller && !controller.signal.aborted && !cancelledIds.has(sessionId));
  }

  function endActive(job, state, reasonCode, error, details = {}) {
    if (!job || activeJob?.sessionId !== job.sessionId) return false;
    activeJob = undefined;
    if (job.controller && !job.controller.signal.aborted) job.controller.abort(reasonCode || 'session-finished');
    if (job.watchdogPhase === 'SPEAKING') {
      try { stopSpeaking(); } catch { /* el fallo al detener el audio no retiene el turno */ }
    }
    const completionPatch = { ...details };
    if (state === 'COMPLETED') sessions.transition(job.sessionId, 'COMPLETED', { ...completionPatch, result: 'completed' });
    else if (state === 'FAILED') sessions.transition(job.sessionId, 'FAILED', { ...completionPatch, errorCode: reasonCode || 'SESSION_FAILED' });
    else if (state === 'EXPIRED') sessions.transition(job.sessionId, 'EXPIRED', { ...completionPatch, errorCode: reasonCode || 'SESSION_TIMEOUT' });
    else sessions.transition(job.sessionId, 'CANCELLED', { ...completionPatch, errorCode: reasonCode || 'SESSION_CANCELLED' });
    onReadingEnd({ queueLength: queue.length, sessionId: job.sessionId, state, reasonCode, errorCode: error?.code });
    updateQueuePositions();
    if (queue.length) processNext();
    return true;
  }

  function failQueuedSession(job, state, reasonCode) {
    const index = queue.findIndex((candidate) => candidate.sessionId === job.sessionId);
    if (index >= 0) queue.splice(index, 1);
    sessions.transition(job.sessionId, state, { errorCode: reasonCode });
    updateQueuePositions();
  }

  function expireJob(job, reasonCode) {
    if (activeJob?.sessionId === job.sessionId) {
      job.watchdogPhase = job.state || job.watchdogPhase;
      endActive(job, 'EXPIRED', reasonCode);
      return;
    }
    failQueuedSession(job, 'EXPIRED', reasonCode);
  }

  function checkWatchdog() {
    for (const session of sessions.expired(now())) {
      const job = activeJob?.sessionId === session.sessionId
        ? activeJob
        : queue.find((candidate) => candidate.sessionId === session.sessionId);
      if (!job) continue;
      const code = session.state === 'WAITING' ? 'QUEUE_WAIT_TIMEOUT' : session.timeoutKind === 'session-max' ? 'SESSION_MAX_TIMEOUT' : session.state === 'PROCESSING' ? 'AI_PROCESSING_TIMEOUT' : session.state === 'SPEAKING' ? 'TTS_PLAYBACK_TIMEOUT' : 'SESSION_TIMEOUT';
      expireJob(job, code);
    }
  }

  function cancelActive(reasonCode = 'SESSION_CANCELLED') {
    if (!activeJob) return false;
    const job = activeJob;
    cancelledIds.add(job.sessionId);
    return endActive(job, 'CANCELLED', reasonCode);
  }

  function processNext() {
    if (activeJob || !queue.length) return;
    const job = queue.shift();
    updateQueuePositions();
    const activated = sessions.transition(job.sessionId, 'ACTIVE', { hardTimeoutMs: timeout('maxSessionMs', 60000) });
    if (!activated.ok) {
      failQueuedSession(job, 'FAILED', 'SESSION_ACTIVATION_FAILED');
      processNext();
      return;
    }
    activeJob = { ...job, controller: new AbortController(), watchdogPhase: 'ACTIVE' };
    const currentJob = activeJob;
    try {
      sessions.transition(job.sessionId, 'PROCESSING', { timeoutMs: timeout('aiTimeoutMs', 10000) });
      currentJob.watchdogPhase = 'PROCESSING';
      const advanced = createAdvancedReading ? createAdvancedReading(job.question || BASE_QUESTION, job.cards) : undefined;
      const selectedEntries = advanced?.cards || chooseCards(job.cards).map((card) => ({ card, position: undefined, orientation: 'upright' }));
      const selected = selectedEntries.map((entry) => entry.card || entry);
      const baseResponse = advanced?.response
        ? {
          ...advanced.response,
          cardNames: selected.map((card) => card.name).join(' · '),
          cardSegments: selectedEntries.map(({ card, position, orientation }, index) => ({ name: card.name, position: position?.label || '', orientation: orientation || 'upright', meaning: clean(card.centralMeaning || card.baseAdvice), advice: clean(advanced.response.cardSummaries[index] || card.baseAdvice || card.centralMeaning) })),
        }
        : buildText(job, selected);
      const gratitude = job.giftId || job.gift ? 'Gracias por enviar este regalo y apoyar el proyecto de LIRIEN. Tu participación ayuda a que este espacio siga creciendo.' : '';
      const response = gratitude && !String(baseResponse.fullText || '').includes(gratitude) ? { ...baseResponse, gratitude, fullText: clean(`${baseResponse.fullText || ''} ${gratitude}`) } : { ...baseResponse, gratitude: baseResponse.gratitude || '' };
      const reading = { ...job, sessionId: job.sessionId, animationIntensity: settings().animationIntensity || 'standard', domain: advanced?.domain, spread: advanced?.spread, positions: advanced?.positions, focus: advanced?.focus, cautions: advanced?.cautions, cards: selected, cardDetails: selectedEntries, response, responseSource: 'local', queueLength: queue.length, active: true, sessionState: 'PROCESSING' };
      const emitReading = (finalResponse, aiStatus = 'local', aiTelemetry = {}) => {
        if (!ensureCurrent(job.sessionId, currentJob.controller)) return;
        const safeResponse = sanitizeResponseQuestion(finalResponse, job.question);
        const finalReading = { ...reading, response: safeResponse, responseSource: aiStatus, sessionState: 'SPEAKING' };
        try {
          const previousPresentedId = presentationOpen ? presentedSessionId : undefined;
          if (presentationTimer) clearTimeout(presentationTimer);
          presentationTimer = undefined;
          if (previousPresentedId) {
            presentationOpen = false;
            try { onPresentationEnd({ sessionId: previousPresentedId, lastPresentedReading, reasonCode: 'PRESENTATION_REPLACED' }); } catch { /* el fin visual anterior no bloquea la nueva lectura */ }
          }
          onReading(finalReading);
          lastPresentedReading = { sessionId: job.sessionId, user: job.user, userId: job.userId, userKey: job.userKey, eventId: job.eventId, presentedAt: now(), response: safeResponse, cards: selected.map((card) => card.name), aiStatus: aiStatus || 'local' };
          presentedSessionId = job.sessionId;
          const durationMs = Math.max(0, Number(settings().durationMs ?? 12000));
          const cardIntervalMs = Math.max(0, Number(settings().cardIntervalMs ?? 0));
          const recoveryMs = Math.max(0, Number(settings().readingRecoveryMs ?? 0));
          const cardCount = selected.length || 1;
          const visualDuration = durationMs === 0 ? 0 : (durationMs * cardCount) + (cardIntervalMs * Math.max(0, cardCount - 1)) + recoveryMs;
          presentationOpen = true;
          if (visualDuration > 0) {
            const currentPresentedId = job.sessionId;
            presentationTimer = setTimeout(() => {
              if (presentedSessionId !== currentPresentedId || !presentationOpen) return;
              presentationOpen = false;
              presentationTimer = undefined;
              try { onPresentationEnd({ sessionId: currentPresentedId, lastPresentedReading }); } catch { /* diagnóstico visual aislado */ }
            }, visualDuration);
            presentationTimer.unref?.();
          } else {
            presentationOpen = false;
            try { onPresentationEnd({ sessionId: job.sessionId, lastPresentedReading }); } catch { /* diagnóstico visual aislado */ }
          }
        } catch (error) {
          endActive(currentJob, 'FAILED', 'READING_PRESENTATION_FAILED', error);
          return;
        }

        const shouldSpeak = job.tts !== false && hasSpeaker;
        if (shouldSpeak) {
          currentJob.ttsStartedAt = now();
          sessions.transition(job.sessionId, 'SPEAKING', { timeoutMs: timeout('ttsTimeoutMs', 30000), ...aiTelemetry, aiStatus, ttsStatus: 'active', aiCompletedAt: now() });
          currentJob.watchdogPhase = 'SPEAKING';
          currentJob.state = 'SPEAKING';
        }
        if (!shouldSpeak) {
          endActive(currentJob, 'COMPLETED', 'TTS_SKIPPED', undefined, { ...aiTelemetry, aiStatus, ttsStatus: 'skipped' });
          return;
        }
        const currentSettings = settings();
        let speechResult;
        try {
          speechResult = speak((job.responseMode || currentSettings.responseMode) === 'brief' ? safeResponse.shortText : safeResponse.fullText, {
            deep: Boolean(job.deep), enabled: true, sessionId: job.sessionId, signal: currentJob.controller.signal,
          });
        } catch (error) {
          endActive(currentJob, 'FAILED', 'TTS_START_FAILED', error, { ttsStatus: 'failed', ttsErrorCode: error?.code || 'TTS_START_FAILED' });
          return;
        }
        if (speechResult === undefined) {
          endActive(currentJob, 'COMPLETED', 'TTS_SKIPPED', undefined, { ttsStatus: 'skipped' });
          return;
        }
        Promise.resolve(speechResult).then((result) => {
          if (!ensureCurrent(job.sessionId, currentJob.controller)) return;
          if (result && result.ok === false && !result.skipped) {
            endActive(currentJob, 'FAILED', 'TTS_PLAYBACK_FAILED', result.error ? { code: 'TTS_PLAYBACK_FAILED' } : undefined, { ttsStatus: 'failed', ttsErrorCode: 'TTS_PLAYBACK_FAILED', ttsDurationMs: now() - currentJob.ttsStartedAt });
            return;
          }
          endActive(currentJob, 'COMPLETED', result?.skipped ? 'TTS_SKIPPED' : 'TTS_COMPLETED', undefined, { ttsStatus: result?.skipped ? 'skipped' : 'completed', ttsDurationMs: now() - currentJob.ttsStartedAt });
        }).catch((error) => {
          if (ensureCurrent(job.sessionId, currentJob.controller)) endActive(currentJob, 'FAILED', 'TTS_PLAYBACK_FAILED', error, { ttsStatus: 'failed', ttsErrorCode: error?.code || 'TTS_PLAYBACK_FAILED', ttsDurationMs: now() - currentJob.ttsStartedAt });
        });
      };

      if (interpretReading) {
        const aiJob = { ...job, sessionId: job.sessionId };
        const aiReading = { ...job, sessionId: job.sessionId, domain: advanced?.domain, spread: advanced?.spread, positions: advanced?.positions, cards: selected, cardDetails: selectedEntries, sessionState: 'PROCESSING' };
        const context = {
          sessionId: job.sessionId,
          userId: job.userId,
          userKey: job.userKey,
          displayName: job.user,
          reason: job.question || BASE_QUESTION,
          eventId: job.eventId,
          eventType: job.eventType || job.kind,
          ruleId: job.ruleId,
          giftId: job.giftId,
          cards: selected.map((card) => ({ id: card.id, name: card.name, meaning: clean(card.centralMeaning || card.baseAdvice), advice: clean(card.baseAdvice || card.centralMeaning) })),
          cardCount: selected.length,
          state: 'PROCESSING',
        };
        currentJob.aiStartedAt = now();
        Promise.resolve(interpretReading({ job: aiJob, reading: aiReading, fallback: response, context, signal: currentJob.controller.signal }, { signal: currentJob.controller.signal }))
          .then((interpreted) => {
            if (!ensureCurrent(job.sessionId, currentJob.controller)) return;
            const aiStatus = interpreted?.aiStatus || 'fallback';
            emitReading(interpreted?.fullText ? { ...response, ...interpreted } : response, aiStatus, { aiDurationMs: now() - currentJob.aiStartedAt });
          })
          .catch(() => {
            if (ensureCurrent(job.sessionId, currentJob.controller)) {
              emitReading({ ...response, aiStatus: 'fallback', aiSource: 'local' }, 'fallback', { aiDurationMs: now() - currentJob.aiStartedAt });
            }
          });
        return;
      }
      emitReading(response, 'local');
    } catch (error) {
      if (activeJob?.sessionId === job.sessionId) endActive(activeJob, 'FAILED', 'READING_PROCESSING_FAILED', error);
      else {
        sessions.transition(job.sessionId, 'FAILED', { errorCode: 'READING_PROCESSING_FAILED' });
        processNext();
      }
    }
  }

  function priorityValue(priority) { return PRIORITY_RANK[priority] ?? PRIORITY_RANK.low; }

  function reorderQueue() {
    queue.sort((left, right) => {
      const priorityDifference = priorityValue(right.priority) - priorityValue(left.priority);
      return priorityDifference;
    });
    updateQueuePositions();
  }

  function applyQueueMove(job, requestedPositions) {
    const index = queue.indexOf(job);
    const positions = Math.min(queue.length, Math.max(0, Math.floor(Number(requestedPositions) || 0)));
    if (index < 0 || positions === 0) return;
    const jobPriority = priorityValue(job.priority);
    let tierStart = index;
    while (tierStart > 0 && priorityValue(queue[tierStart - 1].priority) === jobPriority) tierStart -= 1;
    const target = Math.max(tierStart, index - positions);
    if (target === index) return;
    queue.splice(index, 1);
    queue.splice(target, 0, job);
    updateQueuePositions();
  }

  function enqueue(job = {}) {
    scheduleWatchdog();
    const normalizedPriority = job.priority === 'immediate' || job.immediate ? 'immediate' : (Object.prototype.hasOwnProperty.call(PRIORITY_RANK, job.priority) ? job.priority : 'low');
    const identity = rememberUser({ user: job.user, userId: job.userId, userKey: job.userKey, eventId: job.eventId });
    const normalizedJob = {
      ...job,
      ...identity,
      eventIds: Array.isArray(job.eventIds) ? [...job.eventIds] : job.eventId ? [String(job.eventId)] : [],
      priority: normalizedPriority,
      enqueuedAt: now(),
    };
    const session = sessions.create({
      sessionId: job.sessionId,
      eventId: job.eventId,
      eventType: job.eventType || job.kind,
      userId: identity.userId,
      userKey: identity.userKey,
      displayName: identity.user,
      reason: job.question,
      ruleId: job.ruleId,
      giftId: job.giftId,
      cards: job.cards,
    });
    normalizedJob.sessionId = session.sessionId;
    if (cancelledIds.has(normalizedJob.sessionId)) cancelledIds.delete(normalizedJob.sessionId);

    if (normalizedJob.immediate && activeJob) {
      queue.unshift(normalizedJob);
      sessions.transition(normalizedJob.sessionId, 'WAITING', { timeoutMs: timeout('queueWaitTimeoutMs', 120000) });
      const previous = activeJob;
      cancelledIds.add(previous.sessionId);
      endActive(previous, 'CANCELLED', 'INTERRUPTED_BY_IMMEDIATE');
      if (activeJob) return { queued: true, active: true, queueLength: queue.length + 1, sessionId: normalizedJob.sessionId };
    } else {
      const existingIndex = queue.findIndex((queuedJob) => queuedJob.userKey === normalizedJob.userKey);
      if (existingIndex >= 0) {
        const existing = queue[existingIndex];
        const previousPriorityValue = priorityValue(existing.priority);
        const incomingPriorityValue = priorityValue(normalizedJob.priority);
        const mergedPriority = incomingPriorityValue >= previousPriorityValue ? normalizedJob.priority : existing.priority;
        const incomingQueueMove = incomingPriorityValue >= previousPriorityValue ? Number(normalizedJob.queueMove) || 0 : 0;
        const mergedJob = {
          ...existing,
          ...normalizedJob,
          priority: mergedPriority,
          cards: Math.max(Number(existing.cards) || 0, Number(normalizedJob.cards) || 0),
          queueMove: incomingPriorityValue > previousPriorityValue
            ? incomingQueueMove
            : Math.max(Number(existing.queueMove) || 0, incomingQueueMove),
          eventIds: [...new Set([...(existing.eventIds || []), ...(normalizedJob.eventIds || [])])],
          enqueuedAt: existing.enqueuedAt,
          sessionId: existing.sessionId,
        };
        queue[existingIndex] = mergedJob;
        sessions.transition(normalizedJob.sessionId, 'CANCELLED', { errorCode: 'COALESCED_INTO_PENDING_SESSION', mergedIntoSessionId: existing.sessionId });
        reorderQueue();
        const moveForCurrentTier = incomingPriorityValue > previousPriorityValue
          ? incomingQueueMove
          : incomingPriorityValue === previousPriorityValue ? normalizedJob.queueMove : 0;
        applyQueueMove(mergedJob, moveForCurrentTier);
        processNext();
        return { queued: true, active: Boolean(activeJob), queueLength: queue.length + (activeJob ? 1 : 0), sessionId: existing.sessionId, coalesced: true };
      }
      queue.push(normalizedJob);
      sessions.transition(normalizedJob.sessionId, 'WAITING', { timeoutMs: timeout('queueWaitTimeoutMs', 120000) });
      reorderQueue();
      applyQueueMove(normalizedJob, normalizedJob.queueMove);
    }
    processNext();
    return { queued: true, active: Boolean(activeJob), queueLength: queue.length + (activeJob ? 1 : 0), sessionId: normalizedJob.sessionId };
  }

  function eventRuleId(event, rule) { return rule?.id || (event.type === 'gift' && event.giftId != null ? `gift-${event.giftId}` : event.type); }
  function withIdentity(event) { return rememberUser(event); }
  function commonJob(event, identity, rule) { return { user: identity.user, userId: identity.userId, userKey: identity.userKey, eventId: event.eventId, eventType: event.type, ruleId: eventRuleId(event, rule) }; }

  function handle(event = {}, rule) {
    const identity = withIdentity(event);
    const user = identity.user;
    const technicalEvents = new Set(['viewers', 'connection', 'reconnect', 'error']);
    if (technicalEvents.has(event.type)) return { handled: true, kind: event.type, technical: true, generated: false };
    if (event.type === 'disconnect') {
      cancelAll('LIVE_DISCONNECTED');
      return { handled: true, kind: event.type, technical: true, generated: false };
    }
    if (event.type === 'streamEnd') {
      cancelAll('LIVE_ENDED');
      return { handled: true, kind: event.type, technical: true, generated: false };
    }
    if (event.type === 'chat') {
      const comment = clean(event.comment);
      const classification = classifyComment(comment);
      if (classification.usable && user !== '@usuario') questions.set(identity.userKey, comment);
      const currentSettings = settings();
      const socialCooldownSec = Math.max(0, Number(currentSettings.socialCooldownSec ?? 18));
      const socialInviteRate = Math.max(0, Math.min(1, Number(currentSettings.socialInviteRate ?? 0.25)));
      if (currentSettings.autoResponse === false) return { handled: true, kind: 'chat', classification, social: null, suppressed: true };
      if (classification.usable && user !== '@usuario' && !onCooldown('question:global', socialCooldownSec)) {
        const baseResponse = baseQuestionResponseFor(user, comment);
        onSocialResponse(baseResponse);
        return { handled: true, kind: 'chat', classification, social: baseResponse };
      }
      if (!classification.usable && user !== '@usuario' && !onCooldown('social:global', socialCooldownSec)) {
        const inviteFollow = event.isFollower !== true && Math.random() < socialInviteRate;
        const social = socialResponseFor(user, comment, inviteFollow);
        onSocialResponse(social);
        return { handled: true, kind: 'chat', classification, social };
      }
      return { handled: true, kind: 'chat', classification, social: null };
    }
    if (event.type === 'follow') {
      const action = actionFor('follow', { name: 'NUEVO SEGUIDOR', cards: 1, animation: 'violet', responseMode: 'brief', cooldownSec: 30 });
      if (!action.enabled || onCooldown(`follow:${identity.userKey}`, action.cooldownSec)) return { handled: true, kind: 'follow', suppressed: true };
      return enqueue({ ...commonJob(event, identity, action), kind: 'follow', question: questionFor(identity, action, '¿Qué nueva energía trae este seguimiento para tu camino?'), cards: action.cards, animation: action.animation, title: action.name || 'NUEVO SEGUIDOR', deep: action.responseMode === 'deep', responseMode: action.responseMode, priority: action.priority || 'low', queueMove: action.queueMove, immediate: action.immediate, tts: action.tts });
    }
    if (event.type === 'like') {
      tapCount += Math.max(0, Number(event.count || 0));
      const action = actionFor('taps2000', { name: '2.000 TAP TAPS', cards: 1, animation: 'scan', responseMode: 'brief', cooldownSec: 4, threshold: 2000 });
      const generated = [];
      while (action.enabled && tapCount >= action.threshold) {
        tapCount -= action.threshold;
        const selectedIdentity = chooseEligibleUser(identity);
        const selectedEvent = { ...event, user: selectedIdentity.user, userId: selectedIdentity.userId, userKey: selectedIdentity.userKey };
        generated.push(enqueue({ ...commonJob(selectedEvent, selectedIdentity, action), kind: 'taps2000', question: questionFor(selectedIdentity, action, '¿Qué necesita ordenar hoy la persona seleccionada?'), cards: action.cards, animation: action.animation, title: action.name || `${action.threshold.toLocaleString('es-CO')} TAP TAPS`, deep: action.responseMode === 'deep', responseMode: action.responseMode, priority: action.priority || 'low', queueMove: action.queueMove, immediate: action.immediate, tts: action.tts }));
      }
      return { handled: true, kind: 'like', tapCount, generated };
    }
    if (event.type === 'member') {
      if (settings().fanClubEnabled === false) return { handled: true, kind: 'member', suppressed: true, disabled: true };
      const action = actionFor('member', { name: 'QUIÉREME · FAN CLUB', cards: 2, animation: 'heart', responseMode: 'extended', cooldownSec: 30 });
      if (!action.enabled || onCooldown(`member:${identity.userKey}`, action.cooldownSec)) return { handled: true, kind: 'member', suppressed: true };
      return enqueue({ ...commonJob(event, identity, action), kind: 'member', question: questionFor(identity, action, '¿Qué movimiento merece una mirada más profunda?'), cards: action.cards, animation: action.animation, title: action.name || 'QUIÉREME · FAN CLUB', deep: action.responseMode === 'deep', responseMode: action.responseMode, priority: action.priority || 'medium', queueMove: action.queueMove, immediate: action.immediate, tts: action.tts });
    }
    if (event.type === 'gift') {
      if (event.giftId == null || !rule || rule.enabled === false || !Number(rule.cards)) return { handled: true, kind: 'gift', configured: false, cards: 0, reason: event.giftId == null ? 'missing-gift-id' : 'no-rule' };
      if (onCooldown(`gift:${event.giftId}:${identity.userKey}`, rule.cooldownSec)) return { handled: true, kind: 'gift', configured: true, suppressed: true };
      return enqueue({ ...commonJob(event, identity, rule), kind: 'gift', gift: event.gift, giftId: event.giftId, question: questionFor(identity, rule, `¿Qué revela ${event.gift || 'este regalo'} sobre tu momento actual?`), cards: Number(rule.cards), queueMove: Number(rule.queueMove || 0), animation: rule.animation || 'rose', title: rule.action || rule.name || 'LECTURA LIRIEN', deep: rule.responseMode === 'deep' || Number(rule.cards) >= 3, responseMode: rule.responseMode, priority: rule.priority || defaultGiftPriority(event.gift || rule.giftName, rule), immediate: rule.immediate, tts: rule.tts });
    }
    if (event.type === 'share') {
      const action = actionFor('share', { enabled: false, cards: 0, cooldownSec: 30 });
      if (!action.enabled || !Number(action.cards) || onCooldown(`share:${identity.userKey}`, action.cooldownSec)) return { handled: true, kind: 'share', suppressed: true };
      return enqueue({ ...commonJob(event, identity, action), kind: 'share', question: questionFor(identity, action, '¿Qué se abre cuando esta energía se comparte?'), cards: action.cards, animation: action.animation, title: action.name || 'NUEVO SHARE', deep: action.responseMode === 'deep', responseMode: action.responseMode, priority: action.priority || 'low', queueMove: action.queueMove, immediate: action.immediate, tts: action.tts });
    }
    return { handled: false, kind: event.type };
  }

  function cancelAll(reasonCode = 'SESSION_CANCELLED') {
    const queued = [...queue];
    queue.splice(0, queue.length);
    for (const job of queued) sessions.transition(job.sessionId, 'CANCELLED', { errorCode: reasonCode });
    if (activeJob) {
      const job = activeJob;
      cancelledIds.add(job.sessionId);
      activeJob = undefined;
      if (!job.controller.signal.aborted) job.controller.abort(reasonCode);
      if (job.watchdogPhase === 'SPEAKING') { try { stopSpeaking(); } catch {} }
      sessions.transition(job.sessionId, 'CANCELLED', { errorCode: reasonCode });
      onReadingEnd({ queueLength: 0, sessionId: job.sessionId, state: 'CANCELLED', reasonCode });
    }
    questions.clear();
    eligibleUsers.clear();
    selectionBag = [];
    cooldowns.clear();
    tapCount = 0;
    if (presentationTimer) clearTimeout(presentationTimer);
    presentationTimer = undefined;
    const presentationToEnd = presentationOpen ? presentedSessionId : undefined;
    presentationOpen = false;
    if (presentationToEnd) {
      try { onPresentationEnd({ sessionId: presentationToEnd, lastPresentedReading, reasonCode }); } catch { /* el cierre visual no altera el estado operativo */ }
    }
    presentedSessionId = undefined;
    updateQueuePositions();
  }

  function reset() {
    cancelAll('ENGINE_RESET');
    if (watchdogTimer) clearInterval(watchdogTimer);
    watchdogTimer = undefined;
  }

  return {
    handle,
    enqueue,
    reset,
    cancelAll,
    checkWatchdog,
    getState: () => ({
      active: Boolean(activeJob),
      activeSessionId: activeJob?.sessionId,
      activeSession: activeJob ? { sessionId: activeJob.sessionId, user: activeJob.user, userId: activeJob.userId, eventType: activeJob.eventType, state: activeJob.watchdogPhase, eventId: activeJob.eventId } : undefined,
      queueLength: queue.length,
      queue: queue.map(({ enqueuedAt, controller, ...job }) => ({ ...job })),
      tapCount,
      eligibleUsers: [...eligibleUsers.values()].map((identity) => identity.user),
      selectionBag: [...selectionBag],
      lastPresentedReading: lastPresentedReading ? { ...lastPresentedReading, cards: [...lastPresentedReading.cards] } : undefined,
      sessions: sessions.snapshot(),
    }),
  };
}

module.exports = { BASE_QUESTION, classifyComment, createExperienceEngine, socialResponseFor, baseQuestionResponseFor };

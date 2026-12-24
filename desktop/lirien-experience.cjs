'use strict';

const { PRIORITY_RANK } = require('./action-rules.cjs');
const BASE_QUESTION = '¿Qué necesita observar esta persona en este momento?';

function clean(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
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
  const onSocialResponse = typeof options.onSocialResponse === 'function' ? options.onSocialResponse : () => {};
  const createAdvancedReading = typeof options.createAdvancedReading === 'function' ? options.createAdvancedReading : undefined;
  const interpretReading = typeof options.interpretReading === 'function' ? options.interpretReading : undefined;
  const interpretQuestion = typeof options.interpretQuestion === 'function' ? options.interpretQuestion : undefined;
  const speak = typeof options.speak === 'function' ? options.speak : () => {};
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => ({ durationMs: options.durationMs ?? 1200, socialCooldownSec: options.socialCooldownSec ?? 18, socialInviteRate: options.socialInviteRate ?? 0.25, autoResponse: true, fanClubEnabled: true });
  function settings() { return getSettings() || {}; }
  const queue = [];
  const questions = new Map();
  const eligibleUsers = [];
  const cooldowns = new Map();
  const seenEventIds = new Map();
  let selectionBag = [];
  let active = false;
  let cursor = 0;
  let tapCount = 0;
  let readingSequence = 0;
  let timer;

  function createReadingId(event = {}, user = '@usuario') {
    const source = clean(event.eventId || event.id);
    return source ? `reading:${source}` : `reading:${Date.now()}-${++readingSequence}-${clean(user).replace(/[^a-z0-9_@.-]/gi, '') || 'usuario'}`;
  }

  function rememberUser(user) {
    const value = clean(user) || '@usuario';
    if (!eligibleUsers.includes(value) && value !== '@usuario') eligibleUsers.unshift(value);
    while (eligibleUsers.length > 30) eligibleUsers.pop();
    return value;
  }

  function actionFor(id, fallback) {
    return { ...(actions[id] || fallback), enabled: actions[id]?.enabled !== false };
  }

  function chooseEligibleUser(fallbackUser) {
    const pool = eligibleUsers.filter((user) => user && user !== '@usuario');
    if (!pool.length) return clean(fallbackUser) || '@usuario.demo';
    selectionBag = selectionBag.filter((user) => pool.includes(user));
    if (!selectionBag.length) selectionBag = [...pool];
    const index = Math.floor(Math.random() * selectionBag.length);
    return selectionBag.splice(index, 1)[0] || pool[0];
  }

  function onCooldown(key, seconds) {
    const now = Date.now();
    const until = cooldowns.get(key) || 0;
    if (until > now) return true;
    cooldowns.set(key, now + Math.max(0, Number(seconds) || 0) * 1000);
    return false;
  }

  function duplicateEvent(event) {
    const eventId = clean(event?.eventId || event?.id);
    if (!eventId || !['gift', 'follow', 'member'].includes(event?.type)) return false;
    const now = Date.now();
    for (const [id, timestamp] of seenEventIds) if (now - timestamp > 120000) seenEventIds.delete(id);
    if (seenEventIds.has(eventId)) return true;
    seenEventIds.set(eventId, now);
    return false;
  }

  function questionFor(user, action, fallback) {
    if (action?.questionMode === 'random') {
      const variants = [
        '¿Qué necesita observar esta persona en este momento?',
        '¿Qué energía está pidiendo atención hoy?',
        '¿Cuál es el siguiente paso que puede ordenar su camino?',
      ];
      return variants[Math.floor(Math.random() * variants.length)];
    }
    return questions.get(user) || fallback;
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

  function finish() {
    active = false;
    onReadingEnd({ queueLength: queue.length });
    if (queue.length) processNext();
  }

  function processNext() {
    if (active || !queue.length) return;
    const job = queue.shift();
    active = true;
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
    const response = gratitude && !baseResponse.fullText.includes(gratitude) ? { ...baseResponse, gratitude, fullText: clean(`${baseResponse.fullText} ${gratitude}`) } : { ...baseResponse, gratitude: baseResponse.gratitude || '' };
    const emitReading = (finalResponse, aiStatus = 'local') => {
      const reading = { ...job, animationIntensity: settings().animationIntensity || 'standard', domain: job.domain || advanced?.domain || 'oracle', spread: advanced?.spread, positions: advanced?.positions, focus: advanced?.focus, cautions: advanced?.cautions, cards: selected, cardDetails: selectedEntries, response: finalResponse, responseSource: aiStatus, queueLength: queue.length, active: true };
      onReading(reading);
      if (job.tts !== false) Promise.resolve(speak((job.responseMode || settings().responseMode) === 'brief' ? finalResponse.shortText : finalResponse.fullText, { deep: Boolean(job.deep), enabled: true })).catch(() => {});
      if (timer) clearTimeout(timer);
      const durationMs = Math.max(0, Number(settings().durationMs ?? 1200));
      const cardIntervalMs = Math.max(0, Number(settings().cardIntervalMs ?? 0));
      const recoveryMs = Math.max(0, Number(settings().readingRecoveryMs ?? 0));
      const cardCount = selected.length || 1;
      const readingDurationMs = durationMs === 0 ? 0 : (durationMs * cardCount) + (cardIntervalMs * Math.max(0, cardCount - 1)) + recoveryMs;
      if (readingDurationMs === 0) finish();
      else timer = setTimeout(finish, readingDurationMs);
    };
    if (interpretReading) {
      Promise.resolve(interpretReading({ job, reading: { ...job, domain: job.domain || advanced?.domain || 'oracle', spread: advanced?.spread, positions: advanced?.positions, cards: selected, cardDetails: selectedEntries }, fallback: response }))
        .then((interpreted) => {
          const safeAi = interpreted?.fullText ? { title: interpreted.title || response.title, fullText: interpreted.fullText, overlayText: interpreted.overlayText, shortText: interpreted.shortText, advice: interpreted.advice, aiStatus: interpreted.aiStatus, aiSource: interpreted.aiSource } : response;
          emitReading({ ...response, ...safeAi, cardNames: response.cardNames, cardSegments: response.cardSegments, gratitude: response.gratitude }, interpreted?.aiStatus || 'fallback');
        })
        .catch(() => emitReading({ ...response, aiStatus: 'fallback', aiSource: 'local' }, 'fallback'));
      return;
    }
    emitReading(response, 'local');
  }

  function priorityValue(priority) {
    return PRIORITY_RANK[priority] ?? PRIORITY_RANK.low;
  }

  function reorderQueue() {
    queue.sort((left, right) => {
      const priorityDifference = priorityValue(right.priority) - priorityValue(left.priority);
      if (priorityDifference !== 0) return priorityDifference;
      return Number(left.enqueuedAt || 0) - Number(right.enqueuedAt || 0);
    });
  }

  function enqueue(job) {
    const normalizedPriority = job.priority === 'immediate' || job.immediate ? 'immediate' : (Object.prototype.hasOwnProperty.call(PRIORITY_RANK, job.priority) ? job.priority : 'low');
    const normalizedUser = rememberUser(job.user);
    const normalizedJob = { ...job, user: normalizedUser, domain: job.domain, readingId: job.readingId || createReadingId(job.event || {}, normalizedUser), priority: normalizedPriority, enqueuedAt: Date.now() };
    if (normalizedJob.immediate && active) {
      queue.unshift(normalizedJob);
      if (timer) clearTimeout(timer);
      timer = undefined;
      active = false;
      onReadingEnd({ queueLength: queue.length });
    } else {
      const existingIndex = queue.findIndex((queuedJob) => queuedJob.user === normalizedJob.user);
      if (existingIndex >= 0) {
        const existing = queue[existingIndex];
        const mergedPriority = priorityValue(normalizedJob.priority) >= priorityValue(existing.priority) ? normalizedJob.priority : existing.priority;
        queue[existingIndex] = {
          ...existing,
          ...normalizedJob,
          priority: mergedPriority,
          cards: Math.max(Number(existing.cards) || 0, Number(normalizedJob.cards) || 0),
          queueMove: Math.max(Number(existing.queueMove) || 0, Number(normalizedJob.queueMove) || 0),
          enqueuedAt: existing.enqueuedAt,
        };
      } else {
        queue.push(normalizedJob);
      }
      reorderQueue();
    }
    processNext();
    return { queued: true, active, queueLength: queue.length + (active ? 1 : 0) };
  }

  function handle(event, rule) {
    if (duplicateEvent(event)) return { handled: true, kind: event?.type, suppressed: true, duplicate: true };
    const user = rememberUser(event?.user);
    const technicalEvents = new Set(['viewers', 'connection', 'reconnect', 'disconnect', 'error', 'streamEnd']);
    if (technicalEvents.has(event?.type)) {
      return { handled: true, kind: event.type, technical: true, generated: false };
    }
    if (event?.type === 'chat') {
      const comment = clean(event.comment);
      const classification = classifyComment(comment);
      if (classification.usable && user !== '@usuario') questions.set(user, comment);
      const currentSettings = settings();
      const socialCooldownSec = Math.max(0, Number(currentSettings.socialCooldownSec ?? 18));
      const socialInviteRate = Math.max(0, Math.min(1, Number(currentSettings.socialInviteRate ?? 0.25)));
      if (currentSettings.autoResponse === false) return { handled: true, kind: 'chat', classification, social: null, suppressed: true };
      if (classification.usable && user !== '@usuario' && !onCooldown('question:global', socialCooldownSec)) {
        const baseResponse = baseQuestionResponseFor(user, comment);
        const questionId = createReadingId(event, user);
        if (interpretQuestion) {
          Promise.resolve(interpretQuestion({ job: { readingId: questionId, domain: 'oracle', kind: 'question', user, question: comment, cards: 0, priority: 'low' }, question: { user, comment, readingId: questionId }, fallback: baseResponse }))
            .then((response) => onSocialResponse({ ...baseResponse, ...(response?.fullText ? { text: response.shortText || response.fullText, fullText: response.fullText, aiSource: response.aiSource, aiStatus: response.aiStatus, aiLatencyMs: response.aiLatencyMs, readingId: questionId } : {}) }))
            .catch(() => onSocialResponse({ ...baseResponse, aiSource: 'fallback', aiStatus: 'fallback', readingId: questionId }));
        } else onSocialResponse(baseResponse);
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
    if (event?.type === 'follow') {
      const action = actionFor('follow', { name: 'NUEVO SEGUIDOR', cards: 1, animation: 'violet', responseMode: 'brief', cooldownSec: 30 });
      if (!action.enabled || onCooldown(`follow:${user}`, action.cooldownSec)) return { handled: true, kind: 'follow', suppressed: true };
      return enqueue({ kind: 'follow', event, user, question: questionFor(user, action, '¿Qué nueva energía trae este seguimiento para tu camino?'), cards: action.cards, animation: action.animation, title: action.name || 'NUEVO SEGUIDOR', deep: action.responseMode === 'deep', responseMode: action.responseMode, priority: action.priority || 'low', queueMove: action.queueMove, immediate: action.immediate, tts: action.tts });
    }
    if (event?.type === 'like') {
      tapCount += Math.max(0, Number(event.count || 0));
      const action = actionFor('taps2000', { name: '2.000 TAP TAPS', cards: 1, animation: 'scan', responseMode: 'brief', cooldownSec: 4, threshold: 2000 });
      const generated = [];
      while (action.enabled && tapCount >= action.threshold) {
        tapCount -= action.threshold;
        const selectedUser = chooseEligibleUser(user);
        generated.push(enqueue({ kind: 'taps2000', event, user: selectedUser, question: questionFor(selectedUser, action, '¿Qué necesita ordenar hoy la persona seleccionada?'), cards: action.cards, animation: action.animation, title: action.name || `${action.threshold.toLocaleString('es-CO')} TAP TAPS`, deep: action.responseMode === 'deep', responseMode: action.responseMode, priority: action.priority || 'low', queueMove: action.queueMove, immediate: action.immediate, tts: action.tts }));
      }
      return { handled: true, kind: 'like', tapCount, generated };
    }
    if (event?.type === 'member') {
      if (settings().fanClubEnabled === false) return { handled: true, kind: 'member', suppressed: true, disabled: true };
      const action = actionFor('member', { name: 'QUIÉREME · FAN CLUB', cards: 2, animation: 'heart', responseMode: 'extended', cooldownSec: 30 });
      if (!action.enabled || onCooldown(`member:${user}`, action.cooldownSec)) return { handled: true, kind: 'member', suppressed: true };
      return enqueue({ kind: 'member', event, user, question: questionFor(user, action, '¿Qué movimiento merece una mirada más profunda?'), cards: action.cards, animation: action.animation, title: action.name || 'QUIÉREME · FAN CLUB', deep: action.responseMode === 'deep', responseMode: action.responseMode, priority: action.priority || 'medium', queueMove: action.queueMove, immediate: action.immediate, tts: action.tts });
    }
    if (event?.type === 'gift') {
      if (!event.giftId || !rule || rule.enabled === false || !Number(rule.cards)) return { handled: true, kind: 'gift', configured: false, cards: 0, reason: !event.giftId ? 'missing-gift-id' : 'no-rule' };
      if (onCooldown(`gift:${event.giftId || event.gift}:${user}`, rule.cooldownSec)) return { handled: true, kind: 'gift', configured: true, suppressed: true };
      return enqueue({ kind: 'gift', event, user, gift: event.gift, giftId: event.giftId, question: questionFor(user, rule, `¿Qué revela ${event.gift || 'este regalo'} sobre tu momento actual?`), cards: Number(rule.cards), queueMove: Number(rule.queueMove || 0), animation: rule.animation || 'rose', title: rule.action || rule.name || 'LECTURA LIRIEN', deep: rule.responseMode === 'deep' || Number(rule.cards) >= 3, responseMode: rule.responseMode, priority: rule.priority || defaultGiftPriority(event.gift || rule.giftName, rule), immediate: rule.immediate, tts: rule.tts });
    }
    if (event?.type === 'share') {
      const action = actionFor('share', { enabled: false, cards: 0, cooldownSec: 30 });
      if (!action.enabled || !Number(action.cards) || onCooldown(`share:${user}`, action.cooldownSec)) return { handled: true, kind: 'share', suppressed: true };
      return enqueue({ kind: 'share', event, user, question: questionFor(user, action, '¿Qué se abre cuando esta energía se comparte?'), cards: action.cards, animation: action.animation, title: action.name || 'NUEVO SHARE', deep: action.responseMode === 'deep', responseMode: action.responseMode, priority: action.priority || 'low', queueMove: action.queueMove, immediate: action.immediate, tts: action.tts });
    }
    return { handled: false, kind: event?.type };
  }

  function reset() {
    queue.splice(0, queue.length);
    questions.clear();
    eligibleUsers.splice(0, eligibleUsers.length);
    selectionBag = [];
    cooldowns.clear();
    seenEventIds.clear();
    tapCount = 0;
    readingSequence = 0;
    active = false;
    if (timer) clearTimeout(timer);
  }

  return {
    handle,
    enqueue,
    reset,
    getState: () => ({
      active,
      queueLength: queue.length,
      queue: queue.map(({ enqueuedAt, ...job }) => ({ ...job })),
      tapCount,
      eligibleUsers: [...eligibleUsers],
      selectionBag: [...selectionBag],
    }),
  };
}

module.exports = { BASE_QUESTION, classifyComment, createExperienceEngine, socialResponseFor, baseQuestionResponseFor };

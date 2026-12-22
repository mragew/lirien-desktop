'use strict';

const BASE_QUESTION = '¿Qué necesita observar esta persona en este momento?';

function clean(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function createExperienceEngine(options = {}) {
  const cards = Array.isArray(options.cards) ? options.cards : [];
  const onReading = typeof options.onReading === 'function' ? options.onReading : () => {};
  const onReadingEnd = typeof options.onReadingEnd === 'function' ? options.onReadingEnd : () => {};
  const speak = typeof options.speak === 'function' ? options.speak : () => {};
  const durationMs = Math.max(0, Number(options.durationMs ?? 1200));
  const queue = [];
  const questions = new Map();
  const eligibleUsers = [];
  let active = false;
  let cursor = 0;
  let tapCount = 0;
  let timer;

  function rememberUser(user) {
    const value = clean(user) || '@usuario';
    if (!eligibleUsers.includes(value)) eligibleUsers.unshift(value);
    while (eligibleUsers.length > 30) eligibleUsers.pop();
    return value;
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
    const question = clean(job.question || BASE_QUESTION);
    const title = selected.length === 3 ? 'LECTURA PROFUNDA' : selected.length === 2 ? 'DOS CARTAS' : 'UNA CARTA';
    const text = selected.length === 1
      ? `${question} ${selected[0].name} señala ${meanings}. ${advice}`
      : selected.length === 2
        ? `${question} ${selected[0].name} muestra ${meanings}. En conjunto, ambas cartas piden observar la relación entre lo que ocurre y el siguiente paso. ${advice}`
        : `${question} ${selected[0].name}, ${selected[1].name} y ${selected[2].name} construyen una lectura profunda: ${meanings}. Integra el contexto, la tensión y la acción posible antes de decidir. ${advice}`;
    return { title, cardNames: names, shortText: clean(text).slice(0, 420), fullText: clean(text) };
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
    const selected = chooseCards(job.cards);
    const response = buildText(job, selected);
    const reading = { ...job, cards: selected, response, queueLength: queue.length, active: true };
    onReading(reading);
    Promise.resolve(speak(response.fullText, { deep: Boolean(job.deep) })).catch(() => {});
    if (timer) clearTimeout(timer);
    if (durationMs === 0) finish();
    else timer = setTimeout(finish, durationMs);
  }

  function enqueue(job) {
    queue.push({ ...job, user: rememberUser(job.user) });
    processNext();
    return { queued: true, active, queueLength: queue.length + (active ? 1 : 0) };
  }

  function handle(event, rule) {
    const user = rememberUser(event?.user);
    if (event?.type === 'chat') {
      const comment = clean(event.comment);
      if (comment) questions.set(user, comment);
      return { handled: true, kind: 'chat' };
    }
    if (event?.type === 'follow') return enqueue({ kind: 'follow', user, question: questions.get(user) || '¿Qué nueva energía trae este seguimiento para tu camino?', cards: 1, animation: 'violet', title: 'NUEVO SEGUIDOR' });
    if (event?.type === 'like') {
      tapCount += Math.max(0, Number(event.count || 0));
      const generated = [];
      while (tapCount >= 2000) {
        tapCount -= 2000;
        const selectedUser = eligibleUsers[Math.floor(Math.random() * eligibleUsers.length)] || user;
        generated.push(enqueue({ kind: 'taps2000', user: selectedUser, question: questions.get(selectedUser) || '¿Qué necesita ordenar hoy la persona seleccionada?', cards: 1, animation: 'scan', title: '2.000 TAP TAPS' }));
      }
      return { handled: true, kind: 'like', tapCount, generated };
    }
    if (event?.type === 'member') return enqueue({ kind: 'member', user, question: questions.get(user) || '¿Qué movimiento merece una mirada más profunda?', cards: 2, animation: 'heart', title: 'QUIÉREME · FAN CLUB' });
    if (event?.type === 'gift') {
      if (!rule || rule.enabled === false || !Number(rule.cards)) return { handled: true, kind: 'gift', configured: false, cards: 0 };
      return enqueue({ kind: 'gift', user, gift: event.gift, giftId: event.giftId, question: questions.get(user) || `¿Qué revela ${event.gift || 'este regalo'} sobre tu momento actual?`, cards: Number(rule.cards), queueMove: Number(rule.queueMove || 0), animation: rule.animation || 'rose', title: rule.action || 'LECTURA LIRIEN', deep: Number(rule.cards) >= 3 });
    }
    return { handled: false, kind: event?.type };
  }

  function reset() {
    queue.splice(0, queue.length);
    questions.clear();
    eligibleUsers.splice(0, eligibleUsers.length);
    tapCount = 0;
    active = false;
    if (timer) clearTimeout(timer);
  }

  return { handle, enqueue, reset, getState: () => ({ active, queueLength: queue.length, tapCount, eligibleUsers: [...eligibleUsers] }) };
}

module.exports = { BASE_QUESTION, createExperienceEngine };

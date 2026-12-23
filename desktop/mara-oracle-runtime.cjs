"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// desktop/mara-oracle-runtime.ts
var mara_oracle_runtime_exports = {};
__export(mara_oracle_runtime_exports, {
  createMaraOracleRuntime: () => createMaraOracleRuntime
});
module.exports = __toCommonJS(mara_oracle_runtime_exports);

// client/src/oracle/MaraOracleEngine.ts
var POSITIONS = {
  core: (key, label) => ({ key, label, role: "core" }),
  direction: (key, label) => ({ key, label, role: "direction" }),
  condition: (key, label) => ({ key, label, role: "condition" }),
  context: (key, label) => ({ key, label, role: "context" }),
  next: (key, label) => ({ key, label, role: "next-step" }),
  tension: (key, label) => ({ key, label, role: "tension" }),
  resource: (key, label) => ({ key, label, role: "resource" })
};
var SPREADS = [
  {
    kind: "single-focus",
    size: 1,
    keywords: [],
    positions: [POSITIONS.core("focus", "Enfoque de la pregunta")]
  },
  {
    kind: "origin-direction",
    size: 2,
    keywords: ["origen", "comienzo", "inicio", "direcci\xF3n", "camino", "rumbo"],
    positions: [POSITIONS.context("origin", "Origen o ra\xEDz"), POSITIONS.direction("direction", "Direcci\xF3n posible")]
  },
  {
    kind: "situation-advice",
    size: 2,
    keywords: ["situaci\xF3n", "ahora", "problema", "consejo", "qu\xE9 hago", "decidir"],
    positions: [POSITIONS.core("situation", "Situaci\xF3n actual"), POSITIONS.direction("advice", "Consejo o enfoque")]
  },
  {
    kind: "essence-form",
    size: 2,
    keywords: ["identidad", "marca", "esencia", "forma", "dise\xF1o", "presentaci\xF3n"],
    positions: [POSITIONS.core("essence", "Esencia"), POSITIONS.resource("form", "Forma que la expresa")]
  },
  {
    kind: "impulse-risk",
    size: 2,
    keywords: ["impulso", "riesgo", "lanzar", "invertir", "atrever", "miedo"],
    positions: [POSITIONS.core("impulse", "Impulso disponible"), POSITIONS.tension("risk", "Riesgo o l\xEDmite")]
  },
  {
    kind: "opportunity-preparation",
    size: 2,
    keywords: ["oportunidad", "preparar", "posibilidad", "alternativa", "momento"],
    positions: [POSITIONS.core("opportunity", "Oportunidad abierta"), POSITIONS.condition("preparation", "Condici\xF3n de preparaci\xF3n")]
  },
  {
    kind: "presence-connection",
    size: 2,
    keywords: ["presencia", "conexi\xF3n", "audiencia", "redes", "comunicar", "influencia"],
    positions: [POSITIONS.core("presence", "Presencia actual"), POSITIONS.direction("connection", "Conexi\xF3n que se activa")]
  },
  {
    kind: "client-proposal",
    size: 2,
    keywords: ["cliente", "venta", "oferta", "propuesta", "audiencia", "valor"],
    positions: [POSITIONS.core("client", "Necesidad del cliente"), POSITIONS.direction("proposal", "Propuesta de valor")]
  },
  {
    kind: "experience-next-step",
    size: 2,
    keywords: ["experiencia", "aprendizaje", "pr\xF3ximo", "siguiente", "pr\xE1ctica", "lecci\xF3n"],
    positions: [POSITIONS.context("experience", "Experiencia acumulada"), POSITIONS.next("next-step", "Siguiente paso")]
  },
  {
    kind: "origin-situation-next",
    size: 3,
    keywords: ["proceso", "evoluci\xF3n", "historia", "qu\xE9 sigue", "cambio", "avance"],
    positions: [POSITIONS.context("origin", "Origen o contexto"), POSITIONS.core("situation", "Situaci\xF3n actual"), POSITIONS.next("next-step", "Siguiente movimiento")]
  },
  {
    kind: "essence-client-expansion",
    size: 3,
    keywords: ["empresa", "negocio", "marca", "crecer", "cliente", "expansi\xF3n", "estrategia"],
    positions: [POSITIONS.context("essence", "Esencia de la marca"), POSITIONS.core("client", "Cliente o audiencia"), POSITIONS.next("expansion", "Expansi\xF3n posible")]
  },
  {
    kind: "reality-risk-opportunity",
    size: 3,
    keywords: ["decisi\xF3n", "riesgo", "oportunidad", "invertir", "recursos", "cambio"],
    positions: [POSITIONS.context("reality", "Realidad y recursos"), POSITIONS.tension("risk", "Riesgo a considerar"), POSITIONS.next("opportunity", "Oportunidad aprovechable")]
  },
  {
    kind: "voice-connection-recognition",
    size: 3,
    keywords: ["comunicaci\xF3n", "voz", "comunidad", "visibilidad", "reconocimiento", "p\xFAblico"],
    positions: [POSITIONS.core("voice", "Voz que necesita expresarse"), POSITIONS.direction("connection", "Conexi\xF3n con la audiencia"), POSITIONS.next("recognition", "Reconocimiento posible")]
  }
];
var DOMAIN_KEYWORDS = {
  personal: ["yo", "personal", "vida", "decisi\xF3n", "crecer", "prop\xF3sito", "miedo", "cambio"],
  business: ["negocio", "empresa", "marca", "cliente", "ventas", "equipo", "proyecto", "estrategia", "dinero"],
  relationships: ["relaci\xF3n", "pareja", "familia", "amigo", "comunidad", "persona", "v\xEDnculo", "conexi\xF3n"]
};
function normalize(value) {
  return value.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ\s-]/g, " ").replace(/\s+/g, " ").trim();
}
function scoreKeywords(question, keywords) {
  const normalized = normalize(question);
  return keywords.reduce((score, keyword) => score + (normalized.includes(normalize(keyword)) ? 1 : 0), 0);
}
function unique(values) {
  return [...new Set(values)];
}
function defaultDomain(question) {
  const scores = Object.keys(DOMAIN_KEYWORDS).map((domain) => ({
    domain,
    score: scoreKeywords(question, DOMAIN_KEYWORDS[domain])
  }));
  return scores.sort((a, b) => b.score - a.score)[0]?.domain ?? "business";
}
function inferSpread(question, size) {
  const candidates = SPREADS.filter((spread) => spread.size === size);
  if (size === 1) return candidates[0];
  return candidates.map((spread, index) => ({ spread, score: scoreKeywords(question, spread.keywords), index })).sort((a, b) => b.score - a.score || a.index - b.index)[0].spread;
}
function cardMatch(card, query) {
  const normalized = normalize(query);
  return unique([...card.keywords, ...card.roles, card.name]).reduce((score, term) => score + (normalized.includes(normalize(term)) ? 1 : 0), 0);
}
function chooseCards(cards, question, positions, cardIds) {
  if (cardIds?.length) {
    const requested = cardIds.map((id) => cards.find((card) => card.id === id)).filter((card) => Boolean(card));
    if (requested.length === positions.length) return requested;
  }
  const ranked = [...cards].map((card, index) => ({ card, score: cardMatch(card, question), index })).sort((a, b) => b.score - a.score || a.index - b.index);
  const chosen = [];
  for (const position of positions) {
    const candidate = ranked.find(({ card }) => !chosen.includes(card) && (card.roles.includes(position.key) || card.roles.includes(position.role)));
    chosen.push(candidate?.card ?? ranked.find(({ card }) => !chosen.includes(card)).card);
  }
  return chosen;
}
var MaraOracleEngine = class {
  constructor(cards) {
    this.cards = cards;
    if (cards.length !== 20) throw new Error(`MARA requiere exactamente 20 cartas; se recibieron ${cards.length}.`);
  }
  getCards() {
    return this.cards;
  }
  classifyQuestion(question) {
    return defaultDomain(question);
  }
  selectSpread(question) {
    const size = question.spreadSize ?? 1;
    return inferSpread(question.text, size);
  }
  createReading(question, cardIds) {
    const domain = question.domain ?? this.classifyQuestion(question.text);
    const spread = this.selectSpread(question);
    const cards = chooseCards(this.cards, question.text, spread.positions, cardIds);
    const focus = unique(cards.flatMap((card) => card.keywords).slice(0, 6));
    const cautions = unique(cards.map((card) => card.warning).filter(Boolean));
    return {
      question: question.text.trim(),
      domain,
      spread: spread.kind,
      positions: spread.positions,
      cards: cards.map((card, index) => ({
        card,
        position: spread.positions[index],
        orientation: question.orientations?.[index] === "reversed" ? "reversed" : "upright"
      })),
      focus,
      cautions
    };
  }
};

// client/src/oracle/OracleIdentity.ts
var oracleIdentity = {
  publicName: "LIRIEN",
  legacyName: "MARA",
  descriptor: "Or\xE1culo Digital de AGEW MARK",
  responseLabel: "LIRIEN RESPONDE",
  loreName: "Neferlari",
  sourceCompany: "AGEW MARK",
  version: "1.0.4",
  hologramAsset: "/assets/lirien-hologram-approved.png",
  hologramAlt: "LIRIEN hologr\xE1fica"
};

// client/src/oracle/MaraResponseEngine.ts
var DOMAIN_LABELS = {
  personal: "tu proceso personal",
  business: "tu camino empresarial",
  relationships: "tus v\xEDnculos y comunidad"
};
var ADVICE_KIND_BY_DOMAIN = {
  personal: "personal",
  business: "business",
  relationships: "relationships"
};
var POSITION_WORDS = {
  origin: "el contexto de origen",
  situation: "la situaci\xF3n actual",
  direction: "la direcci\xF3n disponible",
  advice: "el enfoque que conviene considerar",
  essence: "la esencia que debe conservarse",
  form: "la forma que puede expresarla",
  impulse: "la energ\xEDa para comenzar",
  risk: "el riesgo que requiere atenci\xF3n",
  opportunity: "la posibilidad que se abre",
  preparation: "la preparaci\xF3n necesaria",
  presence: "la presencia que est\xE1s construyendo",
  connection: "la conexi\xF3n con otras personas",
  client: "la necesidad del cliente o audiencia",
  proposal: "la propuesta de valor",
  experience: "la experiencia acumulada",
  "next-step": "el siguiente paso",
  expansion: "el alcance que puede crecer",
  reality: "los recursos y la realidad concreta",
  voice: "la voz que necesita expresarse",
  recognition: "la valoraci\xF3n que puede confirmarse",
  focus: "el foco de tu pregunta"
};
function clean(value) {
  return value.replace(/\s+/g, " ").trim();
}
function cardAdvice(card, domain) {
  const preferred = card.advice.find((item) => item.kind === ADVICE_KIND_BY_DOMAIN[domain]);
  return clean(preferred?.text || card.baseAdvice);
}
function withoutPrefix(value) {
  return value.replace(/^(En lo personal|En el trabajo o negocio|En tus relaciones),?\s*/i, "");
}
function summarizeCard(selected, domain) {
  const { card, position } = selected;
  const meaning = card.centralMeaning.replace(/\.$/, "");
  const contextual = withoutPrefix(cardAdvice(card, domain));
  return `${card.name} \u2014 ${position.label}: ${meaning}. ${contextual}`;
}
function combineTwo(reading) {
  const [first, second] = reading.cards;
  if (!first || !second) return "La lectura necesita dos cartas para explicar una relaci\xF3n.";
  const firstMeaning = first.card.centralMeaning.replace(/\.$/, "");
  const secondMeaning = second.card.centralMeaning.replace(/\.$/, "");
  const firstPosition = POSITION_WORDS[first.position.key] ?? first.position.label.toLocaleLowerCase("es");
  const secondPosition = POSITION_WORDS[second.position.key] ?? second.position.label.toLocaleLowerCase("es");
  return `${first.card.name} coloca en el centro ${firstMeaning}; ${second.card.name} muestra c\xF3mo considerar ${secondMeaning}. En conjunto, ${firstPosition} necesita relacionarse con ${secondPosition}, no tratarse como una se\xF1al aislada.`;
}
function combineThree(reading) {
  const [first, second, third] = reading.cards;
  if (!first || !second || !third) return "La lectura necesita tres cartas para construir el proceso completo.";
  const firstMeaning = first.card.centralMeaning.replace(/\.$/, "");
  const secondMeaning = second.card.centralMeaning.replace(/\.$/, "");
  const thirdMeaning = third.card.centralMeaning.replace(/\.$/, "");
  return `${first.card.name} aporta ${firstMeaning}; ${second.card.name} describe la tensi\xF3n o realidad de ${secondMeaning}; y ${third.card.name} orienta el siguiente movimiento hacia ${thirdMeaning}. La lectura propone una secuencia de observaci\xF3n, decisi\xF3n y acci\xF3n, no una garant\xEDa de resultado.`;
}
function combinedAdvice(reading) {
  const [first, second, third] = reading.cards;
  if (!first || !second) return cardAdvice(first?.card ?? reading.cards[0].card, reading.domain);
  if (!third) {
    const firstAction = withoutPrefix(cardAdvice(first.card, reading.domain));
    const secondAction = withoutPrefix(cardAdvice(second.card, reading.domain));
    return `Integra ambas cartas con una prueba concreta: ${firstAction.toLocaleLowerCase("es")} Despu\xE9s, revisa el l\xEDmite se\xF1alado por la segunda carta: ${secondAction.toLocaleLowerCase("es")}`;
  }
  const next = cardAdvice(third.card, reading.domain);
  const caution = second.card.warning.replace(/\.$/, "");
  return `Da un siguiente paso peque\xF1o y verificable: ${withoutPrefix(next).toLocaleLowerCase("es")} Antes de comprometer m\xE1s recursos, considera que ${caution.toLocaleLowerCase("es")}.`;
}
function titleFor(reading) {
  const names = reading.cards.map(({ card }) => card.name).join(" \xB7 ");
  return reading.cards.length === 1 ? names : `Lectura ${oracleIdentity.publicName} \xB7 ${names}`;
}
var MaraResponseEngine = class {
  respond(reading) {
    const count = reading.cards.length;
    const domainLabel = DOMAIN_LABELS[reading.domain];
    const relation = count === 1 ? `${reading.cards[0].card.name} enfoca ${domainLabel}.` : count === 2 ? combineTwo(reading) : combineThree(reading);
    const advice = combinedAdvice(reading);
    const cardSummaries = reading.cards.map((card) => summarizeCard(card, reading.domain));
    const fullText = `La pregunta observa ${domainLabel}. ${relation} ${oracleIdentity.responseLabel}: ${advice}`;
    const shortText = count === 1 ? `${reading.cards[0].card.name}: ${withoutPrefix(cardAdvice(reading.cards[0].card, reading.domain))}` : relation;
    return {
      title: titleFor(reading),
      shortText: clean(shortText),
      overlayText: clean(fullText).slice(0, 420),
      fullText: clean(fullText),
      advice: clean(advice),
      disclaimer: "Lectura simb\xF3lica para abrir perspectivas; no sustituye asesor\xEDa profesional ni garantiza resultados.",
      cardSummaries
    };
  }
};

// desktop/mara-oracle-runtime.ts
function createMaraOracleRuntime(cards) {
  const oracle = new MaraOracleEngine(cards);
  const responder = new MaraResponseEngine();
  return (question, spreadSize, options = {}) => {
    const size = Math.max(1, Math.min(3, Math.round(Number(spreadSize) || 1)));
    const reading = oracle.createReading({ text: question, spreadSize: size, orientations: options.orientations });
    const response = responder.respond(reading);
    return {
      domain: reading.domain,
      spread: reading.spread,
      positions: reading.positions,
      focus: reading.focus,
      cautions: reading.cautions,
      cards: reading.cards.map(({ card, position, orientation }) => ({ card, position, orientation })),
      response
    };
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createMaraOracleRuntime
});

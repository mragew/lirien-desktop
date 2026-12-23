export type MaraDomain = "personal" | "business" | "relationships";
export type SpreadSize = 1 | 2 | 3;
export type MaraOrientation = "upright" | "reversed";
export type SpreadKind =
  | "single-focus"
  | "origin-direction"
  | "situation-advice"
  | "essence-form"
  | "impulse-risk"
  | "opportunity-preparation"
  | "presence-connection"
  | "client-proposal"
  | "experience-next-step"
  | "origin-situation-next"
  | "essence-client-expansion"
  | "reality-risk-opportunity"
  | "voice-connection-recognition";

export type MaraCard = {
  id: string;
  number: number;
  name: string;
  image: string;
  source: string;
  centralMeaning: string;
  representation: string;
  domains: Record<MaraDomain, string>;
  warning: string;
  baseAdvice: string;
  advice: Array<{ kind: string; text: string }>;
  keywords: string[];
  roles: string[];
  combinationRoles: {
    primary: string[];
    secondary: string[];
    tertiary: string[];
  };
};

export type ReadingQuestion = {
  text: string;
  domain?: MaraDomain;
  spreadSize?: SpreadSize;
  orientations?: MaraOrientation[];
};

export type ReadingPosition = {
  key: string;
  label: string;
  role: "core" | "direction" | "condition" | "context" | "next-step" | "tension" | "resource";
};

export type SelectedCard = {
  card: MaraCard;
  position: ReadingPosition;
  orientation: MaraOrientation;
};

export type MaraReading = {
  question: string;
  domain: MaraDomain;
  spread: SpreadKind;
  positions: ReadingPosition[];
  cards: SelectedCard[];
  focus: string[];
  cautions: string[];
};

type SpreadDefinition = {
  kind: SpreadKind;
  size: SpreadSize;
  keywords: string[];
  positions: ReadingPosition[];
};

const POSITIONS = {
  core: (key: string, label: string): ReadingPosition => ({ key, label, role: "core" }),
  direction: (key: string, label: string): ReadingPosition => ({ key, label, role: "direction" }),
  condition: (key: string, label: string): ReadingPosition => ({ key, label, role: "condition" }),
  context: (key: string, label: string): ReadingPosition => ({ key, label, role: "context" }),
  next: (key: string, label: string): ReadingPosition => ({ key, label, role: "next-step" }),
  tension: (key: string, label: string): ReadingPosition => ({ key, label, role: "tension" }),
  resource: (key: string, label: string): ReadingPosition => ({ key, label, role: "resource" }),
};

const SPREADS: SpreadDefinition[] = [
  {
    kind: "single-focus",
    size: 1,
    keywords: [],
    positions: [POSITIONS.core("focus", "Enfoque de la pregunta")],
  },
  {
    kind: "origin-direction",
    size: 2,
    keywords: ["origen", "comienzo", "inicio", "dirección", "camino", "rumbo"],
    positions: [POSITIONS.context("origin", "Origen o raíz"), POSITIONS.direction("direction", "Dirección posible")],
  },
  {
    kind: "situation-advice",
    size: 2,
    keywords: ["situación", "ahora", "problema", "consejo", "qué hago", "decidir"],
    positions: [POSITIONS.core("situation", "Situación actual"), POSITIONS.direction("advice", "Consejo o enfoque")],
  },
  {
    kind: "essence-form",
    size: 2,
    keywords: ["identidad", "marca", "esencia", "forma", "diseño", "presentación"],
    positions: [POSITIONS.core("essence", "Esencia"), POSITIONS.resource("form", "Forma que la expresa")],
  },
  {
    kind: "impulse-risk",
    size: 2,
    keywords: ["impulso", "riesgo", "lanzar", "invertir", "atrever", "miedo"],
    positions: [POSITIONS.core("impulse", "Impulso disponible"), POSITIONS.tension("risk", "Riesgo o límite")],
  },
  {
    kind: "opportunity-preparation",
    size: 2,
    keywords: ["oportunidad", "preparar", "posibilidad", "alternativa", "momento"],
    positions: [POSITIONS.core("opportunity", "Oportunidad abierta"), POSITIONS.condition("preparation", "Condición de preparación")],
  },
  {
    kind: "presence-connection",
    size: 2,
    keywords: ["presencia", "conexión", "audiencia", "redes", "comunicar", "influencia"],
    positions: [POSITIONS.core("presence", "Presencia actual"), POSITIONS.direction("connection", "Conexión que se activa")],
  },
  {
    kind: "client-proposal",
    size: 2,
    keywords: ["cliente", "venta", "oferta", "propuesta", "audiencia", "valor"],
    positions: [POSITIONS.core("client", "Necesidad del cliente"), POSITIONS.direction("proposal", "Propuesta de valor")],
  },
  {
    kind: "experience-next-step",
    size: 2,
    keywords: ["experiencia", "aprendizaje", "próximo", "siguiente", "práctica", "lección"],
    positions: [POSITIONS.context("experience", "Experiencia acumulada"), POSITIONS.next("next-step", "Siguiente paso")],
  },
  {
    kind: "origin-situation-next",
    size: 3,
    keywords: ["proceso", "evolución", "historia", "qué sigue", "cambio", "avance"],
    positions: [POSITIONS.context("origin", "Origen o contexto"), POSITIONS.core("situation", "Situación actual"), POSITIONS.next("next-step", "Siguiente movimiento")],
  },
  {
    kind: "essence-client-expansion",
    size: 3,
    keywords: ["empresa", "negocio", "marca", "crecer", "cliente", "expansión", "estrategia"],
    positions: [POSITIONS.context("essence", "Esencia de la marca"), POSITIONS.core("client", "Cliente o audiencia"), POSITIONS.next("expansion", "Expansión posible")],
  },
  {
    kind: "reality-risk-opportunity",
    size: 3,
    keywords: ["decisión", "riesgo", "oportunidad", "invertir", "recursos", "cambio"],
    positions: [POSITIONS.context("reality", "Realidad y recursos"), POSITIONS.tension("risk", "Riesgo a considerar"), POSITIONS.next("opportunity", "Oportunidad aprovechable")],
  },
  {
    kind: "voice-connection-recognition",
    size: 3,
    keywords: ["comunicación", "voz", "comunidad", "visibilidad", "reconocimiento", "público"],
    positions: [POSITIONS.core("voice", "Voz que necesita expresarse"), POSITIONS.direction("connection", "Conexión con la audiencia"), POSITIONS.next("recognition", "Reconocimiento posible")],
  },
];

const DOMAIN_KEYWORDS: Record<MaraDomain, string[]> = {
  personal: ["yo", "personal", "vida", "decisión", "crecer", "propósito", "miedo", "cambio"],
  business: ["negocio", "empresa", "marca", "cliente", "ventas", "equipo", "proyecto", "estrategia", "dinero"],
  relationships: ["relación", "pareja", "familia", "amigo", "comunidad", "persona", "vínculo", "conexión"],
};

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreKeywords(question: string, keywords: string[]): number {
  const normalized = normalize(question);
  return keywords.reduce((score, keyword) => score + (normalized.includes(normalize(keyword)) ? 1 : 0), 0);
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function defaultDomain(question: string): MaraDomain {
  const scores = (Object.keys(DOMAIN_KEYWORDS) as MaraDomain[]).map((domain) => ({
    domain,
    score: scoreKeywords(question, DOMAIN_KEYWORDS[domain]),
  }));
  return scores.sort((a, b) => b.score - a.score)[0]?.domain ?? "business";
}

function inferSpread(question: string, size: SpreadSize): SpreadDefinition {
  const candidates = SPREADS.filter((spread) => spread.size === size);
  if (size === 1) return candidates[0];
  return candidates
    .map((spread, index) => ({ spread, score: scoreKeywords(question, spread.keywords), index }))
    .sort((a, b) => b.score - a.score || a.index - b.index)[0].spread;
}

function cardMatch(card: MaraCard, query: string): number {
  const normalized = normalize(query);
  return unique([...card.keywords, ...card.roles, card.name])
    .reduce((score, term) => score + (normalized.includes(normalize(term)) ? 1 : 0), 0);
}

function chooseCards(cards: readonly MaraCard[], question: string, positions: ReadingPosition[], cardIds?: string[]): MaraCard[] {
  if (cardIds?.length) {
    const requested = cardIds.map((id) => cards.find((card) => card.id === id)).filter((card): card is MaraCard => Boolean(card));
    if (requested.length === positions.length) return requested;
  }

  const ranked = [...cards]
    .map((card, index) => ({ card, score: cardMatch(card, question), index }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const chosen: MaraCard[] = [];
  for (const position of positions) {
    const candidate = ranked.find(({ card }) => !chosen.includes(card) && (card.roles.includes(position.key) || card.roles.includes(position.role)));
    chosen.push(candidate?.card ?? ranked.find(({ card }) => !chosen.includes(card))!.card);
  }
  return chosen;
}

export class MaraOracleEngine {
  constructor(private readonly cards: readonly MaraCard[]) {
    if (cards.length !== 20) throw new Error(`MARA requiere exactamente 20 cartas; se recibieron ${cards.length}.`);
  }

  getCards(): readonly MaraCard[] {
    return this.cards;
  }

  classifyQuestion(question: string): MaraDomain {
    return defaultDomain(question);
  }

  selectSpread(question: ReadingQuestion): SpreadDefinition {
    const size = question.spreadSize ?? 1;
    return inferSpread(question.text, size);
  }

  createReading(question: ReadingQuestion, cardIds?: string[]): MaraReading {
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
        orientation: question.orientations?.[index] === "reversed" ? "reversed" : "upright",
      })),
      focus,
      cautions,
    };
  }
}

export { SPREADS };

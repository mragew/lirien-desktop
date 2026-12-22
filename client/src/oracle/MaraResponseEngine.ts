import type { MaraCard, MaraDomain, MaraReading, SelectedCard } from "./MaraOracleEngine";
import { oracleIdentity } from "./OracleIdentity";

export type MaraResponse = {
  title: string;
  shortText: string;
  overlayText: string;
  fullText: string;
  advice: string;
  disclaimer: string;
  cardSummaries: string[];
};

const DOMAIN_LABELS: Record<MaraDomain, string> = {
  personal: "tu proceso personal",
  business: "tu camino empresarial",
  relationships: "tus vínculos y comunidad",
};

const ADVICE_KIND_BY_DOMAIN: Record<MaraDomain, string> = {
  personal: "personal",
  business: "business",
  relationships: "relationships",
};

const POSITION_WORDS: Record<string, string> = {
  origin: "el contexto de origen",
  situation: "la situación actual",
  direction: "la dirección disponible",
  advice: "el enfoque que conviene considerar",
  essence: "la esencia que debe conservarse",
  form: "la forma que puede expresarla",
  impulse: "la energía para comenzar",
  risk: "el riesgo que requiere atención",
  opportunity: "la posibilidad que se abre",
  preparation: "la preparación necesaria",
  presence: "la presencia que estás construyendo",
  connection: "la conexión con otras personas",
  client: "la necesidad del cliente o audiencia",
  proposal: "la propuesta de valor",
  experience: "la experiencia acumulada",
  "next-step": "el siguiente paso",
  expansion: "el alcance que puede crecer",
  reality: "los recursos y la realidad concreta",
  voice: "la voz que necesita expresarse",
  recognition: "la valoración que puede confirmarse",
  focus: "el foco de tu pregunta",
};

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function cardAdvice(card: MaraCard, domain: MaraDomain): string {
  const preferred = card.advice.find((item) => item.kind === ADVICE_KIND_BY_DOMAIN[domain]);
  return clean(preferred?.text || card.baseAdvice);
}

function withoutPrefix(value: string): string {
  return value.replace(/^(En lo personal|En el trabajo o negocio|En tus relaciones),?\s*/i, "");
}

function summarizeCard(selected: SelectedCard, domain: MaraDomain): string {
  const { card, position } = selected;
  const meaning = card.centralMeaning.replace(/\.$/, "");
  const contextual = withoutPrefix(cardAdvice(card, domain));
  return `${card.name} — ${position.label}: ${meaning}. ${contextual}`;
}

function combineTwo(reading: MaraReading): string {
  const [first, second] = reading.cards;
  if (!first || !second) return "La lectura necesita dos cartas para explicar una relación.";
  const firstMeaning = first.card.centralMeaning.replace(/\.$/, "");
  const secondMeaning = second.card.centralMeaning.replace(/\.$/, "");
  const firstPosition = POSITION_WORDS[first.position.key] ?? first.position.label.toLocaleLowerCase("es");
  const secondPosition = POSITION_WORDS[second.position.key] ?? second.position.label.toLocaleLowerCase("es");
  return `${first.card.name} coloca en el centro ${firstMeaning}; ${second.card.name} muestra cómo considerar ${secondMeaning}. En conjunto, ${firstPosition} necesita relacionarse con ${secondPosition}, no tratarse como una señal aislada.`;
}

function combineThree(reading: MaraReading): string {
  const [first, second, third] = reading.cards;
  if (!first || !second || !third) return "La lectura necesita tres cartas para construir el proceso completo.";
  const firstMeaning = first.card.centralMeaning.replace(/\.$/, "");
  const secondMeaning = second.card.centralMeaning.replace(/\.$/, "");
  const thirdMeaning = third.card.centralMeaning.replace(/\.$/, "");
  return `${first.card.name} aporta ${firstMeaning}; ${second.card.name} describe la tensión o realidad de ${secondMeaning}; y ${third.card.name} orienta el siguiente movimiento hacia ${thirdMeaning}. La lectura propone una secuencia de observación, decisión y acción, no una garantía de resultado.`;
}

function combinedAdvice(reading: MaraReading): string {
  const [first, second, third] = reading.cards;
  if (!first || !second) return cardAdvice(first?.card ?? reading.cards[0].card, reading.domain);
  if (!third) {
    const firstAction = withoutPrefix(cardAdvice(first.card, reading.domain));
    const secondAction = withoutPrefix(cardAdvice(second.card, reading.domain));
    return `Integra ambas cartas con una prueba concreta: ${firstAction.toLocaleLowerCase("es")} Después, revisa el límite señalado por la segunda carta: ${secondAction.toLocaleLowerCase("es")}`;
  }
  const next = cardAdvice(third.card, reading.domain);
  const caution = second.card.warning.replace(/\.$/, "");
  return `Da un siguiente paso pequeño y verificable: ${withoutPrefix(next).toLocaleLowerCase("es")} Antes de comprometer más recursos, considera que ${caution.toLocaleLowerCase("es")}.`;
}

function titleFor(reading: MaraReading): string {
  const names = reading.cards.map(({ card }) => card.name).join(" · ");
  return reading.cards.length === 1 ? names : `Lectura ${oracleIdentity.publicName} · ${names}`;
}

export class MaraResponseEngine {
  respond(reading: MaraReading): MaraResponse {
    const count = reading.cards.length;
    const domainLabel = DOMAIN_LABELS[reading.domain];
    const relation = count === 1
      ? `${reading.cards[0].card.name} enfoca ${domainLabel}.`
      : count === 2
        ? combineTwo(reading)
        : combineThree(reading);
    const advice = combinedAdvice(reading);
    const cardSummaries = reading.cards.map((card) => summarizeCard(card, reading.domain));
    const fullText = `La pregunta observa ${domainLabel}. ${relation} ${oracleIdentity.responseLabel}: ${advice}`;
    const shortText = count === 1
      ? `${reading.cards[0].card.name}: ${withoutPrefix(cardAdvice(reading.cards[0].card, reading.domain))}`
      : relation;

    return {
      title: titleFor(reading),
      shortText: clean(shortText),
      overlayText: clean(fullText).slice(0, 420),
      fullText: clean(fullText),
      advice: clean(advice),
      disclaimer: "Lectura simbólica para abrir perspectivas; no sustituye asesoría profesional ni garantiza resultados.",
      cardSummaries,
    };
  }
}

import { MaraOracleEngine, type MaraCard, type SpreadSize } from "../client/src/oracle/MaraOracleEngine";
import { MaraResponseEngine } from "../client/src/oracle/MaraResponseEngine";

export function createMaraOracleRuntime(cards: readonly MaraCard[]) {
  const oracle = new MaraOracleEngine(cards);
  const responder = new MaraResponseEngine();

  return (question: string, spreadSize: number, options: { orientations?: Array<"upright" | "reversed"> } = {}) => {
    const size = Math.max(1, Math.min(3, Math.round(Number(spreadSize) || 1))) as SpreadSize;
    const reading = oracle.createReading({ text: question, spreadSize: size, orientations: options.orientations });
    const response = responder.respond(reading);
    return {
      domain: reading.domain,
      spread: reading.spread,
      positions: reading.positions,
      focus: reading.focus,
      cautions: reading.cautions,
      cards: reading.cards.map(({ card, position, orientation }) => ({ card, position, orientation })),
      response,
    };
  };
}

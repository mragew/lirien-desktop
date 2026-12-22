import {
  MaraOracleEngine,
  type MaraCard,
  type MaraDomain,
  type MaraReading,
  type ReadingPosition,
  type ReadingQuestion,
  type SelectedCard,
  type SpreadKind,
  type SpreadSize,
} from "./MaraOracleEngine";

/** Tipos neutrales de dominio; se mantienen aliases MARA durante la transición. */
export type OracleDomain = MaraDomain;
export type OracleCard = MaraCard;
export type OracleReading = MaraReading;
export type OracleReadingPosition = ReadingPosition;
export type OracleQuestion = ReadingQuestion;
export type OracleSelectedCard = SelectedCard;
export type OracleSpreadKind = SpreadKind;
export type OracleSpreadSize = SpreadSize;

/**
 * Fachada neutral del motor de lectura.
 * La implementación de selección, tiradas y combinaciones sigue siendo la
 * validada en MARA 1.0.4 hasta que se apruebe una evolución funcional.
 */
export class OracleEngine extends MaraOracleEngine {}

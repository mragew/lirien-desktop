import { MaraResponseEngine, type MaraResponse } from "./MaraResponseEngine";
import type { OracleReading } from "./OracleEngine";

export type OracleResponse = MaraResponse;

/**
 * Fachada pública de respuestas de LIRIEN.
 * El comportamiento de cartas permanece compatible con MARA 1.0.4 mientras
 * la identidad, el texto de respuesta y la voz se resuelven desde OracleIdentity.
 */
export class OracleResponseEngine extends MaraResponseEngine {
  respond(reading: OracleReading): OracleResponse {
    return super.respond(reading);
  }
}

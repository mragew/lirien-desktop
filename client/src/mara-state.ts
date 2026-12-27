import { oracleIdentity } from "./oracle/OracleIdentity";

export type MaraConnectionState = "waiting" | "searching" | "connected" | "offline" | "ended" | "error" | "disconnected";

export type MaraOverlayState = {
  version: string;
  connection: MaraConnectionState;
  username: string;
  roomId?: string;
  viewerCount: number;
  followerCount?: number;
  chat: Array<{ user: string; comment: string }>;
  queue: string[];
  ticker: string;
  fanTicker: string;
  activeEvent: string;
  activeUser: string;
  activeGift: string;
  cards: number;
  cardNames?: string[];
  readingTitle: string;
  readingText: string;
  cardSegments?: Array<{ name: string; position?: string; meaning: string; advice: string }>;
  readingSynthesis?: string;
  readingAdvice?: string;
  readingDisclaimer?: string;
  gratitude?: string;
  domain?: string;
  spread?: string;
  positions?: string[];
  readingActive?: boolean;
  presentationActive?: boolean;
  readingSequence?: number;
  cardIntervalMs?: number;
  cardDurationMs?: number;
  readingQueue?: number;
  animation: string;
  timestamp: number;
  activity?: Array<{ type: string; user: string; gift?: string; action?: string; cards?: number; state?: string; timestamp: number }>;
};

export const initialMaraOverlayState: MaraOverlayState = {
  version: oracleIdentity.version,
  connection: "waiting",
  username: "@mragew.games",
  viewerCount: 0,
  followerCount: 0,
  chat: [],
  queue: ["@carlosm", "@sofi.yang", "@luisortiz", "@mariana", "@diegom", "@valentina"],
  ticker: `${oracleIdentity.publicName} está lista para recibir el próximo evento del LIVE`,
  fanTicker: "FAN CLUB · Esperando nuevos miembros",
  activeEvent: "idle",
  activeUser: "@usuario",
  activeGift: "",
  cards: 0,
  presentationActive: false,
  readingSequence: 0,
  cardIntervalMs: 1400,
  cardDurationMs: 12000,
  readingTitle: "ESPERANDO LECTURA",
  readingText: "LIRIEN está lista para recibir preguntas, seguidores, tap tap acumulados y regalos configurados.",
  animation: "ambient",
  timestamp: Date.now(),
  activity: [],
};

export function connectionLabel(connection: MaraConnectionState) {
  return {
    waiting: "ESPERANDO USUARIO",
    searching: "BUSCANDO LIVE",
    connected: "LIVE CONECTADO",
    offline: "USUARIO NO ESTÁ EN LIVE",
    ended: "LIVE FINALIZADO",
    error: "ERROR DE CONEXIÓN",
    disconnected: "DESCONECTADO",
  }[connection];
}

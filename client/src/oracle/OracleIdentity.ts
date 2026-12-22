export type OracleIdentity = {
  publicName: string;
  legacyName: string;
  descriptor: string;
  responseLabel: string;
  loreName: string;
  sourceCompany: string;
  version: string;
  hologramAsset: string;
  hologramAlt: string;
};

export type OracleGiftRule = {
  gift: string;
  reading: string;
};

/**
 * Identidad pública de la evolución de MARA hacia LIRIEN.
 *
 * El núcleo de cartas y LIVE continúa siendo compatible con MARA 1.0.4.
 * El núcleo de cartas conserva sus nombres técnicos MARA durante la transición;
 * la identidad visible y el asset del overlay ya pertenecen a LIRIEN.
 */
export const oracleIdentity: OracleIdentity = {
  publicName: "LIRIEN",
  legacyName: "MARA",
  descriptor: "Oráculo Digital de AGEW MARK",
  responseLabel: "LIRIEN RESPONDE",
  loreName: "Neferlari",
  sourceCompany: "AGEW MARK",
  version: "1.0.4",
  hologramAsset: "/assets/lirien-hologram-approved.png",
  hologramAlt: "LIRIEN holográfica",
};

export const oracleGiftRules: OracleGiftRule[] = [
  { gift: "SEGUIDOR", reading: "bienvenida y preguntas generales" },
  { gift: "1.000 TAPS", reading: "selección de persona · sin cartas" },
  { gift: "ROSITA", reading: "1 carta" },
  { gift: "QUIÉREME", reading: "Fan Club · sin cartas" },
  { gift: "CORAZÓN COREANO", reading: "1 carta + 1 posición" },
  { gift: "ROSQUILLA", reading: "2 cartas + 3 posiciones" },
  { gift: "CORAZÓN CON LAS MANOS", reading: "3 cartas + respuesta" },
];

export const oracleLore = {
  principle: "resonancia",
  world: "Elyon",
  nexus: "Nexus",
  records: "Registros Resonantes",
  threshold: "Umbral",
} as const;

# Evidencia verificada de StreamToEarn

Fuente local analizada: `/home/ubuntu/maraoracle/reference-assets/streamearn-asar/src/tiktoklive/ttIpcEvents.js` y `src/main.js`. El flujo real separa autorización de TikTok y conexión de eventos LIVE. El proceso de conexión recibe `username` y `byServerSignature`, crea `TikTokLiveConnection(username)`, registra chat, regalos, follows, likes, shares, miembros, room users, fin de stream, super fans y datos decodificados de Fan Club. También implementa desconexión explícita, reconexión, reintentos offline y cambio de host de firma.

El archivo `ttIpcEvents.js` expone además un evento `getGifts` que crea una conexión por username y llama `fetchAvailableGifts()`. El catálogo devuelto se usa para que la interfaz conozca los regalos reales, en vez de asumir que una etiqueta local como Rosita o Rosquilla es suficiente.

El `main.js` extraído contiene un flujo de autorización TikTok en ventana Electron. Abre una URL oficial de autorización, controla redirects y popups, bloquea protocolos externos no permitidos y espera parámetros de retorno como `tiktokLoginToken`, `tiktokError`, `tiktokLinked` o `tiktokLinkError`. Ese flujo requiere un backend y credenciales de aplicación; no se debe falsificar con un botón local.

Implicación para MARA-ADMIN: la configuración de regalos debe poder cargar el catálogo real, mapear nombre/ID de TikTok a reglas MARA y persistir ese mapeo. El centro de control debe quedar separado de la escena overlay. La autorización oficial y la observación de eventos son módulos relacionados pero no idénticos.

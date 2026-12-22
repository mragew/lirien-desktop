# LIRIEN Desktop 1.0.4 — Fase 5: aceptación de producción

## Alcance

La Fase 5 endurece la implementación de las fases anteriores antes de generar un instalador. No genera build, no ejecuta GitHub Actions y no sustituye la prueba real con TikTok LIVE Studio.

## Correcciones incluidas

- La carta seleccionada por el motor se transporta explícitamente al estado del overlay mediante `cardNames`; el overlay ya no debe inferir la carta únicamente por tiempo o etiqueta.
- El catálogo y las reglas de producción se resuelven por `giftId` real. El nombre visible del regalo no puede activar una regla por coincidencia textual.
- El catálogo real solo se consulta con autorización TikTok vigente y después de conectar un LIVE.
- El health check verifica la existencia de las 20 imágenes de cartas, además del holograma y el renderer.
- Los endpoints públicos de perfil y salud no exponen rutas absolutas del sistema local.
- Se mantiene la salida pública sin tokens, cookies ni diagnósticos internos de autorización.

## Criterios de aceptación pendientes de ejecución externa

1. Ejecutar `pnpm check`, `pnpm test`, las pruebas directas del motor y `node --check`.
2. Ejecutar `pnpm build:static` únicamente con autorización explícita.
3. Crear o instalar un build autorizado en Windows.
4. Confirmar que `http://127.0.0.1:8790/lirien-overlay/index.html` devuelve la escena vertical.
5. Confirmar `/api/lirien/health` con `serverState: ready`, `cardCount: 20` y `cardsReady: true`.
6. Autorizar TikTok mediante OAuth 2.0 + PKCE.
7. Conectar un usuario con LIVE activo.
8. Cargar el catálogo real y mapear regalos por `giftId`.
9. Verificar en vivo seguir, 2.000 tap tap, Quiéreme, Rosita, Rosquilla y Corazón en las manos.
10. Confirmar que una racha repetible produce una sola lectura agrupada.
11. Confirmar que un regalo sin regla solo queda registrado.
12. Confirmar reconexión, LIVE offline y finalización sin cerrar LIRIEN.
13. Cargar la URL como Browser Source o capturar la ventana vertical en TikTok LIVE Studio.
14. Confirmar TTS en el sistema operativo objetivo y su comportamiento cuando no esté disponible.

## Estado

La implementación de código queda preparada para esta aceptación. La fase no se considera cerrada hasta ejecutar los puntos externos en el entorno autorizado del propietario.

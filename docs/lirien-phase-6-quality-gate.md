# LIRIEN — Fase 6: puerta de calidad y preparación de entrega

**Versión:** 1.0.4  
**Producto:** LIRIEN Desktop  
**Titular:** AGEW INDUSTRIES S.A.S. / AGEW MARK

## Objetivo

Esta fase convierte los criterios críticos del contrato y de la aceptación de producción en comprobaciones repetibles dentro del repositorio. No genera instaladores, no ejecuta GitHub Actions y no sustituye la prueba externa en Windows, TikTok LIVE o TikTok LIVE Studio.

## Controles automatizados

`node desktop/preflight.cjs` comprueba:

- versión `1.0.4` y nombre de paquete `lirien-desktop`;
- existencia de exactamente 20 cartas, IDs no duplicados e imagen JPG correspondiente;
- existencia del holograma aprobado y del logo de AGEW MARK;
- presencia en el contrato de las seis reglas absolutas: seguir, 2.000 tap tap, Quiéreme/Fan Club, Rosita, Rosquilla y Corazón en las manos;
- protección del motor para exigir `giftId` real antes de generar una lectura;
- precondiciones de autorización TikTok y LIVE activo antes de cargar el catálogo real;
- existencia del endpoint público de health del overlay;
- salida con código distinto de cero si alguna condición falla.

La prueba `desktop/preflight.test.cjs` integra este control con Node Test.

## Validación ejecutada en Sandbox

- `node desktop/preflight.cjs`: aprobado.
- `node --test desktop/*.test.cjs`: 46 pruebas aprobadas, incluyendo usuario X, IA con fallback y giftId obligatorio.
- `pnpm test`: 123 pruebas aprobadas.
- `pnpm check`: aprobado.
- `node --check` de los módulos CommonJS principales y del preflight: aprobado.
- `git diff --check`: limpio.

## Fuera del alcance de Sandbox

Todavía no se declara la aplicación lista para producción. Requiere una aceptación externa autorizada que incluya:

1. build de Windows autorizado y arranque del instalador;
2. credenciales y scopes aprobados en TikTok Developer;
3. autorización OAuth oficial en Windows;
4. LIVE real con eventos y regalos entregados por TikTok;
5. reconexión y cierre limpio de la sesión LIVE;
6. carga de `http://127.0.0.1:8790/lirien-overlay/index.html` como Browser Source en TikTok LIVE Studio;
7. comprobación visual de 1080×1920, cartas, holograma, TTS y regalos por `giftId`.

La Fase 6 queda, por tanto, como **puerta de calidad de código aprobada**, no como aceptación externa de producción.

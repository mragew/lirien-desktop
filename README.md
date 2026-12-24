# LIRIEN — El Oráculo Digital de AGEW MARK

**Versión pública:** 1.0.4
**Producto:** LIRIEN Desktop
**Empresa:** AGEW INDUSTRIES S.A.S.
**Marca:** AGEW MARK
**País:** Colombia

LIRIEN es una aplicación de escritorio para preparar y operar una experiencia interactiva de AGEW MARK durante transmisiones de TikTok LIVE. La aplicación combina un centro administrativo privado, un motor local de eventos, un catálogo de cartas de AGEW MARK, reglas de regalos y un overlay vertical preparado para TikTok LIVE Studio.

La identidad pública y el repositorio son **LIRIEN — El Oráculo Digital de AGEW MARK**. Algunos canales IPC y aliases HTTP históricos conservan `MARA` para mantener compatibilidad con la versión 1.0.4, pero no forman parte de la interfaz pública.

## Qué está implementado

La versión actual incluye la identidad LIRIEN, el lore empresarial vinculado con AGEW MARK y Neferlari, el holograma frontal aprobado y la composición vertical del overlay.

El centro de control permite editar el usuario del LIVE, consultar el estado de conexión, cargar regalos, asociar reglas y ejecutar pruebas de eventos. El overlay público se sirve en una ruta separada y no expone el panel administrativo.

El editor visual está integrado en un panel independiente debajo del Control Room; no forma parte de la escena pública. Permite ajustar visibilidad, posición, tamaño, rotación, opacidad, alineación, tipografía, fondo y animación. La vista previa y el Browser Source usan el mismo renderer y layout; al aplicar cambios se conserva la configuración en `userData` de Electron y en el respaldo local. Los enlaces heredados a `#/design-editor` redirigen al Control Room.

El overlay es exclusivamente vertical: canvas lógico de **1080 × 1920 (9:16)**. En un navegador anfitrión horizontal permanece centrado, se escala proporcionalmente con `contain` y deja transparente el espacio sobrante. Su composición conserva encabezado, holograma a la izquierda e información a la derecha, respuesta, tres cartas horizontales, reglas de regalos alineadas a la derecha y dos franjas inferiores. No existe variante horizontal.

El flujo de conexión mantiene tres estados independientes:

| Estado | Función |
|---|---|
| `overlayRunning` | Indica si el servidor local del overlay está activo. |
| `liveConnectionState` | Indica si LIRIEN está esperando, buscando, conectada, offline, finalizada o en error frente a TikTok LIVE. |
| `eventStreamReady` | Indica si el motor puede recibir eventos reales o ejecutar simulaciones. |

El overlay puede estar activo antes de que exista una transmisión. Los eventos reales dependen de que TikTok tenga un LIVE disponible. Las simulaciones se pueden ejecutar sin un LIVE activo.

## Reglas actuales de interacción

Las reglas locales incluyen seguidores, taps, regalos, cartas, Fan Club, movimiento de fila y respuesta automática. El sistema contempla lecturas de una, dos o tres cartas según la dinámica configurada.

Las cartas se almacenan localmente dentro de `client/src/data/`. El motor de identidad y respuesta se encuentra en `client/src/oracle/`. Las imágenes y recursos aprobados se sirven desde `client/public/assets/`.

## Arquitectura

- **Cliente:** React 19, TypeScript 5.9 y Vite.
- **Escritorio:** Electron 39.
- **Proceso principal:** `desktop/main.cjs`.
- **Preload seguro:** `desktop/preload.cjs`.
- **Overlay local:** servidor HTTP persistente en `127.0.0.1:8790`, con perfil principal LIRIEN y vista móvil.
- **Transporte LIVE:** modo visible `Server`; usa el conector actual como fallback local mientras se configura un relay de producción.
- **Autorización TikTok:** Login Kit Desktop OAuth 2.0 + PKCE mediante callback local `127.0.0.1:8791`.
- **Persistencia local:** configuración de regalos, layout, perfil del overlay y tokens OAuth cifrados en el directorio `userData` de Electron.
- **Resolución objetivo:** overlay vertical 9:16 para TikTok LIVE Studio.

## Rutas y endpoints locales

La aplicación expone el overlay en:

```text
http://127.0.0.1:8790/lirien-overlay/index.html

Vista móvil:

```text
http://127.0.0.1:8790/lirien-overlay/mobile.html
```
```

Los endpoints internos disponibles son:

```text
GET /api/mara/health
GET /api/mara/state
GET /api/mara/layout
GET /api/mara/activity
GET /api/mara/profile
GET /api/mara/test-event?kind=rosita

Las rutas equivalentes de identidad pública son `/api/lirien/health`, `/api/lirien/state`, `/api/lirien/layout` y `/api/lirien/test-event`. Las rutas MARA se conservan únicamente como aliases de compatibilidad.
```

`/api/mara/state` devuelve la información del LIVE junto con `overlayRunning`, `liveConnectionState` y `eventStreamReady`.

`/api/mara/test-event` permite probar localmente el flujo de chat, follows, taps, regalos y miembros antes de realizar la prueba con un LIVE real. El endpoint solo está disponible en el servidor local de la aplicación.

## Desarrollo y validación

Instala las dependencias con pnpm y ejecuta los comandos desde la raíz del repositorio.

```bash
pnpm install
pnpm check
pnpm build:static
pnpm desktop:dev
```

Para construir el instalador de Windows:

```bash
pnpm desktop:build
```

Para una validación rápida del proceso Electron:

```bash
node --check desktop/main.cjs
git diff --check
```

El renderer se construye con base relativa para funcionar dentro de `app.asar` y el servidor local sirve la misma salida en `127.0.0.1:8790`. Si el puerto está ocupado, la interfaz expone el diagnóstico y permite reiniciar el servidor desde el centro de control.

## Flujo de prueba recomendado

1. Iniciar LIRIEN Desktop.
2. Confirmar `OVERLAY ACTIVO`.
3. Confirmar `TIKTOK LIVE: ESPERANDO` cuando no haya transmisión.
4. Confirmar `MOTOR DE EVENTOS: LISTO`.
5. Revisar la escena completa y editarla desde el panel inferior; guardar y volver a abrir la app para comprobar la persistencia.
6. Probar que `#/design-editor` vuelve al Control Room, y que la URL `/lirien-overlay/index.html` muestra solo la escena transparente vertical.
7. Ejecutar eventos simulados desde `EVENTOS DE PRUEBA`.
8. Abrir la URL del overlay en una ventana separada.
9. Cargar la URL como fuente web en TikTok LIVE Studio cuando se realice la prueba de transmisión.
10. Configurar las credenciales TikTok Developer mediante `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` y, si aplica, `TIKTOK_REDIRECT_URI`.
11. Pulsar `AUTORIZAR` en LIRIEN y completar el consentimiento visible de TikTok.
12. Repetir la prueba con una cuenta que tenga un LIVE activo.

No se solicitan contraseñas ni cookies dentro de LIRIEN. La autorización oficial usa OAuth 2.0 + PKCE, valida `state`, intercambia el código en el proceso principal y guarda los tokens con `safeStorage` de Electron. TikTok debe tener registrada la redirect URI de escritorio, por defecto `http://127.0.0.1:8791/oauth/tiktok/callback`. La autorización de cuenta no garantiza por sí sola permisos de regalos/eventos LIVE: esos scopes o el relay de eventos deben estar aprobados y configurados por TikTok.

## Fase 5 — Endurecimiento y aceptación de producción

La Fase 5 corrige la identidad estricta de regalos por `giftId`, transporta la carta seleccionada al overlay, verifica las 20 imágenes en el health check, exige autorización y LIVE activo para consultar el catálogo real y evita exponer rutas absolutas del sistema en endpoints públicos. El checklist completo está en [docs/lirien-phase-5-production-acceptance.md](docs/lirien-phase-5-production-acceptance.md).

La aceptación externa todavía requiere un build autorizado, Windows, credenciales TikTok Developer, una cuenta con LIVE activo y TikTok LIVE Studio. El código validado no equivale todavía a una prueba real de producción.

## Fase 6 — Puerta de calidad de código

La puerta de calidad automatizada comprueba la versión `1.0.4`, el paquete público, las 20 cartas y sus imágenes, el holograma, el logo de AGEW MARK y la presencia de las seis reglas absolutas en el contrato. Se ejecuta con `node desktop/preflight.cjs` y está cubierta por `desktop/preflight.test.cjs`. En Sandbox quedó aprobada junto con `pnpm test` (123 pruebas), `pnpm check`, la sintaxis CommonJS y `git diff --check`. El detalle y los límites están en [docs/lirien-phase-6-quality-gate.md](docs/lirien-phase-6-quality-gate.md).

Esta puerta no genera builds ni ejecuta Actions y no se considera aceptación externa: aún hacen falta Windows, OAuth/TikTok Developer, LIVE real, eventos reales y TikTok LIVE Studio.

## Fase 7 — Aceptación externa controlada

La Fase 7 queda preparada con un runbook de ejecución ordenada para Windows, OAuth oficial, servidor local, catálogo real por `giftId`, reglas de regalos, overlay 1080×1920, TTS, Browser Source y reconexión. El documento [docs/lirien-phase-7-external-acceptance.md](docs/lirien-phase-7-external-acceptance.md) separa evidencia real de simulaciones y permanece en estado **PENDIENTE DE EJECUCIÓN EXTERNA** hasta contar con autorización explícita para el build y una prueba con LIVE real.

## Fase 8 — Puerta final de liberación

La Fase 8 documenta el control de release: commit exacto, repetición de pruebas, hash del artefacto, instalación en Windows, actualización, arranque, overlay, OAuth, LIVE, regalos, TTS y recuperación. El checklist está en [docs/lirien-phase-8-release-gate.md](docs/lirien-phase-8-release-gate.md). La generación de `LIRIEN-Setup-1.0.4.exe`, `pnpm desktop:build` y cualquier workflow de GitHub Actions requieren autorización explícita y todavía no se han ejecutado.

## Qué falta para cerrar la hoja de ruta

### Paso 5 — LiveConnector en operación real

El adaptador ya normaliza chat, regalos, follows, likes, shares, miembros, espectadores y finalización del stream. También consolida regalos repetidos y mantiene el overlay separado de los errores de conexión.

Falta completar una prueba de aceptación con un LIVE real activo, confirmar los nombres de regalos que entregue la cuenta objetivo y añadir una política de reconexión controlada para cortes de red. El conector usado depende de un protocolo no oficial de TikTok y puede requerir mantenimiento si ese protocolo cambia.

### Paso 6 — Overlay independiente

La arquitectura y la ruta local ya están implementadas. Falta validar la carga final dentro de TikTok LIVE Studio con la resolución y permisos de fuente web que utilice la instalación de producción.

### Paso 7 — Administración y configuración

El editor interno, la configuración de regalos, la persistencia del layout, el perfil principal del overlay y el panel de configuración de producción ya están disponibles. El panel guarda voz, modo de respuesta, duración, intensidad visual, Fan Club, respuesta automática y enfriamiento entre eventos. La autorización oficial OAuth + PKCE está integrada en el proceso principal, pero requiere las credenciales de la app TikTok Developer y los scopes aprobados para eventos LIVE.

### Paso 8 — Validación de entrega

Antes de distribuir el instalador faltan las pruebas de aceptación en Windows, una revisión de recuperación cuando TikTok está offline, la comprobación de que no se filtren datos privados en el overlay y la generación del instalador `LIRIEN-Setup-1.0.4.exe` para revisión interna.

## Estado de publicación

La implementación se trabaja sobre `mragew/lirien-desktop`, rama `main`, manteniendo la versión `1.0.4`. Antes de generar un nuevo instalador se deben completar `pnpm check`, `pnpm test`, `pnpm build:static`, `node --check desktop/main.cjs` y la prueba de aceptación del overlay en TikTok LIVE Studio.

## Propiedad y licencia

Este software, su identidad, código, reglas, recursos, textos, cartas y configuración pertenecen a **AGEW INDUSTRIES S.A.S.**, operando bajo la marca **AGEW MARK**, Colombia.

El uso del repositorio está regulado por el archivo [LICENSE](./LICENSE). No se concede licencia MIT, GPL, AGPL ni una licencia open source por defecto.

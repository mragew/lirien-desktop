# Plan de fases de LIRIEN AI / Gemini

## Estado de la Fase 1

La Fase 1 deja disponible el circuito base para configurar Gemini desde LIRIEN Desktop:

- Proveedor Gemini encapsulado en `createAiProvider()`.
- API oficial de Gemini Developer API.
- API key gestionada por Electron main mediante `safeStorage`.
- IPC limitado a estado, configuración, restablecimiento, prueba de conexión y prueba de respuesta.
- Configuración IA visible en Home.
- Fallback local determinista.
- Telemetría de fuente, estado y latencia.
- Pruebas automatizadas de conexión válida, autenticación inválida, timeout, respuesta inválida, fallback y aislamiento.

La API key se envía a Google mediante el encabezado `x-goog-api-key`. No se incluye en la URL, el cuerpo de la petición, el renderer, el overlay ni los logs.

La conexión real permanece pendiente de una prueba manual con una API key válida del usuario. Hasta realizarla, LIRIEN no debe mostrar Gemini como conectado de forma confirmada.

## Fase 2 — Diagnóstico y ciclo real de proveedor

### Objetivo

Completar el diagnóstico del proveedor sin tocar las reglas de TikTok, regalos, cartas, prioridades ni cola.

### Alcance

- Consultar la lista de modelos Gemini desde el proceso principal.
- Filtrar modelos que admitan `generateContent`.
- Mostrar únicamente modelos compatibles en la interfaz.
- Mantener entrada manual del modelo como respaldo controlado.
- Separar estados de autenticación, disponibilidad, límite de solicitudes y servicio no disponible.
- Añadir cancelación mediante `AbortController`.
- Añadir reintentos limitados únicamente para errores transitorios 429, 500, 502, 503 y 504.
- Aplicar espera progresiva con límite máximo.
- Evitar reintentos para 400, 401, 403 y respuestas inválidas.
- Impedir solicitudes simultáneas duplicadas del mismo diagnóstico.
- Guardar únicamente metadatos de diagnóstico, nunca la API key.

### Criterios de aceptación

- El renderer recibe estados sanitizados y no recibe credenciales.
- El botón de conexión no permite peticiones concurrentes duplicadas.
- Un timeout o cancelación libera siempre el controlador y los temporizadores.
- Los errores 401 y 403 aparecen como autenticación inválida.
- Los errores 429 aparecen como límite de solicitudes.
- Los errores 5xx aparecen como servicio no disponible.
- Cada caso cuenta con prueba automatizada.

## Fase 3 — Generación real y contrato de interpretación

### Objetivo

Formalizar la petición de generación y conectar Gemini con el contrato existente de LIRIEN sin concederle autoridad sobre el motor local.

### Alcance

- Definir un prompt de sistema separado del contexto de la lectura.
- Enviar pregunta, dominio, usuario, cartas, posiciones, orientación, advertencias y contexto.
- Configurar límite de tokens de salida.
- Mantener respuesta JSON estructurada.
- Validar `fullText`, `overlayText`, `shortText` y `advice`.
- Rechazar campos desconocidos que intenten modificar reglas o eventos.
- Aplicar límites de longitud para overlay y TTS.
- Mantener la selección de cartas, cantidad, prioridad, `giftId`, usuario y cola bajo control local.
- Conservar `aiSource` y `aiStatus` verificables.
- Aislar cada operación mediante `readingId`.

### Criterios de aceptación

- Gemini redacta a partir de cartas ya seleccionadas.
- Gemini no puede crear, eliminar ni cambiar cartas.
- El fallback conserva la lectura local completa.
- La respuesta llega al contrato usado por overlay y TTS.
- Existen pruebas de una, dos y tres cartas.
- Existen pruebas de respuesta extensa, respuesta corta y JSON inválido.

## Estado verificado de Fases 2 y 3

Las Fases 2 y 3 fueron implementadas sobre `desktop/lirien-ai-interpreter.cjs`, sin crear una segunda infraestructura. Se añadieron la consulta filtrada de modelos compatibles con `generateContent`, estados sanitizados de diagnóstico, reintentos limitados para errores transitorios, cancelación con `AbortController`, deduplicación de diagnósticos concurrentes y el nuevo contrato de generación con `systemInstruction`, contexto estructurado y `maxOutputTokens`.

También se añadieron los canales IPC `mara:ai-models` y `mara:ai-cancel`, junto con sus contratos en preload y TypeScript. Las Fases 2 y 3 están aprobadas por pruebas automatizadas simuladas. La prueba real contra Google todavía no se ha ejecutado porque requiere una API key válida del usuario.

La Fase 4 queda aprobada mediante pruebas simuladas. La Fase 5 queda parcialmente verificada: la auditoría automatizada de seguridad y persistencia base está aprobada, pero la batería visual individual y la persistencia real en Windows siguen pendientes.

## Fase 4 — Integración del flujo LIRIEN

### Objetivo

Verificar el recorrido interno completo sin cambiar la autoridad del motor de eventos.

### Alcance

- Confirmar integración con `createAiInterpreter()`.
- Confirmar integración con `createExperienceEngine()`.
- Confirmar el uso de `interpretReading()` y `interpretQuestion()`.
- Verificar el enlace con `MaraOracleRuntime`.
- Verificar preguntas normales sin generación de cartas.
- Verificar lecturas con cartas sin alterar la selección local.
- Confirmar actualización de overlay con `aiSource`, estado y latencia.
- Confirmar que TTS recibe el texto final sin acceder a la API key.
- Probar fallo de Gemini durante una lectura activa.
- Probar dos lecturas simultáneas con usuarios diferentes.

### Criterios de aceptación

- El flujo `pregunta → motor local → cartas → Gemini → respuesta → overlay → TTS` funciona con mocks.
- Una lectura no puede recibir la respuesta de otra.
- Un fallo de Gemini no detiene eventos, overlay, cartas ni TTS local.
- El modo fallback queda visible y diferenciable.
- Las reglas existentes permanecen sin cambios.

## Fase 5 — Diagnóstico funcional, persistencia y seguridad

### Estado verificado

Se añadieron pruebas de flujo para el motor local, `MaraOracleRuntime`, preguntas normales, interpretación de lecturas, entrega al overlay mediante `onReading`, entrega al TTS, fallback, aislamiento concurrente por `readingId` y auditoría estática de `safeStorage` e IPC. Estas pruebas simuladas están aprobadas.

La interfaz todavía no ejecuta una batería visual de ocho diagnósticos independientes ni se ha realizado una prueba real con una API key. Por esa razón, la Fase 5 queda verificada en su base automatizada, pero la validación funcional de escritorio y la persistencia real en Windows siguen pendientes.

### Objetivo

Cerrar la validación de escritorio antes de cualquier prueba real con TikTok LIVE.

### Pruebas desde la interfaz

1. Autenticación de la API key.
2. Disponibilidad del modelo.
3. Generación literal de `LIRIEN GEMINI CONECTADO.`.
4. Interpretación de una lectura estructurada.
5. Flujo completo con motor, overlay y TTS.
6. Fallback después de un error simulado.
7. Persistencia tras cerrar y abrir la aplicación.
8. Auditoría de seguridad del renderer, almacenamiento y endpoints del overlay.

### Criterios de aceptación

- Cada prueba muestra su propio estado y diagnóstico.
- La persistencia usa únicamente `safeStorage`.
- `safeStorage` no disponible produce error seguro y no guarda texto plano.
- La API key no aparece en `localStorage`, `sessionStorage`, archivos públicos, logs ni respuestas IPC.
- El overlay no expone configuración ni credenciales.
- La prueba real queda separada de las pruebas simuladas.

## Orden de ejecución

1. Completar y validar la Fase 1 actual.
2. Implementar Fase 2 con mocks y pruebas de errores.
3. Implementar Fase 3 sobre el intérprete existente.
4. Implementar Fase 4 sobre el flujo actual de LIRIEN.
5. Implementar Fase 5 y ejecutar la auditoría final.
6. Solicitar al usuario la API key para la primera prueba real.
7. Ejecutar la prueba real desde la interfaz.

## Fase 6 — Validación real controlada

La Fase 6 no estaba definida en el documento original. Se establece como la etapa posterior a las pruebas simuladas y no implica nuevos cambios en reglas de TikTok, regalos, cartas, prioridades o cola.

Su alcance será introducir la API key del usuario desde la interfaz, consultar modelos, ejecutar `PROBAR CONEXIÓN`, ejecutar `PROBAR RESPUESTA IA`, verificar una lectura real con overlay y TTS, retirar la clave con `USAR FALLBACK` y registrar el resultado observado. Esta fase no se puede marcar como aprobada sin una respuesta real de Google Gemini.

Cada fase debe terminar con `pnpm check`, pruebas automatizadas, `pnpm build:static`, `node --check` para los archivos Electron, `git diff --check` y un commit separado en `feat/lirien-ai-providers`. No se generarán instaladores ni releases durante estas fases.

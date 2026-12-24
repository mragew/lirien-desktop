# LIRIEN Desktop 1.0.4 — Auditoría Fase 7A y 7B

## Fase 7A — Configuración audiovisual y cadencia

La configuración de producción de LIRIEN ahora concentra los parámetros que afectan la experiencia, sin mezclar credenciales de TikTok ni edición visual del overlay.

### Audio

- Música ambiental local integrada desde `client/public/audio/lirien-mystic-business.mp3`.
- Música desactivada por defecto para evitar reproducción inesperada.
- Reproducción, pausa, reanudación y detención mediante IPC seguro.
- Volumen de música independiente del TTS.
- Bucle configurable y pista persistente.
- Ducking automático durante TTS, con recuperación al finalizar o fallar la voz.
- El fallo de audio no detiene la cola, las cartas, las respuestas ni el overlay.
- El asset se sirve con `audio/mpeg` y se valida en preflight.

### TTS

- Volumen independiente de la música.
- Velocidad configurable entre 80 y 220.
- Windows utiliza `System.Speech.Synthesis.SpeechSynthesizer.Volume`.
- Sandbox/Linux utiliza amplitud de `espeak`.
- Botón de prueba de voz desde Configuración.
- Modo silencioso no lanza procesos de audio.
- El texto se sanitiza y la voz anterior se detiene antes de iniciar otra.

### Cadencia

- `eventCooldown`: pausa social general.
- `cardIntervalMs`: intervalo visual entre cartas.
- `readingRecoveryMs`: recuperación antes de liberar el siguiente turno.
- La duración se calcula según el número de cartas: una, dos o tres cartas.
- La prioridad de la cola no se reemplaza por la cadencia.
- Un evento inmediato conserva su prioridad; la cadencia solo controla la presentación y la liberación del turno.

## Fase 7B — Auditoría interna simulada

Se validaron las rutas funcionales sin depender de un dispositivo de audio real:

1. Pregunta sola: no fuerza carta y conserva respuesta base.
2. Seguir: una pregunta y una carta.
3. Tap tap: se procesa por umbral acumulado, no por cada tap.
4. Rosita: una carta y promoción de una posición dentro del mismo nivel de prioridad.
5. Quiéreme: dos cartas y Fan Club.
6. Rosquilla: dos cartas y promoción de dos posiciones dentro del mismo nivel de prioridad.
7. Corazón en las manos: tres cartas y lectura profunda.
8. Regalo sin `giftId`: no genera lectura configurada.
9. Música activa durante lectura: la lectura continúa aunque el audio no esté disponible.
10. TTS iniciado: música atenuada.
11. TTS terminado o fallido: música restaurada.
12. Pausa y reanudación: la cola no se reinicia ni pierde usuarios.
13. Detención: la pista vuelve a posición cero y no queda reproduciéndose.
14. Configuración persistente: volumen, velocidad, cadencia y música se normalizan y guardan.

## Evidencia automatizada

- CommonJS: correcto, incluyendo pruebas de música y TTS.
- Vitest: `123/123`.
- TypeScript: `pnpm check` correcto.
- Sintaxis CommonJS: correcta.
- Preflight: correcto, versión `1.0.4`, 20 cartas y asset musical presente.
- `git diff --check`: limpio.
- No se generó build, instalador ni GitHub Action.

## Límites de esta fase

La Fase 7B interna no prueba todavía el volumen físico de Windows, la mezcla de audio de TikTok LIVE Studio, la captura de Browser Source ni la respuesta de una cuenta LIVE real. Esas comprobaciones pertenecen a la Fase 7C externa.

## Siguiente fase

### Fase 7C — Aceptación externa controlada

- Ejecutar la aplicación en Windows.
- Probar reproducción musical por salida real.
- Confirmar que el TTS se escucha por encima de la música.
- Confirmar que el ducking es perceptible y recupera el nivel.
- Abrir `/lirien-overlay/index.html` como Browser Source en TikTok LIVE Studio.
- Verificar nitidez, resolución 1080 × 1920 y proporción 9:16.
- Conectar una cuenta autorizada y un LIVE activo.
- Probar un follow, una Rosita, una Rosquilla y un Corazón en las manos.
- Confirmar que los eventos corresponden a usuarios y `giftId` reales.
- Confirmar que no se generan cartas por viewers ni por eventos técnicos.

Después de completar la Fase 7C se podrá evaluar la Fase 8 de aceptación de producción. El build sigue bloqueado hasta autorización explícita.

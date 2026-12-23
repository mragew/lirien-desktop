# Investigación de referencias Tarot LIVE

Fecha: 2026-12-23

## Mystic Tarot / TikLive Games
Fuente: https://tiklivegames.io/game/mystic-tarot-tiktok-live-game

Producto comercial cerrado dentro de TikPilot/TikLive Games. Precio indicado desde US$13.99/mes. Disponible para Windows, macOS y Android. Permite preguntas o emoji de bola de cristal, cola, nombre y foto del viewer, cartas por posición, significado, veredictos, reglas por regalo, spreads de 1/3/5 cartas, TTS/coanfitrión de IA y formatos vertical/horizontal/cuadrado para LIVE Studio. Es configurable, pero no ofrece código fuente.

## TarotCaller
Fuente: https://apps.microsoft.com/detail/9p9k4dps6gvx?hl=en-US&gl=US

Aplicación instalable de Microsoft Store. Pone cartas de tarot en streams, tiene controlador, mesa interactiva, display de salida para OBS Window Capture o Browser Source, catálogo de 78 cartas, spreads de 1/3/5 cartas y cruz/caballo/celta, animaciones, zoom, cartas reversas, significados, viewers de TikTok/YouTube/Twitch/Kick, nombre y foto del viewer, fondos y temas de cartas propios. No es un juego de tarot IA completo como Mystic Tarot: es más una herramienta de mesa/controlador, pero sirve para estudiar separación Controller -> Table -> Display -> Viewers y la salida Browser Source.

## AI Tarot
Fuente: https://github.com/juliabush/ai-tarot

Repositorio Next.js/React/TypeScript/Tailwind/Framer Motion/OpenAI. Usuario pregunta, se sortean cartas y se genera respuesta en streaming con efecto typewriter. No integra TikTok LIVE. Útil para estudiar motor de pregunta + cartas + respuesta IA.

## Sigmond Tech Tarot
Fuente: https://github.com/signalwire/sigmond-techtarot

Repositorio completo de una experiencia de tarot con agente IA. Incluye frontend interactivo, baraja definida en JSON, imágenes de cartas, tirada de tres cartas Past/Present/Future, posiciones, cartas derechas/invertidas, animación de reparto, interfaz de volteo y un agente Python que interpreta la lectura mediante voz. Usa SignalWire/WebRTC para la conversación de voz, por lo que no es un conector TikTok, pero sí es la referencia más completa encontrada para estudiar la lógica de cartas, posiciones, interpretación y experiencia visual en un proyecto funcional.

## ArcanAI / Mystic AI / Tableu

También aparecieron proyectos abiertos como ArcanAI, qiubit/mystic-ai, julianduque/tarot-arcana, henryperkins/tarot y franklinandina141-design/intuitive-tarot-production. Son alternativas para comparar prompts, selección de cartas, spreads y respuestas generadas, pero deben verificarse individualmente antes de considerarlos base de producción. No hay evidencia de que integren TikTok LIVE, gifts, cola ni reglas por giftId.

## TikTok Live Kit
Fuente: https://github.com/duycuf/tiktok-live-kit

Repositorio MIT abierto. Framework para juegos/overlays TikTok LIVE. Incluye normalización, deduplicación, combos, reglas giftId/nombre, cola, TTS, modo de prueba, panel de control, temas, draws/sorteos, overlay separado, WebSocket y salida Browser Source o ventana capturable. Tiene arquitectura Core -> Control panel + Overlay. Usa 1080x1920 para Browser Source. No trae un tema Tarot terminado; se deben crear los assets y theme.

## TikTok Live Games
Fuente: https://github.com/vamnguyen/tiktok-live-games

Repositorio abierto de juegos interactivos. Tiene eventos normalizados, reglas por giftId, servidor, dashboard, debugger, cola, rooms y overlays. No es tarot, pero sirve de referencia para gift -> estado -> juego -> overlay.

## Guess Your Future
Producto: https://livecade.io/games/guess-your-future/
Repositorio documental: https://github.com/livecade/guess-your-future-tiktok-live-game

La experiencia comercial tiene cola, regalos que saltan posiciones, 1/2/3 cartas, TTS, banco de fortunas editable, AI fortunes, simulador sin LIVE y Browser Source. El repositorio aclara que no contiene el código funcional: documenta un juego alojado en Livecade.

## TikTok Live Kit y borrosidad
El framework usa panel/control separado del overlay real. Browser Source recomendado a 1080x1920; también permite abrir overlay.bat como ventana para captura. La captura de una ventana pequeña escalada puede producir borrosidad; Browser Source renderiza directamente el HTML a resolución objetivo.

## Conclusión actualizada
La referencia de código más completa para la lógica de cartas + IA es **Sigmond Tech Tarot**, complementada por **AI Tarot** para el streaming de interpretación y por **TikTok Live Games/TikTok Live Kit** para eventos, cola, regalos y overlay. TarotCaller sigue siendo útil para probar una aplicación instalable, pero no es una base de código equivalente.

No encontré un único repositorio abierto que ya combine simultáneamente tarot, IA, TikTok LIVE, regalos, cola, TTS y un instalador Windows. Por tanto, no sería correcto presentar AI Tarot o Sigmond como una solución TikTok lista. La base técnica más cercana para LIRIEN es una integración por capas:

```text
TikTok Live Games / TikTok Live Kit
  eventos, gifts, cola, deduplicación y overlay
        +
Sigmond Tech Tarot / AI Tarot
  baraja, spreads, significados, prompt IA y respuesta progresiva
        =
LIRIEN
```

La lógica de cartas que debe existir en LIRIEN no puede ser una respuesta fija. Debe modelar: deck, carta, orientación, posición, cantidad de cartas, significado, consejo, síntesis, duración, prioridad y regla que originó la lectura. Los regalos deben seleccionar el tipo de spread; la IA solo debe interpretar las cartas ya seleccionadas y no decidir por sí sola si hubo una lectura.

# LIRIEN Desktop 1.0.4 — Auditoría de Fase 7

## Alcance implementado

La Fase 7 del Editor Visual Funcional quedó implementada sobre la escena real compartida de LIRIEN. No se creó una segunda composición ni una vista paralela: `OverlayEditor`, Control Room, ventana vertical y Browser Source consumen el mismo modelo de layout y el mismo componente `Overlay`.

El editor ahora permite controlar por elemento:

- posición X/Y, ancho y alto;
- escala, rotación y opacidad;
- alineación horizontal y vertical;
- tamaño de texto e interlineado;
- fondo y opacidad de fondo;
- velocidad y activación de animación;
- visibilidad y estado activo;
- bloqueo manual de elementos no críticos;
- deshacer, rehacer y restaurar.

La mesa de trabajo conserva la escena nativa 1080 × 1920 y 9:16. La vista inicia centrada y compacta. Incluye zoom con rueda, arrastre de la mesa mediante clic sostenido, centrar, ajustar a pantalla, restaurar vista y presets 25%, 50%, 75% y 100%. El zoom solo modifica la vista del editor y no altera las coordenadas ni la resolución de salida.

Cada elemento tiene límites seguros específicos para posición, tamaño, escala, rotación, opacidad, tipografía, interlineado, animación y fondo. Estos límites se aplican tanto en el cliente como en el proceso principal antes de guardar o servir el layout.

## Protección de identidad

`AGEW MARK`, el encabezado de identidad LIRIEN, el holograma oficial y la proporción de escena se marcan como críticos y bloqueados por defecto en el modelo TypeScript y en el proceso principal CommonJS. El servidor vuelve a imponer esa protección al cargar y guardar layouts, evitando que un layout antiguo o una modificación externa desbloquee los elementos críticos.

## Legibilidad y sincronización

`Overlay.layoutStyle()` aplica de manera uniforme a todas las vistas la alineación vertical, el interlineado, el tamaño de texto, el fondo, la opacidad de fondo, la animación y el estado activo. Los textos de carta, significado, consejo, usuario, evento, ticker y cola permanecen dentro de sus cajas mediante reglas de overflow y ajuste de palabras.

## Validaciones ejecutadas

- `pnpm check`: correcto.
- `pnpm test -- --run`: **126/126 pruebas correctas**, incluyendo límites, compatibilidad de layouts antiguos y protección crítica.
- `node --test desktop/*.test.cjs`: **51/51 pruebas correctas**.
- `node --check desktop/main.cjs`: correcto.
- `node desktop/preflight.cjs`: correcto; versión 1.0.4, 20 cartas y reglas base presentes.
- `git diff --check`: limpio.

La auditoría de motores existente confirma además: pregunta sola sin cartas, follow independiente, taps acumulados por umbral, Rosita, Quiéreme, Rosquilla, Corazón en las manos, regalos no configurados sin lectura, eventos técnicos/viewers sin cartas, cola priorizada y lecturas de una, dos y tres cartas.

## Pendiente externo

La Fase 7C — pruebas externas en Windows con TikTok LIVE Studio, Browser Source y eventos reales — permanece deliberadamente pendiente hasta finalizar todas las fases, tal como fue solicitado. No se generó build, instalador ni GitHub Action en esta implementación.

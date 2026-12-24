# Requisitos LIRIEN 1.0.4

## Producto

- Nombre público: `LIRIEN - El Oráculo Digital de AGEW MARK`.
- Nombre del instalador: `LIRIEN-Setup-1.0.4`.
- Aplicación propia de AGEW MARK para Windows.
- El centro de control y preview es interno; TikTok LIVE Studio recibe solo el overlay público.
- Debe conservar identidad visual AGEW MARK, logo negro con marca blanca y holograma frontal de LIRIEN integrado a la paleta violeta.

## Centro de control

- Usuario LIVE editable, inicial `@mragew.games`.
- Conectar, desconectar y estado explícito: esperando, buscando, conectado, offline, finalizado o error.
- Vista previa del overlay real, no una imagen estática.
- La vista previa debe mostrar completa la composición oficial 9:16 y compartir estado y configuración con la URL del overlay.
- Pruebas de chat, follow, taps, regalos, Quiéreme, cartas y respuesta automática.
- Panel visual independiente inferior, fuera de la escena, para seleccionar elementos, editar sus propiedades, deshacer/rehacer y guardar el layout.
- Los cambios del editor deben reflejarse en la escena del Control Room y conservarse tras reiniciar la aplicación.
- La ruta histórica `#/design-editor` debe redirigir al Control Room; no hay navegación a una pantalla de edición separada.
- URL del overlay, copiar, abrir y reiniciar servidor.
- El fallo de conexión TikTok no debe cerrar ni ocultar el overlay.

## Overlay

- Ruta local pública dedicada `/lirien-overlay`.
- No debe mostrar botones administrativos ni el panel de configuración.
- Debe poder cargarse en TikTok LIVE Studio como fuente web.
- Canvas fijo de 1080×1920 (9:16), exclusivamente vertical; no existe modo horizontal.
- En anfitriones horizontales, centrar y escalar proporcionalmente con `contain`, mantener los laterales transparentes y evitar deformaciones, recortes o reordenamiento.
- Composición: (1) encabezado/logo; (2) holograma grande sin texto a la izquierda e información/consultas a la derecha; (3) respuesta debajo de esa información; (4) tres espacios horizontales numerados para cartas; (5) módulo de regalos y reglas debajo de las cartas, alineado a la derecha; (6) franjas inferiores de actividad reciente y próximas consultas.
- El preview del Control Room y el Browser Source deben usar la misma escena y configuración.
- El módulo de reglas debe llamarse `CUADERNO DE RESONANCIA`.
- No mostrar `Unirse a la fila` ni exigir renovación periódica.

## Compatibilidad y protección

- Conservar catálogo e identificadores de cartas, reglas y relaciones de regalos, eventos LIVE, motor de IA/interpretación, TTS, comunicación en tiempo real, contratos IPC/endpoints y persistencia existentes.
- La entrega de UI no implica que TikTok LIVE Studio haya sido probado directamente.

## Reglas de LIVE

- Seguidor: preguntas simples ilimitadas, consejo breve, sin carta.
- 1.000 taps: elegir una persona activa y carta aleatoria.
- Rosita: 1 carta.
- Quiéreme: 2 cartas y Fan Club si la plataforma entrega el dato.
- Corazón coreano: 1 carta y subir 1 posición.
- Rosquilla: 2 cartas y subir 3 posiciones.
- Corazón con las manos: 3 cartas y respuesta automática.
- LIRIEN no pide regalos verbalmente ni garantiza resultados positivos.
- Respuestas a saludos, dudas, agradecimientos y usuarios que no siguen: amable, clara, serena y profesional.

## Conexión

- Primera etapa por username con `@mragew.games`; no solicitar contraseña ni cookies.
- OAuth/Login Kit oficial no se simula: se incorporará solo cuando existan credenciales y redirect URI.
- El conector no oficial puede informar usuario offline; la interfaz debe explicar esa causa claramente.

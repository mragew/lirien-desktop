# Requisitos MARA-ADMIN 1.0.4

## Producto

- Nombre del instalador: `MARA-ADMIN-Setup-1.0.4`.
- Aplicación propia de AGEW MARK para Windows.
- MARA-ADMIN es centro de control y preview; TikTok LIVE Studio recibe solo el overlay.
- Debe conservar identidad visual AGEW MARK, logo negro con marca blanca y androide holográfica violeta.

## Centro de control

- Usuario LIVE editable, inicial `@mragew.games`.
- Conectar, desconectar y estado explícito: esperando, buscando, conectado, offline, finalizado o error.
- Vista previa del overlay real, no una imagen estática.
- Pruebas de chat, follow, taps, regalos, Quiéreme, cartas y respuesta automática.
- Preset activo basado en reglas y comportamiento, no posiciones manuales.
- URL del overlay, copiar, abrir y reiniciar servidor.
- El fallo de conexión TikTok no debe cerrar ni ocultar el overlay.

## Overlay

- Ruta local dedicada `/mara-overlay`.
- No debe mostrar botones administrativos ni el panel de configuración.
- Debe poder cargarse en TikTok LIVE Studio como fuente web.
- Formato principal vertical 1080×1920 y adaptación horizontal.
- Contenido: MARA, carta, respuesta, cintas de eventos, Fan Club y últimos seis usuarios.
- Cuadro debe llamarse `CUADRO DE LECTURAS`.
- No mostrar `Unirse a la fila` ni exigir renovación periódica.

## Reglas de LIVE

- Seguidor: preguntas simples ilimitadas, consejo breve, sin carta.
- 1.000 taps: elegir una persona activa y carta aleatoria.
- Rosita: 1 carta.
- Quiéreme: 2 cartas y Fan Club si la plataforma entrega el dato.
- Corazón coreano: 1 carta y subir 1 posición.
- Rosquilla: 2 cartas y subir 3 posiciones.
- Corazón con las manos: 3 cartas y respuesta automática.
- MARA no pide regalos verbalmente ni garantiza resultados positivos.
- Respuestas a saludos, dudas, agradecimientos y usuarios que no siguen: amable, clara, serena y profesional.

## Conexión

- Primera etapa por username con `@mragew.games`; no solicitar contraseña ni cookies.
- OAuth/Login Kit oficial no se simula: se incorporará solo cuando existan credenciales y redirect URI.
- El conector no oficial puede informar usuario offline; la interfaz debe explicar esa causa claramente.

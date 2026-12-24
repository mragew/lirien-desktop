# LIRIEN Desktop 1.0.4 — Fase 7: aceptación externa controlada

**Repositorio:** `mragew/lirien-desktop`  
**Rama:** `main`  
**Producto:** LIRIEN Desktop  
**Marca:** AGEW MARK / AGEW INDUSTRIES S.A.S.

## Alcance

La Fase 7 valida el flujo completo en el entorno autorizado del propietario. Esta fase no se puede cerrar únicamente con pruebas de Sandbox: necesita Windows, credenciales válidas de TikTok Developer, una cuenta autorizada, un LIVE activo y TikTok LIVE Studio.

No se genera instalador ni se ejecuta GitHub Actions como parte de este documento. Esos pasos requieren autorización explícita separada.

## Precondiciones

- El repositorio está en el commit candidato y conserva la versión `1.0.4`.
- La aplicación TikTok Developer tiene configurada la redirect URI exacta: `http://127.0.0.1:8791/oauth/tiktok/callback`.
- Las credenciales se entregan mediante variables seguras; nunca se escriben en el repositorio ni en capturas.
- TikTok ha aprobado los scopes disponibles para la cuenta y el flujo LIVE que se pretende probar.
- TikTok LIVE Studio está instalado y se puede añadir una fuente web o capturar una ventana.
- Se dispone de una cuenta de prueba y, preferiblemente, de otra cuenta para enviar interacciones.

## Orden de prueba

### 1. Arranque y aislamiento

| Comprobación | Resultado esperado | Evidencia |
|---|---|---|
| Iniciar LIRIEN | La aplicación inicia sin excepción del proceso principal | Captura o registro sin secretos |
| Estado inicial | Autorización, LIVE, servidor, overlay y motor aparecen como estados independientes | Captura del Control Room |
| Cerrar o perder LIVE | LIRIEN permanece abierta y muestra estado offline/error controlado | Captura y registro |

### 2. Servidor y overlay

1. Confirmar que el servidor escucha en `127.0.0.1:8790`.
2. Abrir `http://127.0.0.1:8790/lirien-overlay/index.html` en el navegador.
3. Confirmar que devuelve la escena LIRIEN vertical, no el panel administrativo ni una página vacía.
4. Confirmar que el endpoint de salud informa servidor listo, `cardCount: 20` y `cardsReady: true` sin rutas absolutas, tokens o cookies.
5. Verificar que el overlay mantiene relación 9:16 y salida lógica 1080×1920.

**Evidencia mínima:** URL abierta, respuesta de health y captura de la escena.

### 3. Autorización oficial TikTok

1. Pulsar el control de autorización dentro de LIRIEN.
2. Completar el consentimiento en la página oficial de TikTok.
3. Confirmar que el callback local vuelve a LIRIEN.
4. Confirmar estado autorizado sin mostrar access token ni refresh token.
5. Cerrar y reabrir LIRIEN para comprobar recuperación segura de la sesión.
6. Revocar la autorización o simular una respuesta inválida y confirmar que la aplicación informa el error sin cerrarse.

**No aprobado:** login simulado, cookie copiada, token pegado manualmente, pantalla que solo cambia de color o autorización sin callback verificable.

### 4. LIVE y catálogo real

1. Iniciar un LIVE real con la cuenta autorizada.
2. Iniciar la conexión LIVE desde LIRIEN.
3. Confirmar transición independiente de `liveConnectionState` y `eventStreamReady`.
4. Cargar el catálogo real disponible para la sesión.
5. Confirmar que cada regalo configurado conserva su `giftId` real.
6. Confirmar que un nombre visualmente parecido no activa otra regla.

**No aprobado:** catálogo fijo presentado como catálogo real, regalo activado solo por texto, o LIVE marcado como conectado sin eventos verificables.

### 5. Reglas de interacción

Probar en una sesión controlada y registrar usuario, evento, `giftId`, regla, cartas y respuesta:

| Evento | Resultado obligatorio |
|---|---|
| Seguir | 1 pregunta y 1 carta |
| Cada 2.000 tap tap acumulados | Persona elegible al azar, 1 pregunta y 1 carta |
| Quiéreme / Fan Club | 1 pregunta y 2 cartas |
| Rosita | 1 pregunta, 1 carta y subir 1 posición |
| Rosquilla | 1 pregunta, 2 cartas y subir 2 posiciones |
| Corazón en las manos | 1 pregunta, 3 cartas y lectura profunda inmediata |
| Regalo repetible en racha | Una sola lectura agrupada al finalizar la secuencia |
| Regalo no configurado | Se registra sin cartas ni respuesta automática |

La tabla anterior es contractual y no se modifica durante la aceptación.

### 6. Overlay, TTS y captura

- Confirmar que la carta mostrada coincide con `cardNames` de la lectura activa.
- Confirmar holograma, carta, pregunta y respuesta dentro de sus contenedores.
- Confirmar que las respuestas largas no rompen el layout vertical.
- Confirmar TTS cuando está habilitado.
- Confirmar degradación controlada cuando TTS no está disponible.
- Añadir la URL como Browser Source en TikTok LIVE Studio o capturar la ventana vertical.
- Confirmar que el resultado es nítido y conserva 1080×1920 sin estirar la escena.

### 7. Reconexión y cierre

1. Interrumpir temporalmente la conexión de red o cerrar el LIVE.
2. Confirmar estado offline/error controlado.
3. Confirmar que la aplicación no lanza `Tipo de evento no soportado: connection` ni ninguna excepción no capturada.
4. Restablecer red o iniciar un nuevo LIVE.
5. Confirmar reconexión o recuperación manual documentada.
6. Cerrar LIRIEN y confirmar cierre limpio del servidor, TTS y conexión.

## Evidencia y decisión

La fase solo se marca **APROBADA** cuando cada bloque tiene evidencia y no existen excepciones no controladas. Una simulación local puede validar el motor, pero no puede marcar como aprobados OAuth, catálogo real, regalos reales, LIVE o TikTok LIVE Studio.

**Estado inicial:** PENDIENTE DE EJECUCIÓN EXTERNA  
**Build autorizado usado:** ____________________  
**Commit probado:** ____________________  
**Fecha y entorno:** ____________________  
**Responsable:** ____________________  
**Resultado:** PENDIENTE / APROBADA / RECHAZADA

## Validación del Control Room y del canvas vertical

Este bloque complementa las comprobaciones de overlay y no sustituye los pasos externos anteriores.

| Comprobación | Resultado esperado | Evidencia |
|---|---|---|
| Abrir el Control Room | Preview completo, panel operativo/telemetría y editor separado debajo de la escena | Captura de la app |
| Seleccionar y ajustar un elemento en el dock | El mismo módulo queda seleccionado y cambia en la escena superior, sin controles encima del overlay | Captura antes/después |
| Aplicar layout y reiniciar LIRIEN | Las propiedades se recuperan desde la persistencia Electron y se reflejan en el preview y en el Browser Source | Capturas o registro |
| Abrir `#/design-editor` | Redirección al Control Room, sin editor separado | URL/captura |
| Renderizar en 1080×1920 | Canvas 9:16 completo; encabezado, holograma/información, respuesta, tres cartas, reglas y ambas franjas inferiores visibles | Captura de referencia |
| Renderizar en 1920×1080 | Canvas 9:16 centrado y escalado proporcionalmente; laterales transparentes; sin deformación, recorte o reordenamiento | Captura del viewport |
| Revisar salida pública | Transparencia exterior, sin panel de control y mismos módulos/layout que el preview | Captura de URL local |

La verificación en TikTok LIVE Studio debe ejecutarse directamente allí y anotarse en la aceptación externa; una captura de navegador o prueba de Sandbox no es evidencia suficiente para marcarla como aprobada.

# LIRIEN Desktop 1.0.4 — Contrato funcional de la Fase 0

**Producto:** LIRIEN Desktop 1.0.4  
**Marca:** AGEW MARK  
**Razón social:** AGEW INDUSTRIES S.A.S.  
**Repositorio oficial:** `https://github.com/mragew/lirien-desktop`  
**Estado:** contrato congelado para la implementación por fases  

## 1. Propósito

LIRIEN será una aplicación interactiva para TikTok LIVE inspirada funcionalmente en el flujo observable de StreamToEarn. No se copiará código propietario ni se presentará infraestructura parcial como producto terminado. Se replicará la lógica funcional: autorización, preparación de experiencia, conexión LIVE, catálogo de regalos, reglas, motor de experiencia, salida vertical y captura en TikTok LIVE Studio.

## 2. Aplicaciones involucradas

### LIRIEN Desktop

LIRIEN es responsable de:

- Autorización de la cuenta de TikTok.
- Gestión de la sesión y sus estados.
- Servidor local y preset de experiencia.
- Conexión al LIVE y recepción de eventos.
- Catálogo real de regalos.
- Motor de reglas.
- Motor de preguntas, cartas y respuestas.
- Cola, cooldown y agrupación de eventos repetibles.
- TTS y animaciones.
- Overlay y ventana vertical.

### TikTok LIVE Studio

TikTok LIVE Studio es responsable únicamente de emitir el LIVE y capturar la salida pública de LIRIEN mediante:

- Browser Source con la URL local del overlay; o
- Captura de la ventana vertical de LIRIEN.

TikTok LIVE Studio no ejecuta las reglas ni el motor oracular.

## 3. Flujo canónico de sesión

El flujo oficial de LIRIEN será:

```text
Abrir LIRIEN
  → Autorizar TikTok
  → Confirmar cuenta autorizada
  → Cargar preset LIRIEN
  → Iniciar servidor local
  → Preparar overlay/ventana vertical
  → Iniciar o detectar LIVE
  → Conectar al usuario LIVE
  → Cargar regalos reales
  → Aplicar reglas
  → Procesar eventos
  → Mostrar respuesta en LIRIEN y TikTok LIVE Studio
```

La autorización, el servidor, la conexión LIVE y la experiencia son estados independientes. Un fallo o desconexión del LIVE no debe cerrar LIRIEN ni destruir la configuración guardada.

## 4. Tabla absoluta de reglas base

Esta tabla es la fuente funcional de verdad para el preset inicial. Ninguna fase posterior puede cambiarla sin una decisión explícita del propietario del producto.

| Evento o regalo | Pregunta | Cartas | Acción adicional |
|---|---:|---:|---|
| Seguir | 1 | 1 | Respuesta para el nuevo seguidor |
| Cada 2.000 tap tap acumulados | 1 | 1 | Persona seleccionada al azar |
| Quiéreme / Club de fans | 1 | 2 | Lectura de dos cartas |
| Rosita | 1 | 1 | Subir 1 posición dentro de su nivel de prioridad |
| Rosquilla | 1 | 2 | Subir 2 posiciones dentro de su nivel de prioridad |
| Corazón en las manos | 1 | 3 | Lectura profunda y respuesta inmediata |

### Reglas de interpretación

- Seguir genera una pregunta y una carta.
- Los tap tap se acumulan; cada bloque de 2.000 genera una pregunta y una carta para una persona elegible seleccionada al azar.
- Quiéreme/Club de fans genera una pregunta y dos cartas.
- Rosita genera una pregunta, una carta y sube una posición dentro de su nivel de prioridad.
- Rosquilla genera una pregunta, dos cartas y sube dos posiciones dentro de su nivel de prioridad.
- Corazón en las manos genera una pregunta, tres cartas y una lectura profunda prioritaria.
- Las lecturas se ejecutan mediante una cola cuando ya existe una lectura activa.
- Los regalos repetibles se agrupan y no generan respuestas duplicadas por cada paquete de la racha.
- Los regalos no configurados se reciben, registran y muestran como actividad, pero no generan cartas ni respuestas automáticas.

## 5. Identidad de regalos

Las reglas se vincularán al `giftId` real entregado por TikTok. El nombre visible es una etiqueta de presentación y no la identidad técnica principal.

```json
{
  "giftId": "ID_REAL_TIKTOK",
  "giftName": "Nombre visible del regalo",
  "diamondCount": 0,
  "enabled": true,
  "ruleId": "lirien-base-rule"
}
```

LIRIEN debe cargar el catálogo real de regalos después de establecer la sesión LIVE. No se deben asumir IDs ni nombres ficticios para simular el catálogo de producción.

## 6. Estados mínimos

La sesión debe distinguir como mínimo:

```text
idle
awaitingAuthorization
authorized
presetReady
serverStarting
serverReady
searchingLive
live
experienceActive
ended
offline
error
```

La desconexión manual, el fin del LIVE y un error de transporte deben ser estados manejables, no excepciones que cierren el proceso principal.

## 7. Salida vertical

La experiencia pública tendrá resolución lógica fija de `1080 × 1920` y relación `9:16`.

Debe poder publicarse mediante:

```text
http://127.0.0.1:8790/lirien-overlay/index.html
```

o mediante una ventana vertical independiente capturable por TikTok LIVE Studio.

El overlay público no mostrará controles administrativos, logs, diagnósticos internos ni estados técnicos innecesarios.

## 8. Restricciones de implementación

- Mantener la versión `1.0.4`.
- Mantener LIRIEN, AGEW MARK y AGEW INDUSTRIES S.A.S.
- Trabajar únicamente en el repositorio oficial de GitHub.
- No modificar ni utilizar la PC Windows para implementar.
- No generar builds sin autorización explícita.
- No ejecutar GitHub Actions sin autorización explícita.
- No falsificar autorización, regalos, eventos o conexión LIVE.
- No declarar completada una fase si su criterio de término no fue validado.
- Cada fase posterior debe preservar este contrato.

## 9. Alcance de la Fase 0

La Fase 0 congela requisitos y reglas. No implementa todavía el motor de regalos, la ventana vertical ni el flujo completo de conexión. Esos trabajos comienzan en las fases siguientes y deben utilizar este documento como contrato de aceptación.

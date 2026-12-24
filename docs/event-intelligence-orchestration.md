# Orquestación de eventos y sesiones de LIRIEN

## Recorrido de un evento

Los callbacks de `LirienLiveConnector` se normalizan en `desktop/event-normalizer.cjs`. `desktop/event-orchestrator.cjs` clasifica el evento, aplica deduplicación y registra una traza local. Los regalos pasan después por el buffer existente de repeticiones, agrupado por usuario y `giftId`. Solo la regla configurada para el evento puede solicitar una lectura.

`desktop/lirien-experience.cjs` asigna una sesión a cada consulta aceptada. La cola conserva el orden de llegada dentro de la prioridad que ya define LIRIEN. Solo una sesión puede ocupar el turno activo. El motor de cartas y `createMaraOracleRuntime` producen la lectura base. El intérprete IA existente recibe un objeto de contexto limitado a esa sesión. El resultado se presenta en el overlay y, cuando la regla lo permite, se envía al TTS local.

La finalización operativa no espera a que expire la lectura visual. El overlay puede conservar la última presentación mientras la sesión está `COMPLETED` y la cola activa a la siguiente persona. La duración visual cero, el timeout visual, la cancelación/reset y el reemplazo por una lectura nueva cierran el estado de presentación anterior una sola vez; el contenido visual previo no se confunde con un turno activo.

## Identidad y deduplicación

Si TikTok entrega un identificador estable de evento, el orquestador deduplica por `source:eventId`. Los eventos sin ID estable usan una huella de origen, tipo, usuario, contenido y una ventana predeterminada de 1.200 ms. La huella usa un hash en la telemetría.

El fallback puede descartar dos eventos legítimos idénticos del mismo origen y usuario si llegan dentro de esa ventana. También puede dejar pasar una retransmisión si cambia su contenido o si vuelve después de la ventana. El límite se reduce al usar IDs estables del proveedor. El conjunto de IDs estables y el historial tienen límites de tamaño.

La identidad de sesión prefiere el `userId` del conector. Si falta, se utiliza una clave particular del evento. Dos personas con el mismo nombre visible no se consolidan por el nombre. Cuando no hay identificador estable, LIRIEN tampoco puede garantizar continuidad entre dos eventos distintos de esa persona.

La consolidación de regalos mantiene `giftId` como identidad. Los fragmentos se descartan si quedan incompletos durante 10 segundos. La supresión breve de repetición conserva su ventana de 4 segundos. Ambos mapas tienen límites de tamaño y se limpian al terminar o desconectar el LIVE.

## Estados, cola y límites de tiempo

`desktop/session-manager.cjs` controla `RECEIVED`, `VALIDATED`, `WAITING`, `ACTIVE`, `PROCESSING`, `SPEAKING` y los estados terminales. Rechaza transiciones inválidas y evita dos turnos activos. El historial detallado se limita a 250 sesiones por defecto. Los contadores de estado se mantienen durante la ejecución aunque se poden registros antiguos.

El motor conserva los niveles de prioridad ya definidos y respeta el orden actual dentro de cada nivel. `queueMove` adelanta una solicitud la cantidad configurada de posiciones, pero únicamente dentro de su nivel; no puede saltar una prioridad superior. Al consolidar eventos de una identidad estable se conserva su sesión, se aumenta al máximo la cantidad de cartas y se aplica la prioridad más alta recibida. Si la consolidación eleva el nivel, solo se aplica el `queueMove` del evento que produce esa promoción y se descarta el movimiento acumulado en niveles inferiores; una consolidación en el mismo nivel conserva el máximo acumulado de ese nivel. Un evento de prioridad menor no reordena ni altera el movimiento de una sesión ya consolidada en un nivel superior. Los eventos inmediatos usan la conducta de interrupción existente.

El watchdog revisa sesiones cada 100 ms. Los valores iniciales configurables son 300 segundos de espera, 10 segundos para IA, 30 segundos para TTS y 60 segundos de duración operativa total. El deadline absoluto de sesión prevalece sobre los deadlines de fase. Un timeout cancela mediante `AbortSignal` cuando el componente lo admite, invalida callbacks tardíos y libera el turno.

Un fallo de IA conserva la respuesta local disponible. Un fallo o timeout de TTS conserva el texto presentado, registra el resultado y libera la sesión. Al reiniciar la aplicación no se restauran sesiones como activas. El historial, la cola y el estado de deduplicación viven en memoria; no hay replay de sesiones abandonadas.

## Contexto de IA

El intérprete existente recibe internamente `sessionId`, identificadores de usuario/evento, nombre visible de la persona, motivo, evento de origen, regla aplicada, cartas seleccionadas, cantidad de cartas y estado. No recibe preguntas de otras sesiones ni datos de personas en espera. Cuando se usa un endpoint remoto, el serializador conserva el contenido funcional de la solicitud, pero elimina recursivamente IDs operativos/estables (`sessionId`, `userId`, `userKey`, `eventId`, `giftId`, `roomId`), señales de cancelación y campos con credenciales; la pregunta y los datos interpretativos de las cartas sí son necesarios para producir la respuesta. El motor de reglas y el Session Manager siguen decidiendo acciones, turnos y liberación.

La cancelación y el timeout se usan para invalidar una operación. El `AbortSignal` y los identificadores privados se eliminan antes de serializar el cuerpo de la petición remota. No se añade un proveedor de IA ni cambia el contrato de respuesta.

Antes de presentar o enviar la respuesta al TTS, el texto se filtra para sustituir coincidencias literales de la pregunta, incluidas formas sin puntuación y con límites de palabra. Para variantes de una o dos letras, el reemplazo se restringe a la pregunta puntuada exacta, citas explícitas (con signos interiores opcionales) o una respuesta que consista solo en ese término; también se reconocen formas cortas entre paréntesis. Así se preservan usos corrientes como la conjunción «y». La pregunta original sigue disponible para la interpretación interna, pero esta medida no es anonimización semántica: la IA puede conservar o parafrasear el motivo de la consulta. No se garantiza ocultar toda referencia inferible a partir de la respuesta. La acción IPC de prueba de voz se rechaza mientras exista un turno, cola o reproducción activa, porque el motor TTS local es de reproducción única.

## Diagnóstico local y privacidad

El Control Room consulta `mara:get-diagnostics` mediante preload e IPC. El diagnóstico no se añade al servidor público del overlay. Los IDs de evento y usuario se transforman en hashes; se omiten nombres visibles y contenido del chat. Las claves de deduplicación también son hashes, no retienen IDs de proveedor ni texto de comentarios en claro. El payload público de lectura usa una lista blanca de campos de presentación y no incluye IDs de usuario/evento, preguntas internas ni claves de sesión operativa. Los comentarios, `roomId`, mensajes crudos de error y respuestas sociales internas se excluyen de los eventos/payloads públicos; tampoco se almacenan comentarios en el estado que alimenta el overlay. Los IDs de sesión activa se quitan de broadcasts, avisos de fin visual, del estado inicial SSE y de la respuesta REST. El buffer de regalos conserva solo el conteo agregado, no IDs de eventos. La sustitución de preguntas se limita a coincidencias literales en la respuesta; el texto interpretativo puede parafrasear la consulta. Se muestran eventos, errores, turnos, posición de cola, transiciones y desenlaces/duraciones de IA y TTS.

## Validación y reporte «super índice 13»

Las pruebas automatizadas cubren 1, 3 y 10 usuarios, deduplicación, regalos repetidos, nombres iguales, IA tardía, timeout absoluto, TTS fallido, reconexión, desconexión, finalización y reset con sesiones pendientes. Son simulaciones locales. No validan una sesión LIVE real.

El reporte «super índice 13» permanece sin causa atribuida. El repositorio y las trazas locales disponibles no contienen una evidencia que permita asociarlo a un componente concreto. Para investigarlo se necesita el build afectado, el momento del evento y una traza o log sanitizado de esa ejecución.

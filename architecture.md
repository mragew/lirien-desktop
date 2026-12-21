# Arquitectura MARA-ADMIN 1.0.4

## Dirección aprobada

MARA-ADMIN es el centro de control de MARA: configura el LIVE, ejecuta pruebas, administra eventos y muestra una vista previa del mismo overlay que TikTok LIVE Studio cargará. El overlay no es una segunda aplicación: es una escena web dedicada servida por el proceso Electron.

## Capas

1. **LiveState / motor de eventos**: estado único con conexión, usuario, viewers, chat, regalos, seguidores, Fan Club, cola, lectura activa y animación actual. Los eventos simulados y reales atraviesan el mismo camino.
2. **Centro de control**: panel para conectar por username, ver estado, seleccionar preset, probar eventos, controlar animaciones y copiar/abrir la URL del overlay.
3. **Preview**: renderiza el componente de overlay dentro de MARA-ADMIN, con simulación y datos del LIVE.
4. **Overlay web**: ruta `/mara-overlay`, sin controles administrativos, responsive y pensada para TikTok LIVE Studio en formato vertical 1080×1920, con soporte horizontal.
5. **Electron bridge**: IPC seguro para estado, conexión, desconexión, eventos de prueba, servidor overlay y diagnóstico de puerto.

## Diseño

- **Movimiento**: control room holográfico de AGEW MARK; panel oscuro de operador con una escena central luminosa.
- **Principios**: claridad operacional, datos en vivo visibles, estética violeta/cian, y separación inequívoca entre administrar y transmitir.
- **Color**: negro profundo para contraste en streaming, violeta AGEW para identidad, cian para estados de sistema y rosa/dorado para regalos y Fan Club.
- **Layout**: columna de control compacta a la izquierda, preview dominante al centro y estado/eventos a la derecha; no se editan coordenadas manuales en la primera versión.
- **Firma**: marco de escaneo, cintas dinámicas y estado de conexión como telemetría holográfica.
- **Interacción**: cada prueba del panel dispara el mismo evento que recibiría TikTok; preview y overlay usan el mismo estado.
- **Animación**: entradas cortas de 300–700 ms, barridos, scanline, partículas, reveal de carta y transiciones no invasivas para no tapar el LIVE.
- **Tipografía**: Inter para operación y Georgia para el carácter oracular; mayúsculas pequeñas para telemetría.
- **Marca**: logo original de AGEW MARK con fondo negro; MARA es una androide holográfica profesional, no anime ni caricatura.

## Decisiones técnicas

- Conexión inicial por username, sin pedir contraseña; OAuth oficial queda como modo futuro separado.
- Servidor overlay local resistente: arranque idempotente, error manejable si el puerto está ocupado y limpieza al cerrar.
- El overlay debe permanecer renderizable aunque TikTok esté desconectado, mostrando estado de espera en lugar de cerrar la aplicación.
- Presets representan comportamiento y datos del stream, no posiciones libres: formato, visibilidad, reglas de regalos, animaciones y estilo.

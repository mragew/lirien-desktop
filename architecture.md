# Arquitectura LIRIEN Desktop 1.0.4

## Dirección vigente

LIRIEN es una aplicación Electron/React con un Control Room operativo y una escena web de overlay servida por el proceso local. No se reconstruyen ni sustituyen el motor de eventos, las reglas de regalos, el catálogo de cartas, el motor oracular/IA, TTS, OAuth, comunicación en tiempo real ni su persistencia.

El Control Room muestra la escena completa. El editor visual reutiliza el mismo renderer en un panel inferior independiente, fuera del lienzo público. La URL local `/lirien-overlay/index.html` representa esa misma composición y consume el estado y layout publicados por el servidor local.

## Componentes y responsabilidades

1. **Estado/eventos** (`client/src/mara-state.ts`, `desktop/main.cjs`): conserva usuario, conexión, chat, regalos, seguidores, Fan Club, cola, lectura, actividad y animación. Los eventos LIVE y simulados siguen el flujo existente.
2. **Control Room** (`client/src/pages/Home.tsx`): opera conexión, pruebas, catálogo/reglas, configuración y servidor; comparte el estado y layout con la vista previa y el editor integrado.
3. **Escena compartida** (`client/src/pages/Overlay.tsx`): renderiza tanto el preview (`stateOverride` y `layout`) como el overlay público (estado y layout desde `/api/lirien/state` y `/api/lirien/layout`). La escena conserva las ocho claves históricas del layout.
4. **Editor inferior** (`client/src/pages/OverlayEditor.tsx`): edita las propiedades existentes, selección, visibilidad, bloqueo, deshacer/rehacer, zoom de trabajo y guardado. No se renderizan controles dentro del overlay público.
5. **Layout** (`client/src/overlay-layout.ts`): normaliza versiones guardadas, limita propiedades y define los valores iniciales. La escritura continúa usando el almacenamiento local y el IPC ya existentes (`getOverlayLayout` / `setOverlayLayout`); el renderer público sigue leyendo el endpoint existente.
6. **Proceso de escritorio/servidor** (`desktop/main.cjs`, `desktop/preload.cjs`): servidor local, endpoint de estado/layout y almacenamiento en `userData`. No se cambian rutas HTTP ni contratos IPC para esta implementación.

## Contrato visual del overlay

El canvas lógico es siempre **1080 × 1920, relación 9:16, exclusivamente vertical**. CSS mantiene el mismo canvas dentro del viewport; cuando el anfitrión es horizontal, lo centra y escala con `contain`, sin reordenar ni deformar los módulos. El fondo exterior y los márgenes sobrantes son transparentes. La escena incluye seis zonas según la referencia aprobada:

1. Encabezado con título/logo.
2. Holograma sin texto a la izquierda; usuario y consulta a la derecha.
3. Respuesta LIRIEN debajo de la información, en la columna derecha.
4. Tres posiciones de cartas numeradas y alineadas en una fila horizontal.
5. Reglas/regalos debajo de las cartas, alineadas a la derecha.
6. Dos franjas de ancho completo en la parte inferior: actividad reciente y próximas consultas.

Los módulos dinámicos consumen campos de estado existentes. Las reglas que se muestran proceden de `oracleGiftRules`; no se derivan acciones nuevas ni se alteran asociaciones por ID. El editor conserva posiciones ajustables, pero los defaults y la distribución inicial obedecen la referencia.

## Navegación

`#/` es el Control Room. `#/design-editor` dejó de ser una pantalla de edición: su ruta heredada redirige a `#/`. La URL de overlay `/lirien-overlay/index.html` se mantiene dedicada a la escena sin controles administrativos; se mantienen los aliases históricos `/mara-overlay` por compatibilidad.

## Diseño y operación

- Panel operativo a la izquierda, preview central dominante y telemetría a la derecha; el dock del editor ocupa una sección separada debajo del grid.
- Identidad AGEW MARK/LIRIEN, paleta violeta/cian y holograma oficial preservados.
- La selección en preview y el editor hacen referencia a la misma clave de layout.
- Las propiedades se reflejan en la vista previa al editarlas; “Aplicar cambios” guarda el layout persistente.
- El estado LIVE desconectado no oculta la escena ni impide la prueba local.

## No incluido en esta entrega

No se valida TikTok LIVE Studio desde este entorno, ni se declara aceptación de producción. La carga real en Windows, OAuth con credenciales del propietario, LIVE y permisos/eventos reales siguen el runbook externo en `docs/lirien-phase-7-external-acceptance.md`. Esta rama no crea un release ni publica producción.

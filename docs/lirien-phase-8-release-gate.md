# LIRIEN Desktop 1.0.4 — Fase 8: puerta final de liberación

**Repositorio:** `mragew/lirien-desktop`  
**Producto:** LIRIEN Desktop  
**Marca:** AGEW MARK / AGEW INDUSTRIES S.A.S.

## Objetivo

La Fase 8 controla la liberación del instalador de Windows después de la aceptación externa. Su propósito es impedir que un artefacto se presente como listo si no se verificaron OAuth, LIVE, regalos, overlay y recuperación.

## Regla de autorización

La generación de `LIRIEN-Setup-1.0.4.exe`, el uso de `pnpm build:static`, `pnpm desktop:build` o la ejecución manual de GitHub Actions requieren autorización explícita del propietario. Preparar este documento no genera ningún build.

## Condiciones de entrada

- Fase 6 aprobada: preflight, pruebas, TypeScript y sintaxis.
- Fase 7 aprobada con evidencia externa real.
- Rama `main` limpia y sincronizada.
- Versión de `package.json`, descripción, nombre público y marcas en `1.0.4`.
- Credenciales TikTok Developer configuradas fuera del repositorio.
- Redirect URI OAuth registrada exactamente.
- No existen tokens, cookies, rutas locales privadas o secretos en el paquete público.

## Secuencia de liberación autorizada

1. Registrar el commit exacto que será liberado.
2. Repetir `node desktop/preflight.cjs`, `pnpm test`, `pnpm check`, `node --check` y `git diff --check`.
3. Con autorización explícita, generar el artefacto mediante el flujo acordado.
4. Registrar nombre, tamaño, hash SHA-256 y origen del artefacto.
5. Instalar en Windows manteniendo la versión anterior como referencia, salvo bloqueo del instalador.
6. Probar arranque, servidor `127.0.0.1:8790` y URL del overlay.
7. Repetir autorización oficial, LIVE, catálogo, reglas, TTS y Browser Source.
8. Probar actualización, cierre, reinicio y recuperación con TikTok offline.
9. Confirmar que la aplicación instalada sigue mostrando LIRIEN, AGEW MARK y AGEW INDUSTRIES S.A.S.
10. Archivar evidencia y marcar el resultado como GO o NO-GO.

## Criterios NO-GO inmediatos

- El instalador inicia otra identidad o conserva textos públicos de MARA.
- El overlay no abre en `http://127.0.0.1:8790/lirien-overlay/index.html`.
- OAuth se simula, usa cookies o expone tokens.
- LIVE aparece conectado sin eventos verificables.
- Un regalo se resuelve por nombre y no por `giftId`.
- Un regalo no configurado genera cartas o respuesta automática.
- Una racha repetible duplica lecturas.
- Una desconexión cierra LIRIEN o genera una excepción no capturada.
- El overlay filtra administración, rutas absolutas o datos privados.
- La escena se deforma, pierde el formato 1080×1920 o no funciona como Browser Source.

## Registro de liberación

**Autorización explícita recibida:** SÍ / NO  
**Commit liberado:** ____________________  
**Workflow o comando usado:** ____________________  
**Artefacto:** ____________________  
**SHA-256:** ____________________  
**Windows probado:** ____________________  
**Resultado Fase 7:** APROBADA / PENDIENTE / RECHAZADA  
**Resultado Fase 8:** GO / NO-GO  
**Observaciones:** ____________________

La Fase 8 permanece **PENDIENTE** hasta que exista autorización explícita para generar el artefacto y la evidencia externa de Fase 7 esté completa.

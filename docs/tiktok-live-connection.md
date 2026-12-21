# Conexión de MARA con TikTok LIVE

## Referencias verificadas

TikTok Login Kit Web: https://developers.tiktok.com/doc/login-kit-web/

La documentación oficial indica que Login Kit usa OAuth 2.0, requiere registrar una aplicación, client key/secret y una redirect URI HTTPS estática. El flujo sirve para autorizar una cuenta, pero no implica por sí solo recibir comentarios, regalos, likes o follows de un LIVE.

Conector analizado de la referencia: https://github.com/zerodytrash/TikTok-Live-Connector

El repositorio se describe como no oficial y AGPL-3.0. Su README muestra conexión por nombre de usuario con `new TikTokLiveConnection(username)` sin login obligatorio, y eventos de chat, regalos, likes, follows, shares, miembros, espectadores y fin de LIVE. Debe revisarse la licencia antes de distribuirlo en un producto cerrado.

## StreamToEarn analizado

El código extraído de `StreamToEarn-Setup-1.18.2.exe` usa `tiktok-live-connector` y crea la conexión con el usuario LIVE. En `src/tiktoklive/ttIpcEvents.js`, el evento `connectToTikTok` recibe `{ username, byServerSignature }`, crea `new TikTokLiveConnection(username)` o con opciones de firma, y registra CHAT, GIFT, FOLLOW, LIKE, SHARE, MEMBER, ROOM_USER, STREAM_END, SUPER_FAN y otros eventos. También tiene reconexión automática y desconexión manual.

## Decisión para MARA

MARA tendrá un usuario LIVE editable, inicialmente `@mragew.games`, sin pedir email ni contraseña. El panel debe separar `usuario observado`, `conexión LIVE`, `overlay local` y `sesión opcional`. La interfaz no debe marcar conectado hasta que el conector confirme el roomId y los eventos.

La versión actual añade la base IPC para `connectLive(username)`, `disconnectLive()`, eventos `mara:event` y el overlay local en `http://127.0.0.1:8790/mara-overlay`. Falta terminar la interfaz de usuario del campo y validar la conexión real contra un LIVE activo.

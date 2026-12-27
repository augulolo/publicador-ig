# publicador-ig

Publica en Instagram las piezas de `calendario.json` a su hora, con la API oficial.

- `media/`: imágenes y videos que Instagram descarga al publicar.
- `publicados.json`: registro de lo que ya salió. Lo escribe la tarea automática.
- Los tokens van solo en los secretos del repo: `IG_AUTOS_ACCESS_TOKEN`, `IG_FINANZAS_ACCESS_TOKEN` e `IG_EMPRENDIMIENTO_ACCESS_TOKEN`.
- Variables: `MEDIA_BASE_URL` (dirección pública de este repo) y `ACTIVO` (`si` para publicar).
- `node publicar.mjs` muestra qué saldría ahora, sin publicar.

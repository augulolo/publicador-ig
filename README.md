# publicador-ig

Publica en Instagram las piezas de `calendario.json` a su hora, con la API oficial.

- `media/`: imágenes y videos que Instagram descarga al publicar.
- `publicados.json`: registro de lo que ya salió. Lo escribe la tarea automática.
- Los tokens van solo en los secretos del repo: `IG_AUTOS_ACCESS_TOKEN`, `IG_FINANZAS_ACCESS_TOKEN`, `IG_EMPRENDIMIENTO_ACCESS_TOKEN` e `IG_CAFE_ACCESS_TOKEN`.
- `config.json`: `activo` prende o apaga la publicación y `mediaBaseUrl` es la dirección pública de los archivos.
- `node publicar.mjs` muestra qué saldría ahora, sin publicar.

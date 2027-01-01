# Carteles del fin de semana (bot)

Dibuja los carteles para redes con el mismo motor que la app A Quinta Calendarios (`motor.js`):
feed 4:5 y story 9:16 de 3 en 3, y una story con todos los partidos. Ordena por día y, dentro
del día, de la categoría más pequeña a la mayor.

Datos:
- Partidos, equipos y pabellones: `panel_docs` del proyecto Supabase `carnet-quinta-de-tui`
  (los deja el bot `futgal-calendario`, martes 19:00 y al abrir Generar calendario en el panel).
- Escudos: los que baja de Futgal el bot `futgal-escudos` (martes y también al abrir Generar
  calendario), en el almacenamiento público `escudos` de ese mismo proyecto.
- Fondos (opcional): las imágenes de `docs/panel/fondos`.

No depende de la app antigua A Quinta Calendarios: su proyecto de Supabase está pausado.

Se publican solos en Instagram cada semana: ver `PUBLICAR.md`. A mano:

    python3 tools/carteles/generar.py --panel panel.json --escudos-panel escudos_panel.json \
        [--fondo navidad-juvenil] [--dim 0.3] [--patrocinadores] [--finde AAAA-MM-DD] [--instagram] --salida carteles

Los partidos sin hora o sin pabellón no entran y salen en el informe («fuera_del_cartel»).

# Tarea programada: vídeo del dibujo de la semana

Se crea al publicar (tarea programada de Claude, una sesión nueva cada lunes a las 10:13, hora de Madrid,
con los conectores Higgsfield y Supabase). Texto de la tarea:

> Lunes: vídeo del dibujo de la semana de A Quinta de Tui Futsal.
> 1. Con el conector de Supabase (proyecto lctgskyabnkowrlgolhv) ejecuta:
>    `select id, imagen_url, que from public.dibujos_semana where video_url is null and created_at > now() - interval '3 days' order by created_at desc limit 1;`
>    Si no hay fila, termina sin hacer nada.
> 2. Con Higgsfield: media_import_url(imagen_url), y generate_video con model "auto", mode "omni_reference",
>    duration 8, resolution "720p", aspect_ratio "9:16", generate_audio true, la imagen como referencia, y este prompt
>    (cambia QUE por el campo que): "A child's crayon drawing on white paper comes to life: QUE. Keep the exact hand-drawn
>    style, wobbly lines and colors of the drawing, do not make it realistic. The drawing's world gets drawn in stroke by
>    stroke and the main character moves joyfully, then celebrates. Playful stop-motion crayon animation, cheerful kids
>    music, no text, no logos." Espera con jobs_wait hasta que termine.
> 3. Con Supabase: `update public.dibujos_semana set video_url = '<result_url>' where id = '<id>';` y después
>    `select net.http_post(url := 'https://lctgskyabnkowrlgolhv.supabase.co/functions/v1/dibujo-semana', headers := '{"Content-Type":"application/json","Authorization":"Bearer <anon>"}'::jsonb, body := '{"accion":"avisar"}'::jsonb);`
>    Eso manda el vídeo por Telegram al grupo del club.
> 4. Si Higgsfield falla o no hay créditos, no reintentes más de una vez: deja video_url vacío.

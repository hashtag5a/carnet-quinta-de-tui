-- Aviso por Telegram 15 min antes de cada publicación de Instagram (función publicacion-aviso).
-- Los avisos se apuntan en panel_docs, col 'avisos_ig'. Aplicada el 27/12/2026 como publicacion_aviso_cron.
-- <ANON_KEY>: la clave anónima del proyecto, igual que en los demás cron.
select cron.schedule('publicacion-aviso', '*/5 * * * *', $$
  select net.http_post(url := 'https://lctgskyabnkowrlgolhv.supabase.co/functions/v1/publicacion-aviso',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer <ANON_KEY>"}'::jsonb,
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$$);

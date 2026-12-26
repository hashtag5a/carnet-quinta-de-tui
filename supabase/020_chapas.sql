-- Minijuego Chapas: la marca es cuántos rivales seguidos se ganan. 1 punto por rival, máximo 5 al día (settings.puntos.chapas_max).
-- Es la misma función game_done que ya está publicada, con el juego 'chapas' añadido. Se activa o apaga en Gestión → Juegos.
create or replace function public.game_done(p_member uuid, p_game text, p_score integer, p_seconds integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  today date := (now() at time zone 'Europe/Madrid')::date;
  cfg jsonb := coalesce((select value from settings where key = 'puntos'), '{}'::jsonb);
  sc int := greatest(coalesce(p_score, 0), 0);
  secs int := greatest(coalesce(p_seconds, 0), 0);
  worth int := 0; got int; pts int := 0; best int;
begin
  perform active_member(p_member);
  if p_game not in ('penaltis', 'toques', 'portero', 'regate', 'diana', 'chapas') then raise exception 'Juego desconocido'; end if;
  perform game_on(p_game);
  if (select count(*) from game_plays where member_id = p_member and (played_at at time zone 'Europe/Madrid')::date = today) >= 60 then
    return jsonb_build_object('points', 0, 'limit', true);
  end if;
  if p_game = 'penaltis' then
    if sc > 5 or secs < 6 then sc := least(sc, 5); end if;
    worth := sc * coalesce((cfg->>'penaltis_gol')::int, 1) + case when sc = 5 then coalesce((cfg->>'penaltis_pleno')::int, 3) else 0 end;
  elsif p_game = 'toques' then
    if sc > secs * 6 + 5 or sc > 3000 then raise exception 'Marca no válida'; end if;
    worth := least(sc / greatest(coalesce((cfg->>'toques_cada')::int, 5), 1), coalesce((cfg->>'toques_max')::int, 8));
  elsif p_game = 'portero' then
    -- cada tiro tarda al menos medio segundo y hay pausa entre tiros
    if sc > secs + 3 or sc > 500 then raise exception 'Marca no válida'; end if;
    worth := least(sc / greatest(coalesce((cfg->>'portero_cada')::int, 2), 1), coalesce((cfg->>'portero_max')::int, 5));
  elsif p_game = 'regate' then
    if sc > secs * 3 + 5 or sc > 2000 then raise exception 'Marca no válida'; end if;
    worth := least(sc / greatest(coalesce((cfg->>'regate_cada')::int, 5), 1), coalesce((cfg->>'regate_max')::int, 5));
  elsif p_game = 'chapas' then
    -- cada rival son dos goles: con el festejo de cada uno, no se gana en menos de 4 segundos
    if sc > secs / 4 or sc > 200 then raise exception 'Marca no válida'; end if;
    worth := least(sc, coalesce((cfg->>'chapas_max')::int, 5));
  else
    -- diana: 30 segundos, como mucho 2 puntos por tiro y un tiro cada medio segundo
    if secs > 45 or sc > greatest(secs, 1) * 4 + 4 then raise exception 'Marca no válida'; end if;
    worth := least(sc / greatest(coalesce((cfg->>'diana_cada')::int, 2), 1), coalesce((cfg->>'diana_max')::int, 5));
  end if;
  select coalesce(sum(points), 0) into got from game_plays
   where member_id = p_member and game = p_game and (played_at at time zone 'Europe/Madrid')::date = today;
  pts := greatest(worth - got, 0);
  if pts > 0 then
    insert into points_ledger(member_id, delta, reason, ref) values (p_member, pts,
      case p_game when 'penaltis' then 'Penaltis' when 'toques' then 'Toques' when 'portero' then 'Portero' when 'regate' then 'Regate' when 'chapas' then 'Chapas' else 'Diana' end, sc::text);
  end if;
  insert into game_plays(member_id, game, score, seconds, points) values (p_member, p_game, sc, p_seconds, pts);
  select max(score) into best from game_plays where member_id = p_member and game = p_game
    and played_at >= (date_trunc('week', now() at time zone 'Europe/Madrid') at time zone 'Europe/Madrid');
  return jsonb_build_object('points', pts, 'today', got + pts, 'best_week', best);
end $function$;
update settings set value = value || '{"chapas_max":5}'::jsonb where key = 'puntos' and not (value ? 'chapas_max');
-- Chapas entra apagado: así se puede publicar el código (y el sonido de los demás juegos) y encenderlo después en Gestión → Juegos.
update settings set value = value || '{"chapas":false}'::jsonb where key = 'juegos' and not (value ? 'chapas');

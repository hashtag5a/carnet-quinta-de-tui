-- Juegos en abierto (sin carnet): contadores por día, sin datos personales, y récord de los socios.
-- Eventos: visita, visita_reto (llega por un reto), partida, final, reto (botón de WhatsApp), carnet (clic al enlace del carnet).
create table if not exists public.open_game_stats (
  day date not null,
  game text not null,
  event text not null,
  n int not null default 0,
  primary key (day, game, event)
);
alter table public.open_game_stats enable row level security;
revoke all on public.open_game_stats from anon, authenticated;

create or replace function public.open_game_hit(p_game text, p_event text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if p_game is null or p_event is null
     or p_game not in ('penaltis', 'toques', 'portero', 'regate', 'diana', 'chapas')
     or p_event not in ('visita', 'visita_reto', 'partida', 'final', 'reto', 'carnet') then return; end if;
  insert into open_game_stats(day, game, event, n)
  values ((now() at time zone 'Europe/Madrid')::date, p_game, p_event, 1)
  on conflict (day, game, event) do update set n = open_game_stats.n + 1;
end $$;

-- Solo totales: cuántas partidas han jugado los socios y la mejor marca. Sin nombres.
create or replace function public.open_game_info(p_game text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('partidas', count(*), 'record', coalesce(max(score), 0)) from game_plays where game = p_game
$$;
revoke all on function public.open_game_hit(text, text) from public;
revoke all on function public.open_game_info(text) from public;
grant execute on function public.open_game_hit(text, text) to anon, authenticated;
grant execute on function public.open_game_info(text) to anon, authenticated;

-- Totales para Gestión → Juegos: {juego: {evento: n}}
create or replace function public.admin_open_games()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not is_admin() then raise exception 'Solo administradores'; end if;
  return (select coalesce(jsonb_object_agg(game, ev), '{}'::jsonb) from (
    select game, jsonb_object_agg(event, total) as ev from (
      select game, event, sum(n) as total from open_game_stats group by game, event) a group by game) b);
end $$;
revoke all on function public.admin_open_games() from public, anon;
grant execute on function public.admin_open_games() to authenticated;

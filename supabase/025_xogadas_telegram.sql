-- Vídeos de partidos que Javi manda ao bot de Telegram: bucket e táboas privadas (saen menores). Aplicado o 2/1/2027.
insert into storage.buckets(id,name,public,file_size_limit) values ('xogadas','xogadas',false,26214400) on conflict (id) do nothing;
create table if not exists public.xogadas_config(clave text primary key, valor text not null, caduca timestamptz); -- alta (código dun só uso), dono (id de Telegram), chave (sha256, con caducidade)
create table if not exists public.xogadas_videos(id text primary key, ruta text, nome text, tipo text, bytes bigint, segundos int, ancho int, alto int, texto text, estado text not null default 'recibindo', creado timestamptz not null default now());
-- sen políticas a propósito: só entra service_role
alter table public.xogadas_config enable row level security;
alter table public.xogadas_videos enable row level security;
revoke all on public.xogadas_config, public.xogadas_videos from anon, authenticated;
grant all on public.xogadas_config, public.xogadas_videos to service_role;

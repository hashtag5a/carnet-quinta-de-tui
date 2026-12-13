-- Dibujos que cobran vida: álbum de dibujos por carnet.
-- Se guarda la hoja del dibujo (JPG) y en «mundo» lo que vio la IA (protagonista, fondo, movimiento); la animación se hace en el móvil.
create table if not exists public.dibujos (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  path text not null unique,
  share_ok boolean not null default false,   -- el club puede enseñarlo en redes, sin nombre
  mundo jsonb,                               -- fondo, movimiento y partículas elegidos (IA o a mano)
  created_at timestamptz not null default now()
);
create index if not exists dibujos_member_idx on public.dibujos(member_id, created_at desc);
alter table public.dibujos enable row level security;

create policy "dibujos ver" on public.dibujos for select
  using (owner_id = auth.uid() or is_admin());
create policy "dibujos subir" on public.dibujos for insert
  with check (owner_id = auth.uid()
    and exists(select 1 from public.members m where m.id = member_id and m.owner_id = auth.uid() and m.status = 'activo')
    and (select count(*) from public.dibujos d where d.member_id = dibujos.member_id) < 60);
create policy "dibujos cambiar" on public.dibujos for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "dibujos borrar" on public.dibujos for delete
  using (owner_id = auth.uid() or is_admin());

-- Archivos: privados, en una carpeta por usuario ({auth.uid}/{member_id}/archivo.jpg)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dibujos', 'dibujos', false, 4194304, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "dibujos archivos ver" on storage.objects for select
  using (bucket_id = 'dibujos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "dibujos archivos subir" on storage.objects for insert
  with check (bucket_id = 'dibujos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "dibujos archivos borrar" on storage.objects for delete
  using (bucket_id = 'dibujos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- El dibujo de la semana (vídeo para redes con Higgsfield). Solo dibujos con share_ok.
alter table public.dibujos add column if not exists semana_at timestamptz;   -- cuándo salió como dibujo de la semana
create table if not exists public.dibujos_semana (
  id uuid primary key default gen_random_uuid(),
  dibujo_id uuid references public.dibujos on delete set null,
  copia text,                 -- copia temporal en el bucket público «semana» (se borra al avisar)
  imagen_url text,
  que text,
  mundo jsonb,
  video_url text,             -- lo escribe la tarea semanal cuando Higgsfield termina
  avisado_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.dibujos_semana enable row level security;   -- sin políticas: solo el servidor
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('semana', 'semana', true, 4194304, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;
-- Lunes a las 9:00 (hora de Madrid en invierno): se elige el dibujo
select cron.schedule('dibujo-semana', '0 8 * * 1', $$
  select net.http_post(url := 'https://lctgskyabnkowrlgolhv.supabase.co/functions/v1/dibujo-semana',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxjdGdza3lhYm5rb3dybGdvbGh2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MDM4ODcsImV4cCI6MjEwOTk3OTg4N30.AZapIECb6lkoexcoqQMfGSQStJ0anRZ6c_qu8etDvoM"}'::jsonb,
    body := '{"accion":"elegir"}'::jsonb) $$);

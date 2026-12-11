-- Dibujos que cobran vida: álbum de dibujos por carnet.
-- Se guarda la pegatina ya recortada (PNG con transparencia); la animación se hace en el móvil.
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

-- Archivos: privados, en una carpeta por usuario ({auth.uid}/{member_id}/archivo.png)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dibujos', 'dibujos', false, 4194304, array['image/png'])
on conflict (id) do nothing;

create policy "dibujos archivos ver" on storage.objects for select
  using (bucket_id = 'dibujos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "dibujos archivos subir" on storage.objects for insert
  with check (bucket_id = 'dibujos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "dibujos archivos borrar" on storage.objects for delete
  using (bucket_id = 'dibujos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

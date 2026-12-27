-- Comunicados por WhatsApp a los socios (módulo «Comunicados» del panel).
-- WhatsApp no deja mandar a una lista de difusión desde fuera del móvil, así que el panel:
--   1) da los socios con teléfono (uno por número) para meterlos en la lista de difusión (.vcf),
--   2) recuerda quién está ya en la lista (wa_difusion) para avisar de los nuevos,
--   3) guarda cada comunicado (comunicados) y da enlaces wa.me uno a uno para los que no lo reciban.
-- Solo administradores del carnet (is_admin()).

create table if not exists public.wa_difusion (
  telefono text primary key,          -- 9 últimos dígitos
  added_at timestamptz not null default now()
);
alter table public.wa_difusion enable row level security;
drop policy if exists "wa_difusion admin" on public.wa_difusion;
create policy "wa_difusion admin" on public.wa_difusion for all using (is_admin()) with check (is_admin());

create table if not exists public.comunicados (
  id bigint generated always as identity primary key,
  texto text not null,
  destinatarios int not null default 0,
  created_at timestamptz not null default now(),
  autor text default lower(coalesce(auth.jwt()->>'email',''))
);
alter table public.comunicados enable row level security;
drop policy if exists "comunicados admin" on public.comunicados;
create policy "comunicados admin" on public.comunicados for all using (is_admin()) with check (is_admin());

-- Un registro por teléfono: nombres y números de carnet de esa familia, si aceptó avisos y si ya está en la lista.
create or replace function admin_socios_whatsapp() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not is_admin() then raise exception 'Solo administradores'; end if;
  return coalesce((
    select jsonb_agg(x order by x->>'nombre') from (
      select jsonb_build_object(
        'telefono', t.tel9,
        'nombre', min(t.first_name),
        'socios', jsonb_agg(jsonb_build_object('nombre', t.first_name || ' ' || t.last_name, 'no', t.member_no) order by t.member_no),
        'consentimiento', bool_or(t.consent_comms),
        'en_lista', exists(select 1 from wa_difusion d where d.telefono = t.tel9),
        'alta', min(t.created_at)) x
      from (
        select m.*, right(regexp_replace(member_telefono(m.id), '\D', '', 'g'), 9) tel9
        from members m where m.status = 'activo'
      ) t
      where length(t.tel9) = 9
      group by t.tel9
    ) s), '[]'::jsonb);
end $$;
revoke all on function admin_socios_whatsapp() from public, anon;
grant execute on function admin_socios_whatsapp() to authenticated;

-- Marca o desmarca teléfonos como metidos en la lista de difusión.
create or replace function admin_wa_difusion(p_tels text[], p_en boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_admin() then raise exception 'Solo administradores'; end if;
  if p_en then
    insert into wa_difusion(telefono) select right(regexp_replace(t, '\D', '', 'g'), 9) from unnest(p_tels) t
      where length(right(regexp_replace(t, '\D', '', 'g'), 9)) = 9 on conflict do nothing;
  else
    delete from wa_difusion where telefono = any(select right(regexp_replace(t, '\D', '', 'g'), 9) from unnest(p_tels) t);
  end if;
end $$;
revoke all on function admin_wa_difusion(text[], boolean) from public, anon;
grant execute on function admin_wa_difusion(text[], boolean) to authenticated;

-- El socio acepta (o deja de aceptar) los avisos por WhatsApp desde el carnet: vale para todos los carnets de su cuenta.
create or replace function my_avisos_whatsapp(p_on boolean default null) returns boolean
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'Entra no teu carné'; end if;
  if p_on is not null then
    update members set consent_comms = p_on, consent_at = case when p_on then now() else consent_at end
      where owner_id = auth.uid() and status <> 'baja';
  end if;
  return coalesce((select bool_or(consent_comms) from members where owner_id = auth.uid() and status <> 'baja'), false);
end $$;
revoke all on function my_avisos_whatsapp(boolean) from public, anon;
grant execute on function my_avisos_whatsapp(boolean) to authenticated;

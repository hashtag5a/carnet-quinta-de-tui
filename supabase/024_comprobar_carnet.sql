-- El comercio escanea el QR del carnet con la cámara del móvil y ve si está activo (docs/socio/).
-- El código cambia cada 2 minutos y deja de valer a los 4-6: una captura de pantalla no sirve
-- y nadie puede recorrer la lista de socios probando números.
create table if not exists public.carnet_clave (
  id boolean primary key default true check (id),
  clave text not null
);
alter table public.carnet_clave enable row level security;
revoke all on public.carnet_clave from public, anon, authenticated;
insert into public.carnet_clave(clave) values (encode(extensions.gen_random_bytes(32), 'hex')) on conflict (id) do nothing;

-- Uso interno: código de un carnet en un tramo de 2 minutos
create or replace function public.carnet_codigo(p_member uuid, p_tramo bigint)
returns text language sql stable security definer set search_path to 'public' as $$
  select left(encode(extensions.hmac(p_member::text || ':' || p_tramo::text, clave, 'sha256'), 'hex'), 16) from carnet_clave
$$;
revoke all on function public.carnet_codigo(uuid, bigint) from public, anon, authenticated;

-- El socio pide el código de su propio carnet: «código-número»
create or replace function public.my_carnet_qr(p_member uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare no int;
begin
  select member_no into no from members where id = p_member and owner_id = auth.uid();
  if not found then raise exception 'Este carnet no es tuyo'; end if;
  return carnet_codigo(p_member, floor(extract(epoch from now()) / 120)::bigint) || '-' || no;
end $$;
revoke all on function public.my_carnet_qr(uuid) from public, anon;
grant execute on function public.my_carnet_qr(uuid) to authenticated;

-- El comercio, sin cuenta: solo si está activo, nombre, inicial del apellido, número y validez.
-- null = el código no existe o ya no vale.
create or replace function public.comprobar_carnet(p_code text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare m record; v_no int; v_cod text; t bigint := floor(extract(epoch from now()) / 120)::bigint;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{16}-[0-9]{1,6}$' then return null; end if;
  v_cod := split_part(p_code, '-', 1); v_no := split_part(p_code, '-', 2)::int;
  select id, member_no, first_name, last_name, status, paid_until into m from members where member_no = v_no;
  if not found or v_cod not in (carnet_codigo(m.id, t), carnet_codigo(m.id, t - 1), carnet_codigo(m.id, t - 2)) then return null; end if;
  return jsonb_build_object(
    'activo', m.status = 'activo' and (m.paid_until is null or m.paid_until >= (now() at time zone 'Europe/Madrid')::date),
    'nombre', trim(m.first_name || ' ' || coalesce(left(trim(m.last_name), 1) || '.', '')),
    'numero', m.member_no, 'hasta', m.paid_until);
end $$;
revoke all on function public.comprobar_carnet(text) from public;
grant execute on function public.comprobar_carnet(text) to anon, authenticated;

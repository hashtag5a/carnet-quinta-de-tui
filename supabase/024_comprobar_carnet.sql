-- El comercio escanea el QR del carnet con la cámara del móvil y ve si está activo (docs/socio/).
-- El código cambia cada 2 minutos y deja de valer a los 4-6: una captura de pantalla no sirve
-- y nadie puede recorrer la lista de socios probando números.
-- Desde un móvil activado por el comercio, además, suma los puntos de compra con un botón.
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

-- Uso interno: carnet al que pertenece un código que sigue valiendo. p_tramos = cuántos tramos de 2 minutos hacia atrás se aceptan
create or replace function public.carnet_de_codigo(p_code text, p_tramos int)
returns uuid language plpgsql stable security definer set search_path to 'public' as $$
declare v_id uuid; t bigint := floor(extract(epoch from now()) / 120)::bigint;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{16}-[0-9]{1,6}$' then return null; end if;
  select id into v_id from members where member_no = split_part(p_code, '-', 2)::int;
  if not found then return null; end if;
  if exists (select 1 from generate_series(0, p_tramos) k where carnet_codigo(v_id, t - k) = split_part(p_code, '-', 1)) then return v_id; end if;
  return null;
end $$;
revoke all on function public.carnet_de_codigo(text, int) from public, anon, authenticated;

-- Ficha mínima que ve el comercio: activo o no, nombre, inicial del apellido, número y validez
create or replace function public.carnet_ficha(p_member uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'activo', status = 'activo' and (paid_until is null or paid_until >= (now() at time zone 'Europe/Madrid')::date),
    'nombre', trim(first_name || ' ' || coalesce(left(trim(last_name), 1) || '.', '')),
    'numero', member_no, 'hasta', paid_until) from members where id = p_member
$$;
revoke all on function public.carnet_ficha(uuid) from public, anon, authenticated;

-- Clave de cada comercio: activa sus móviles para sumar puntos (enlace socio/#activar=clave).
-- Al cambiarla dejan de valer el enlace y todos los móviles activados con él.
alter table public.merchants add column if not exists mobil_code text not null unique default encode(extensions.gen_random_bytes(16), 'hex');

create or replace function public.admin_new_mobil_code(p_id bigint)
returns text language plpgsql security definer set search_path to 'public' as $$
declare c text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if not is_admin() then raise exception 'Solo administradores'; end if;
  update merchants set mobil_code = c where id = p_id;
  if not found then raise exception 'Ese comercio no existe'; end if;
  return c;
end $$;
revoke all on function public.admin_new_mobil_code(bigint) from public, anon;
grant execute on function public.admin_new_mobil_code(bigint) to authenticated;

-- ¿De qué comercio es este móvil? null = clave anulada, o comercio pausado o sin aprobar
create or replace function public.comercio_mobil(p_token text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('nombre', name, 'puntos', coalesce(setting_int('puntos', 'comercio_venta'), setting_int('puntos', 'comercio')))
  from merchants where mobil_code = p_token and approved and active
$$;
revoke all on function public.comercio_mobil(text) from public;
grant execute on function public.comercio_mobil(text) to anon, authenticated;

-- El comercio, sin cuenta, comprueba el carnet. null = el código no existe o ya no vale.
-- Con la clave de un comercio dice además qué comercio es y si hoy ya sumó puntos de compra allí.
create or replace function public.comprobar_carnet(p_code text, p_token text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_id uuid := carnet_de_codigo(p_code, 2); com jsonb;
begin
  if v_id is null then return null; end if;
  com := comercio_mobil(p_token);
  if com is not null then
    com := com || jsonb_build_object('sumado', exists(select 1 from merchant_scans s join merchants c on c.id = s.merchant_id
      where c.mobil_code = p_token and s.member_id = v_id and s.kind = 'venta' and s.scan_date = (now() at time zone 'Europe/Madrid')::date));
  end if;
  return carnet_ficha(v_id) || jsonb_build_object('comercio', com);
end $$;
revoke all on function public.comprobar_carnet(text, text) from public;
grant execute on function public.comprobar_carnet(text, text) to anon, authenticated;

-- Sumar los puntos de compra desde el móvil del comercio. Mismo tope que el QR de venta: una vez al día por socio y comercio
-- (comparten merchant_scans, así que no se suman por los dos sitios). El código vale 10-12 minutos para dar tiempo a cobrar.
create or replace function public.comercio_sumar(p_code text, p_token text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; mer record; pts int;
begin
  select id, name into mer from merchants where mobil_code = p_token and approved and active;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'comercio'); end if;
  v_id := carnet_de_codigo(p_code, 5);
  if v_id is null then return jsonb_build_object('ok', false, 'motivo', 'codigo'); end if;
  if not (carnet_ficha(v_id)->>'activo')::boolean then return jsonb_build_object('ok', false, 'motivo', 'inactivo'); end if;
  insert into merchant_scans(member_id, merchant_id, scan_date, kind)
    values (v_id, mer.id, (now() at time zone 'Europe/Madrid')::date, 'venta') on conflict do nothing;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'hoxe'); end if;
  pts := coalesce(setting_int('puntos', 'comercio_venta'), setting_int('puntos', 'comercio'));
  insert into points_ledger(member_id, delta, reason, ref) values (v_id, pts, 'Compra en ' || mer.name, 'comercio:venta:' || mer.id);
  return jsonb_build_object('ok', true, 'puntos', pts);
end $$;
revoke all on function public.comercio_sumar(text, text) from public;
grant execute on function public.comercio_sumar(text, text) to anon, authenticated;

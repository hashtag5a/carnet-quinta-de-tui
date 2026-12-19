-- Tienda: precio de socio y precio sin carnet, pago con tarjeta (Cluber) o en efectivo, página del pedido para mandar
-- por WhatsApp, aviso por Telegram en cada compra, equipo del comprador (Futgal) y escáner del entrenador en el panel.
-- Pedido por Javi el 19/12/2026 (bufanda: 10 € con carnet, 15 € sin carnet).

-- ---------- Columnas ----------
alter table prizes add column if not exists price_public numeric;   -- precio sin carnet (solo se enseña, para comparar)
alter table prizes add column if not exists card_url text;          -- enlace de la campaña de Cluber para pagar con tarjeta

alter table redemptions add column if not exists pay_method text;   -- null = aún no ha elegido
alter table redemptions add column if not exists token uuid not null default gen_random_uuid();
alter table redemptions add column if not exists aviso_estado text; -- último estado avisado por Telegram
alter table redemptions add column if not exists cluber_order text;
do $$ begin
  alter table redemptions add constraint redemptions_pay_method_check check (pay_method in ('efectivo','tarjeta'));
exception when duplicate_object then null; end $$;
create unique index if not exists redemptions_token_key on redemptions(token);
create unique index if not exists redemptions_cluber_order_key on redemptions(cluber_order);

-- ---------- Equipo del comprador (por Futgal) ----------
create or replace function norm_nombre(s text) returns text language sql immutable as $$
  select trim(regexp_replace(upper(translate(coalesce(s,''), 'áéíóúüñàèìòùâêîôûçÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÇ', 'aeiouunaeiouaeioucAEIOUUNAEIOUAEIOUC')), '[^A-Z]+', ' ', 'g'))
$$;

-- Busca entre los carnets de la misma familia (mismo dueño) a un jugador de las plantillas de Futgal.
-- Primero el propio carnet; si no, cualquiera de la familia. Si no aparece en Futgal, usa los equipos que sigue en la app.
create or replace function member_equipo(p_member uuid) returns jsonb language sql stable security definer set search_path to 'public' as $$
  with fam as (
    select m.id, m.first_name, m.last_name, (m.id = p_member) yo
    from members m where m.owner_id = (select owner_id from members where id = p_member)
  ), jug as (
    select c.equipo_id, j->>'nombre' nombre, norm_nombre(j->>'nombre') n from conv_plantillas c, jsonb_array_elements(c.jugadores) j
  ), hit as (
    select f.yo, f.first_name || ' ' || f.last_name jugador, jug.equipo_id,
      (norm_nombre(f.first_name || ' ' || f.last_name) = jug.n) exacto
    from fam f join jug on norm_nombre(f.first_name || ' ' || f.last_name) = jug.n
      or (split_part(norm_nombre(f.first_name), ' ', 1) = split_part(jug.n, ' ', 1)
          and norm_nombre(f.last_name) <> '' and (' ' || jug.n || ' ') like ('% ' || split_part(norm_nombre(f.last_name), ' ', 1) || ' %'))
    order by yo desc, exacto desc limit 1
  )
  select coalesce(
    (select jsonb_build_object('equipo_id', h.equipo_id, 'jugador', h.jugador, 'fuente', 'futgal',
       'categoria', coalesce(d.data->>'categoria', h.equipo_id),
       'entrenadores', coalesce((select jsonb_agg(jsonb_build_object('nombre', p.nombre, 'telefono', p.telefono))
                                 from panel_permisos p where h.equipo_id = any(p.equipos)), '[]'::jsonb))
     from hit h left join panel_docs d on d.col = 'equipos' and d.id = h.equipo_id),
    (select jsonb_build_object('equipo_id', t.panel_id, 'jugador', null, 'fuente', 'app', 'categoria', t.name,
       'entrenadores', coalesce((select jsonb_agg(jsonb_build_object('nombre', p.nombre, 'telefono', p.telefono))
                                 from panel_permisos p where t.panel_id is not null and t.panel_id = any(p.equipos)), '[]'::jsonb))
     from member_teams mt join teams t on t.id = mt.team_id join fam f on f.id = mt.member_id
     order by f.yo desc, t.sort nulls last limit 1))
$$;

-- Teléfono para escribir al comprador: el del carnet, el de su familia, o el que dejó al pagar en Cluber o al reservar número.
create or replace function member_telefono(p_member uuid) returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select phone from members where id = p_member and nullif(phone,'') is not null),
    (select m.phone from members m where m.owner_id = (select owner_id from members where id = p_member) and nullif(m.phone,'') is not null order by m.created_at limit 1),
    (select c.phone from cluber_pagos c join members m on lower(m.email) = lower(c.email) where m.owner_id = (select owner_id from members where id = p_member) and nullif(c.phone,'') is not null limit 1),
    (select r.phone from member_reservations r join members m on lower(m.email) = lower(r.email) where m.owner_id = (select owner_id from members where id = p_member) and nullif(r.phone,'') is not null limit 1))
$$;

-- Todo lo de un pedido en una llamada (Telegram y Gestión)
create or replace function order_info(p_id bigint) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare res jsonb;
begin
  if not (is_admin() or coalesce(auth.jwt()->>'role','') = 'service_role') then raise exception 'Solo administradores'; end if;
  select jsonb_build_object('id', r.id, 'token', r.token, 'status', r.status, 'paid', r.paid, 'pay_method', r.pay_method,
    'euros', r.euros, 'points_used', r.points_used, 'created_at', r.created_at, 'aviso_estado', r.aviso_estado,
    'prize', p.name, 'price_eur', p.price_eur, 'price_public', p.price_public, 'card_url', p.card_url,
    'nombre', m.first_name, 'socio', m.first_name || ' ' || m.last_name, 'member_no', m.member_no, 'relation', m.relation,
    'email', m.email, 'telefono', member_telefono(m.id), 'equipo', member_equipo(m.id))
  into res from redemptions r join prizes p on p.id = r.prize_id join members m on m.id = r.member_id where r.id = p_id;
  return res;
end $$;
revoke all on function order_info(bigint) from public, anon;

-- ---------- Comprar: tarjeta o efectivo ----------
create or replace function shop_order(p_member uuid, p_prize bigint, p_points integer, p_method text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare pr record; have int; use_pts int; eur numeric; rid bigint; tok uuid;
begin
  perform active_member(p_member);
  if p_method is not null and p_method not in ('efectivo','tarjeta') then raise exception 'Forma de pago no válida'; end if;
  select * into pr from prizes where id = p_prize and active for update;
  if not found then raise exception 'Producto no disponible'; end if;
  if pr.stock is not null and pr.stock <= 0 then raise exception 'Este producto se ha agotado'; end if;
  if p_method = 'tarjeta' and (pr.price_eur is null or pr.card_url is null) then raise exception 'Este producto no se puede pagar con tarjeta'; end if;
  have := points_of(p_member);
  -- con tarjeta se paga el precio de socio entero en Cluber; los puntos solo rebajan el pago en efectivo
  use_pts := case when p_method = 'tarjeta' then 0 else greatest(0, least(coalesce(p_points,0), have, pr.cost_points)) end;
  if pr.price_eur is null and use_pts < pr.cost_points then
    raise exception 'Este premio solo se consigue con % puntos', pr.cost_points;
  end if;
  if pr.price_eur is not null and use_pts < pr.cost_points and use_pts > 0 then
    use_pts := greatest(0, pr.cost_points - (ceil((pr.cost_points - use_pts) / 50.0) * 50)::int);
  end if;
  eur := case when pr.price_eur is null then 0 else round((pr.cost_points - use_pts) / 100.0, 2) end;
  insert into redemptions(member_id, prize_id, points_used, euros, paid, pay_method)
  values (p_member, p_prize, use_pts, eur, eur = 0, case when eur = 0 then null else p_method end)
  returning id, token into rid, tok;
  if use_pts > 0 then
    insert into points_ledger(member_id, delta, reason, ref) values (p_member, -use_pts,
      case when eur = 0 then 'Canje: ' else 'Tienda: ' end || pr.name, 'premio:' || p_prize);
  end if;
  if pr.stock is not null then update prizes set stock = stock - 1 where id = p_prize; end if;
  return jsonb_build_object('id', rid, 'token', tok, 'points', use_pts, 'euros', eur, 'card_url', case when p_method = 'tarjeta' then pr.card_url end);
end $$;
grant execute on function shop_order(uuid, bigint, integer, text) to authenticated;
-- La versión de 3 argumentos se queda como atajo (sin forma de pago) para no tener que borrar nada.
create or replace function shop_order(p_member uuid, p_prize bigint, p_points integer)
returns jsonb language sql security definer set search_path to 'public' as $$ select shop_order(p_member, p_prize, p_points, null::text) $$;

-- ---------- Página pública del pedido (enlace que se manda por WhatsApp) ----------
create or replace function order_public(p_token uuid) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('nombre', m.first_name, 'prize', p.name, 'description', p.description, 'image_url', p.image_url,
    'price_eur', p.price_eur, 'price_public', p.price_public, 'euros', r.euros, 'points_used', r.points_used,
    'pay_method', r.pay_method, 'paid', r.paid, 'status', r.status, 'tarjeta', p.card_url is not null and p.price_eur is not null,
    'card_url', case when r.pay_method = 'tarjeta' and not r.paid then p.card_url end)
  from redemptions r join prizes p on p.id = r.prize_id join members m on m.id = r.member_id where r.token = p_token
$$;
grant execute on function order_public(uuid) to anon, authenticated;

create or replace function order_choose(p_token uuid, p_method text) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r record; pr record;
begin
  if p_method not in ('efectivo','tarjeta') then raise exception 'Forma de pago no válida'; end if;
  select * into r from redemptions where token = p_token for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if r.status <> 'pendiente' then raise exception 'Este pedido ya está cerrado'; end if;
  if r.paid then raise exception 'Este pedido ya está pagado'; end if;
  select * into pr from prizes where id = r.prize_id;
  if p_method = 'tarjeta' then
    if pr.card_url is null or pr.price_eur is null then raise exception 'Este producto no se puede pagar con tarjeta'; end if;
    -- con tarjeta se paga el precio de socio entero: si había usado puntos, se le devuelven
    if r.points_used > 0 then
      insert into points_ledger(member_id, delta, reason, ref) values (r.member_id, r.points_used, 'Devolución de puntos (paga con tarjeta): ' || pr.name, 'premio:' || pr.id);
    end if;
    update redemptions set pay_method = 'tarjeta', points_used = 0, euros = pr.price_eur where id = r.id;
  else
    update redemptions set pay_method = 'efectivo' where id = r.id;
  end if;
  return order_public(p_token);
end $$;
grant execute on function order_choose(uuid, text) to anon, authenticated;

-- ---------- Gestión ----------
create or replace function admin_redemptions() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when not is_admin() then null else coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) end from (
    select r.id, r.status, r.created_at, r.points_used, r.euros, r.paid, r.pay_method, r.token, p.name prize, p.price_eur, p.price_public, p.card_url,
           m.first_name nombre, m.first_name || ' ' || m.last_name socio, m.member_no, coalesce(m.phone, m.email) contacto,
           member_telefono(m.id) telefono, case when r.status = 'pendiente' then member_equipo(m.id) end equipo
    from redemptions r join prizes p on p.id = r.prize_id join members m on m.id = r.member_id
    where r.status = 'pendiente' or r.created_at > now() - interval '30 days') x
$$;

-- ---------- Panel: módulo «tienda» (el entrenador escanea el QR del carnet) ----------
create or replace function tienda_puede() returns boolean language sql stable security definer set search_path to 'public' as $$
  select panel_super() or is_admin() or exists(select 1 from panel_permisos p where p.email = panel_email() and 'tienda' = any(p.modulos))
$$;

create or replace function panel_tienda_qr(p_code text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare no int; m record;
begin
  if not tienda_puede() then raise exception 'No tienes acceso a la tienda'; end if;
  no := nullif(substring(coalesce(p_code,'') from '(\d+)\s*$'), '')::int;
  if no is null then raise exception 'Ese QR no es de un carnet'; end if;
  select * into m from members where member_no = no;
  if not found then raise exception 'No hay ningún carnet con el número %', no; end if;
  return jsonb_build_object('socio', m.first_name || ' ' || m.last_name, 'member_no', m.member_no, 'carnet', m.status,
    'equipo', member_equipo(m.id),
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'prize', p.name, 'para', f.first_name || ' ' || f.last_name,
        'paid', r.paid, 'pay_method', r.pay_method, 'euros', r.euros, 'created_at', r.created_at) order by r.created_at)
      from redemptions r join prizes p on p.id = r.prize_id join members f on f.id = r.member_id
      where f.owner_id = m.owner_id and r.status = 'pendiente'), '[]'::jsonb));
end $$;
grant execute on function panel_tienda_qr(text) to authenticated;

create or replace function panel_tienda_entregar(p_id bigint, p_cobrado boolean default false) returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  if not tienda_puede() then raise exception 'No tienes acceso a la tienda'; end if;
  select * into r from redemptions where id = p_id for update;
  if not found or r.status <> 'pendiente' then raise exception 'Este pedido ya no está pendiente'; end if;
  if not r.paid and not p_cobrado then raise exception 'Primero cobra % en efectivo', r.euros; end if;
  update redemptions set paid = true, paid_at = coalesce(paid_at, now()), pay_method = coalesce(pay_method, case when r.paid then null else 'efectivo' end),
    status = 'entregado', delivered_at = now() where id = p_id;
end $$;
grant execute on function panel_tienda_entregar(bigint, boolean) to authenticated;

create or replace function panel_me() returns jsonb language sql stable security definer set search_path to 'public' as
$$ select jsonb_build_object('email', panel_email(), 'super', panel_super(),
  'nombre', (select nombre from panel_permisos where email = panel_email()),
  'equipos', coalesce((select to_jsonb(equipos) from panel_permisos where email = panel_email()), '[]'::jsonb),
  'convActivo', conv_activo(),
  'modulos', case when panel_super() then to_jsonb(array['programar','generar','correo','carnet','fichas','cuentas','permisos','convocatorias','tienda'])
                  else coalesce((select to_jsonb(modulos) from panel_permisos where email = panel_email()), '[]'::jsonb) end) $$;

-- ---------- Pago con tarjeta en Cluber → pedido pagado (lo llama cluber-campana con la service role) ----------
create or replace function apply_cluber_tienda(p_prize bigint, p_order text, p_email text, p_phone text) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare rid bigint; r record; ph text := right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 9);
begin
  if exists(select 1 from redemptions where cluber_order = p_order) then return null; end if;
  select x.* into r from redemptions x join members m on m.id = x.member_id
   where x.prize_id = p_prize and x.status = 'pendiente' and not x.paid and coalesce(x.pay_method,'tarjeta') = 'tarjeta'
     and exists(select 1 from members f left join auth.users u on u.id = f.owner_id where f.owner_id = m.owner_id
                and ((p_email is not null and (lower(f.email) = lower(p_email) or lower(u.email) = lower(p_email)))
                  or (length(ph) = 9 and right(regexp_replace(coalesce(f.phone,''), '\D', '', 'g'), 9) = ph)))
   order by (x.pay_method = 'tarjeta') desc nulls last, x.created_at limit 1 for update of x;
  if not found then return null; end if;
  if r.points_used > 0 then
    insert into points_ledger(member_id, delta, reason, ref)
    select r.member_id, r.points_used, 'Devolución de puntos (pagó con tarjeta): ' || name, 'premio:' || id from prizes where id = r.prize_id;
  end if;
  update redemptions set paid = true, paid_at = now(), pay_method = 'tarjeta', cluber_order = p_order, points_used = 0,
    euros = (select price_eur from prizes where id = r.prize_id) where id = r.id;
  return r.id;
end $$;
revoke all on function apply_cluber_tienda(bigint, text, text, text) from public, anon, authenticated;

-- ---------- Aviso por Telegram en cada compra, elección de pago y pago ----------
create or replace function trg_redemption_aviso() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status = 'pendiente' and (tg_op = 'INSERT' or new.pay_method is distinct from old.pay_method or new.paid is distinct from old.paid) then
    perform net.http_post(url := 'https://lctgskyabnkowrlgolhv.supabase.co/functions/v1/tienda-aviso',
      headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxjdGdza3lhYm5rb3dybGdvbGh2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MDM4ODcsImV4cCI6MjEwOTk3OTg4N30.AZapIECb6lkoexcoqQMfGSQStJ0anRZ6c_qu8etDvoM"}'::jsonb,
      body := jsonb_build_object('id', new.id));
  end if;
  return new;
end $$;
create or replace trigger redemption_aviso after insert or update of pay_method, paid on redemptions for each row execute function trg_redemption_aviso();

-- ---------- Bufanda: 10 € con carnet, 15 € sin carnet ----------
update prizes set price_eur = 10, price_public = 15,                        -- cost_points pasa a 1000 (trigger prize_price)
  card_url = 'https://app.cluber.es/clubs/64a6e5bad24f26c9d03649eaa142aeed9c0910b6/campaigns/6b26450fdb176594396706'  -- campaña «BUFANDA A QUINTA · precio socio» (10 €), creada el 19/12
  where id = 6;
update redemptions set euros = 10 where id = 9 and prize_id = 6 and not paid and points_used = 0 and euros = 15;  -- Lucas, comprada a 15 por error

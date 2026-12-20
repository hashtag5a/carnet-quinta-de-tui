-- Printful: productos por encargo (camisetas, sudaderas…) que se venden en la tienda del carnet.
-- El socio elige talla, paga con tarjeta en Cluber (igual que la bufanda) y, una vez al día, la función «printful»
-- junta todos los pedidos pagados en un solo envío a Printful, que llega a la dirección del club. El club paga a Printful
-- con su tarjeta. Cuando llega el paquete, Javi pulsa «Ha llegado» en Gestión y ya se pueden entregar en el pabellón.
-- Pedido por Javi el 20/12/2026.

-- ---------- Tablas y columnas ----------
alter table prizes add column if not exists printful_product_id bigint;
create unique index if not exists prizes_printful_key on prizes(printful_product_id);

create table if not exists prize_variants (
  id bigint generated always as identity primary key,
  prize_id bigint not null references prizes on delete cascade,
  name text not null,                              -- talla (y color si hay varios)
  printful_sync_variant_id bigint unique,
  image_url text,
  sort int not null default 0,
  active boolean not null default true
);
create index if not exists prize_variants_prize on prize_variants(prize_id);
alter table prize_variants enable row level security;
drop policy if exists "prize_variants lectura" on prize_variants;
create policy "prize_variants lectura" on prize_variants for select using (true);
drop policy if exists "prize_variants admin" on prize_variants;
create policy "prize_variants admin" on prize_variants for all using (is_admin()) with check (is_admin());

alter table redemptions add column if not exists variant_id bigint references prize_variants;
alter table redemptions add column if not exists variant_name text;      -- copia de la talla al comprar
alter table redemptions add column if not exists printful_order_id bigint;
alter table redemptions add column if not exists printful_status text;   -- en_cola, borrador, fabricando, enviado, recibido, cancelado

-- Cada envío a Printful (un pedido de Printful con los productos de varios socios)
create table if not exists printful_envios (
  id bigint primary key,                           -- id del pedido en Printful
  status text not null,                            -- estado en Printful (draft, pending, inprocess, fulfilled…)
  items int not null default 0,
  coste numeric,                                   -- lo que cobra Printful (EUR)
  tracking_url text,
  created_at timestamptz not null default now(),
  recibido_at timestamptz
);
alter table printful_envios enable row level security;
drop policy if exists "printful_envios admin" on printful_envios;
create policy "printful_envios admin" on printful_envios for all using (is_admin()) with check (is_admin());

-- Dirección de entrega y modo (privado: solo administradores)
create table if not exists printful_config (
  id int primary key default 1 check (id = 1),
  recipient jsonb,                                 -- {name,address1,city,zip,country_code,phone,email}
  auto boolean not null default false,             -- false = el envío queda en borrador hasta que Javi lo confirma
  updated_at timestamptz not null default now()
);
insert into printful_config(id) values (1) on conflict do nothing;
alter table printful_config enable row level security;
drop policy if exists "printful_config admin" on printful_config;
create policy "printful_config admin" on printful_config for all using (is_admin()) with check (is_admin());

-- ---------- Reglas de los productos de Printful ----------
-- Se hacen por encargo: solo con tarjeta (hay que pagarlos antes de pedirlos), con talla, y no se entregan hasta que llegan.
create or replace function trg_redemption_printful() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare pf boolean;
begin
  select printful_product_id is not null into pf from prizes where id = new.prize_id;
  if tg_op = 'INSERT' then
    if new.variant_id is not null then
      select name into new.variant_name from prize_variants where id = new.variant_id and prize_id = new.prize_id;
      if not found then raise exception 'Esa talla no es de este producto'; end if;
    end if;
    if pf then
      if new.variant_id is null then raise exception 'Elige la talla'; end if;
      if new.pay_method is distinct from 'tarjeta' then raise exception 'Este producto se hace por encargo: solo se puede pagar con tarjeta'; end if;
    end if;
    return new;
  end if;
  if pf and new.pay_method is distinct from old.pay_method and new.pay_method is distinct from 'tarjeta' then
    raise exception 'Este producto se hace por encargo: solo se puede pagar con tarjeta';
  end if;
  if pf and new.paid and not old.paid and new.printful_status is null then new.printful_status := 'en_cola'; end if;
  if pf and new.status = 'entregado' and old.status <> 'entregado' and new.printful_status is distinct from 'recibido' then
    raise exception 'Todavía no ha llegado de la fábrica: no se puede entregar aún';
  end if;
  return new;
end $$;
drop trigger if exists redemption_printful on redemptions;
create trigger redemption_printful before insert or update on redemptions for each row execute function trg_redemption_printful();

-- ---------- Comprar con talla ----------
create or replace function shop_order(p_member uuid, p_prize bigint, p_points integer, p_method text, p_variant bigint)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare pr record; vid bigint; have int; use_pts int; eur numeric; rid bigint; tok uuid;
begin
  perform active_member(p_member);
  if p_method is not null and p_method not in ('efectivo','tarjeta') then raise exception 'Forma de pago no válida'; end if;
  select * into pr from prizes where id = p_prize and active for update;
  if not found then raise exception 'Producto no disponible'; end if;
  if pr.stock is not null and pr.stock <= 0 then raise exception 'Este producto se ha agotado'; end if;
  if p_method = 'tarjeta' and (pr.price_eur is null or pr.card_url is null) then raise exception 'Este producto no se puede pagar con tarjeta'; end if;
  if exists(select 1 from prize_variants where prize_id = p_prize and active) then
    select id into vid from prize_variants where id = p_variant and prize_id = p_prize and active;
    if vid is null then raise exception 'Elige la talla'; end if;
  end if;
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
  insert into redemptions(member_id, prize_id, points_used, euros, paid, pay_method, variant_id)
  values (p_member, p_prize, use_pts, eur, eur = 0, case when eur = 0 then null else p_method end, vid)
  returning id, token into rid, tok;
  if use_pts > 0 then
    insert into points_ledger(member_id, delta, reason, ref) values (p_member, -use_pts,
      case when eur = 0 then 'Canje: ' else 'Tienda: ' end || pr.name, 'premio:' || p_prize);
  end if;
  if pr.stock is not null then update prizes set stock = stock - 1 where id = p_prize; end if;
  return jsonb_build_object('id', rid, 'token', tok, 'points', use_pts, 'euros', eur, 'card_url', case when p_method = 'tarjeta' then pr.card_url end);
end $$;
grant execute on function shop_order(uuid, bigint, integer, text, bigint) to authenticated;

-- ---------- Talla en todo lo que enseña el pedido ----------
create or replace function order_info(p_id bigint) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare res jsonb;
begin
  if not (is_admin() or coalesce(auth.jwt()->>'role','') = 'service_role') then raise exception 'Solo administradores'; end if;
  select jsonb_build_object('id', r.id, 'token', r.token, 'status', r.status, 'paid', r.paid, 'pay_method', r.pay_method,
    'euros', r.euros, 'points_used', r.points_used, 'created_at', r.created_at, 'aviso_estado', r.aviso_estado,
    'prize', p.name || coalesce(' · ' || r.variant_name, ''), 'printful_status', r.printful_status, 'price_eur', p.price_eur, 'price_public', p.price_public, 'card_url', p.card_url,
    'nombre', m.first_name, 'socio', m.first_name || ' ' || m.last_name, 'member_no', m.member_no, 'relation', m.relation,
    'email', m.email, 'telefono', member_telefono(m.id), 'equipo', member_equipo(m.id))
  into res from redemptions r join prizes p on p.id = r.prize_id join members m on m.id = r.member_id where r.id = p_id;
  return res;
end $$;
revoke all on function order_info(bigint) from public, anon;

create or replace function order_public(p_token uuid) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('nombre', m.first_name, 'prize', p.name || coalesce(' · ' || r.variant_name, ''), 'printful', p.printful_product_id is not null, 'printful_status', r.printful_status, 'description', p.description, 'image_url', p.image_url,
    'price_eur', p.price_eur, 'price_public', p.price_public, 'euros', r.euros, 'points_used', r.points_used,
    'pay_method', r.pay_method, 'paid', r.paid, 'status', r.status, 'tarjeta', p.card_url is not null and p.price_eur is not null,
    'card_url', case when r.pay_method = 'tarjeta' and not r.paid then p.card_url end)
  from redemptions r join prizes p on p.id = r.prize_id join members m on m.id = r.member_id where r.token = p_token
$$;
grant execute on function order_public(uuid) to anon, authenticated;

create or replace function admin_redemptions() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when not is_admin() then null else coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) end from (
    select r.id, r.status, r.created_at, r.points_used, r.euros, r.paid, r.pay_method, r.token, p.name || coalesce(' · ' || r.variant_name, '') prize, r.printful_status, r.printful_order_id, p.printful_product_id is not null printful, p.price_eur, p.price_public, p.card_url,
           m.first_name nombre, m.first_name || ' ' || m.last_name socio, m.member_no, coalesce(m.phone, m.email) contacto,
           member_telefono(m.id) telefono, case when r.status = 'pendiente' then member_equipo(m.id) end equipo
    from redemptions r join prizes p on p.id = r.prize_id join members m on m.id = r.member_id
    where r.status = 'pendiente' or r.created_at > now() - interval '30 days') x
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
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'prize', p.name || coalesce(' · ' || r.variant_name, ''), 'printful_status', r.printful_status, 'llegado', (p.printful_product_id is null or r.printful_status = 'recibido'), 'para', f.first_name || ' ' || f.last_name,
        'paid', r.paid, 'pay_method', r.pay_method, 'euros', r.euros, 'created_at', r.created_at) order by r.created_at)
      from redemptions r join prizes p on p.id = r.prize_id join members f on f.id = r.member_id
      where f.owner_id = m.owner_id and r.status = 'pendiente'), '[]'::jsonb));
end $$;
grant execute on function panel_tienda_qr(text) to authenticated;

-- ---------- Gestión: ha llegado el paquete de Printful ----------
create or replace function printful_recibido(p_envio bigint) returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if not is_admin() then raise exception 'Solo administradores'; end if;
  update printful_envios set recibido_at = now() where id = p_envio;
  update redemptions set printful_status = 'recibido' where printful_order_id = p_envio and status = 'pendiente';
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function printful_recibido(bigint) to authenticated;

-- ---------- Una vez al día (21:00 en Madrid): manda a Printful lo pagado y pone al día los estados ----------
select cron.unschedule('printful-diario') where exists(select 1 from cron.job where jobname = 'printful-diario');
select cron.schedule('printful-diario', '0 20 * * *',
  $c$ select net.http_post(url := 'https://lctgskyabnkowrlgolhv.supabase.co/functions/v1/printful',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxjdGdza3lhYm5rb3dybGdvbGh2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ0MDM4ODcsImV4cCI6MjEwOTk3OTg4N30.AZapIECb6lkoexcoqQMfGSQStJ0anRZ6c_qu8etDvoM"}'::jsonb,
    body := '{"accion":"diario"}'::jsonb) $c$);

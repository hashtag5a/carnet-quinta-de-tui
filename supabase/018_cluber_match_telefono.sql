-- Aplicado en Supabase (migración cluber_pago_sin_carnet_prueba_telefono).
-- apply_cluber_payments(): si el email del pago lleva a una cuenta sin carnets pendientes de ese tipo
-- (p. ej. una cuenta creada con el email mal escrito), prueba con el teléfono antes de rendirse.
create or replace function public.apply_cluber_payments() returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare p record; v_owner uuid; mid uuid; done int := 0; pr jsonb := (select value from settings where key = 'precios');
  v_min numeric; v_max numeric;
begin
  for p in select * from cluber_pagos where used < qty order by paid_at for update loop
    if p.kind = 'socio' then v_min := (pr->>'individual')::numeric; v_max := 1e9;
    else v_min := 0; v_max := (pr->>'individual')::numeric - 0.001; end if;
    select o into v_owner from (
      select u.id o, 1 r from auth.users u where p.email is not null and lower(u.email) = lower(p.email)
      union all select m.owner_id, 2 from members m where p.email is not null and lower(m.email) = lower(p.email)
      union all select m.owner_id, 3 from members m
        where p.phone is not null and length(regexp_replace(p.phone, '\D', '', 'g')) >= 9
          and right(regexp_replace(coalesce(m.phone,''), '\D', '', 'g'), 9) = right(regexp_replace(p.phone, '\D', '', 'g'), 9)
    ) c where exists (select 1 from members x where x.owner_id = c.o and x.status = 'pendiente' and x.paid_until is null
                        and x.price between v_min and v_max)
    order by r limit 1;
    continue when v_owner is null;
    while p.used < p.qty loop
      select id into mid from members where owner_id = v_owner and status = 'pendiente' and paid_until is null
        and price between v_min and v_max order by member_no limit 1;
      exit when mid is null;
      perform activate_member_internal(mid, 12);
      p.used := p.used + 1; done := done + 1; mid := null;
    end loop;
    update cluber_pagos set used = p.used where order_id = p.order_id;
  end loop;
  return done;
end $function$;

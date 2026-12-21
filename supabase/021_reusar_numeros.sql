-- Reutilizar números de socio libres (migración «reusar_numeros_socio»): desde el 22/12/2026 a las 15:00 (hora de Madrid),
-- después del sorteo, cada alta nueva coge el número más bajo que no tenga nadie (huecos de pruebas y altas fallidas)
-- antes de seguir con el contador. No reutiliza números con carnet (aunque esté de baja) ni números reservados.
create or replace function public.trg_members_reserva()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare r record; v_mail text; v_tel text; v_hueco int;
begin
  if not exists (select 1 from members where owner_id = new.owner_id) then
    select lower(email) into v_mail from auth.users where id = new.owner_id;
    v_tel := right(regexp_replace(coalesce(new.phone,''), '\D', '', 'g'), 9);
    select * into r from member_reservations
     where used_by is null and (lower(email) in (v_mail, lower(coalesce(new.email,'')))
        or (length(v_tel) = 9 and right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 9) = v_tel))
     order by member_no limit 1 for update;
    if found then
      new.member_no := r.member_no;
      update member_reservations set used_by = new.id where member_no = r.member_no;
      return new;
    end if;
  end if;
  -- Huecos: a partir del 22/12/2026 15:00 (Madrid) se rellenan primero los números libres más bajos
  if now() >= timestamptz '2026-12-22 15:00 Europe/Madrid' then
    perform pg_advisory_xact_lock(hashtext('members_member_no_hueco'));
    select g into v_hueco from generate_series(1, (select coalesce(max(member_no), 0) from members)) g
     where not exists (select 1 from members where member_no = g)
       and not exists (select 1 from member_reservations where member_no = g)
     order by g limit 1;
    if v_hueco is not null and v_hueco < new.member_no then
      new.member_no := v_hueco;
      return new;
    end if;
  end if;
  -- Un número reservado no se da a nadie más
  while exists (select 1 from member_reservations where member_no = new.member_no) loop
    new.member_no := nextval('members_member_no_seq');
  end loop;
  return new;
end $function$;

-- Grupos familiares internos (migración «familias»): cada carnet guarda en members.familia el id del carnet matriz
-- (el titular de 15 € de su familia). No cambia al pasar el carnet a otro móvil (claim_gift solo cambia owner_id),
-- así que el club sabe siempre qué carnets son de la misma familia aunque cada uno lo vea en su cuenta.
alter table members add column if not exists familia uuid references members(id) on delete set null;
create index if not exists members_familia_idx on members(familia);

-- Al dar de alta: la familia es la del titular de la cuenta que lo da de alta (o del que lo regala).
-- Si es el primer carnet de la cuenta, es su propia matriz.
create or replace function trg_members_familia() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.familia is null then
    select coalesce(m.familia, m.id) into new.familia from members m
     where m.owner_id = coalesce(new.gift_from, new.owner_id) and m.status <> 'baja'
     order by m.member_no limit 1;
    new.familia := coalesce(new.familia, new.id);
  end if;
  return new;
end $$;
drop trigger if exists members_familia on members;
create trigger members_familia before insert on members for each row execute function trg_members_familia();

-- Carnets que ya existen: misma cuenta (o mismo regalador) = misma familia; matriz = el de número más bajo sin baja.
update members m set familia = t.id
  from (select distinct on (k) coalesce(gift_from, owner_id) k, id from members
         where status <> 'baja' order by k, member_no) t
 where coalesce(m.gift_from, m.owner_id) = t.k and m.familia is null;
update members set familia = id where familia is null;

-- Vista interna para el panel / consultas: un grupo por fila.
create or replace view familias as
select f.id as matriz_id, f.member_no as matriz_no, f.first_name || ' ' || f.last_name as matriz,
       count(*) filter (where m.status = 'activo') as activos,
       string_agg(m.member_no::text || ' ' || m.first_name || ' ' || m.last_name || ' (' || m.status || ')', ', ' order by m.member_no) as carnets
  from members m join members f on f.id = m.familia
 group by f.id, f.member_no, f.first_name, f.last_name;
revoke all on familias from anon, authenticated;

-- Caso conocido (21/12/2026): Francisco (nº 48) pasó a su cuenta y es de la familia de Manuel (nº 47).
update members set familia = (select id from members where member_no = 47) where member_no = 48;

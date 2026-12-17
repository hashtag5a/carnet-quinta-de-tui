-- Convocatorias: los entrenadores eligen jugadores para el partido del fin de semana.
-- Acceso: módulo «convocatorias» en panel_permisos y equipos[] (ids de panel_docs equipos) que puede ver cada persona.
-- Interruptor general: panel_docs config/convocatorias {activo}. El administrador principal ve todo siempre.
-- conv_plantillas: jugadores con ficha de cada equipo en Futgal (los deja el bot futgal-plantillas los martes).
-- convocatorias: una por partido (id = id del partido en panel_docs: <sábado>_<equipo>).
-- conv_mis_equipos(): lo que ve el entrenador (equipos, próximo partido, plantilla, fondo del cartel de ese fin de semana).

alter table panel_permisos add column if not exists equipos text[] not null default '{}';
alter table panel_permisos add column if not exists telefono text;  -- para mandarle el enlace por WhatsApp

create table if not exists conv_plantillas (
  cod text primary key,
  nombre text,
  categoria text,
  equipo_id text,
  jugadores jsonb not null default '[]',
  updated_at timestamptz not null default now()
);
create table if not exists convocatorias (
  id text primary key,
  equipo_id text not null,
  fecha date,
  jugadores jsonb not null default '[]',
  estado text not null default 'borrador',
  futgal_at timestamptz,
  confirmada_at timestamptz,
  updated_by text,
  updated_at timestamptz not null default now()
);
-- Cuerpo técnico de la convocatoria: [{campo (select de Futgal), rol, valor, nombre, visible (sale en la imagen)}]
alter table convocatorias add column if not exists tecnicos jsonb;
alter table conv_plantillas enable row level security;
alter table convocatorias enable row level security;

create or replace function conv_activo() returns boolean language sql stable security definer set search_path to 'public' as
$$ select coalesce((select (data->>'activo')::boolean from panel_docs where col = 'config' and id = 'convocatorias'), false) $$;

create or replace function conv_puede(eid text) returns boolean language sql stable security definer set search_path to 'public' as
$$ select panel_super() or (conv_activo() and exists(select 1 from panel_permisos p where p.email = panel_email()
     and 'convocatorias' = any(p.modulos) and eid = any(p.equipos))) $$;

drop policy if exists conv_pl_select on conv_plantillas;
drop policy if exists conv_pl_write on conv_plantillas;
create policy conv_pl_select on conv_plantillas for select to authenticated using (conv_puede(equipo_id));
create policy conv_pl_write on conv_plantillas for all to authenticated using (panel_super()) with check (panel_super());
drop policy if exists conv_all on convocatorias;
create policy conv_all on convocatorias for all to authenticated using (conv_puede(equipo_id)) with check (conv_puede(equipo_id));

-- El administrador principal también ve el módulo; cada persona recibe sus equipos.
create or replace function panel_me() returns jsonb language sql stable security definer set search_path to 'public' as
$$ select jsonb_build_object('email', panel_email(), 'super', panel_super(),
  'nombre', (select nombre from panel_permisos where email = panel_email()),
  'equipos', coalesce((select to_jsonb(equipos) from panel_permisos where email = panel_email()), '[]'::jsonb),
  'convActivo', conv_activo(),
  'modulos', case when panel_super() then to_jsonb(array['programar','generar','correo','carnet','fichas','cuentas','permisos','convocatorias'])
                  else coalesce((select to_jsonb(modulos) from panel_permisos where email = panel_email()), '[]'::jsonb) end) $$;

-- Lo que necesita la pantalla del entrenador, en una sola llamada.
create or replace function conv_mis_equipos() returns jsonb language plpgsql stable security definer set search_path to 'public' as
$$
declare out jsonb := '[]'::jsonb; e record; pid text; pdata jsonb; wk date; fsel jsonb; fid text; fdoc jsonb; pab jsonb; conv jsonb; pl jsonb; dors jsonb; tecp jsonb;
begin
  if not (panel_super() or conv_activo()) then return jsonb_build_object('activo', false, 'equipos', '[]'::jsonb); end if;
  fsel := coalesce((select data from panel_docs where col = 'config' and id = 'fondo_finde'), '{}'::jsonb);
  for e in select d.id, d.data from panel_docs d where d.col = 'equipos' and conv_puede(d.id)
           order by coalesce(nullif(d.data->>'orden', '')::numeric, 0), d.data->>'categoria' loop
    select d.id, d.data into pid, pdata from panel_docs d where d.col = 'partidos' and d.data->>'equipoId' = e.id
      and (d.data->>'fecha') ~ '^\d{4}-\d\d-\d\d$' and (d.data->>'fecha')::date >= current_date
      order by d.data->>'fecha' limit 1;
    fdoc := null; pab := null; conv := null;
    if pid is not null then
      wk := (pdata->>'fecha')::date; wk := case when extract(dow from wk) = 0 then wk - 1 else wk + (6 - extract(dow from wk))::int end;
      fid := case when fsel ? wk::text then fsel->>wk::text else 'patrocinadores' end;
      if fid <> '' then select data into fdoc from panel_docs where col = 'fondos' and id = fid; end if;
      select data into pab from panel_docs where col = 'pabellones' and id = pdata->>'pabellonId';
      select to_jsonb(c) into conv from convocatorias c where c.id = pid;
    end if;
    -- Último dorsal de cada jugador en este equipo (por licencia o, si no hay, por nombre), para proponerlo.
    select coalesce(jsonb_object_agg(k, d), '{}'::jsonb) into dors from (
      select distinct on (k) k, d from (
        select coalesce(nullif(j->>'lic', ''), lower(j->>'nombre')) k, j->>'dorsal' d, c.fecha, c.updated_at
        from convocatorias c, jsonb_array_elements(c.jugadores) j
        where c.equipo_id = e.id and c.id is distinct from pid and coalesce(j->>'dorsal', '') <> '') x
      order by k, fecha desc nulls last, updated_at desc) y;
    select c.tecnicos into tecp from convocatorias c where c.equipo_id = e.id and c.id is distinct from pid and c.tecnicos is not null
      order by c.fecha desc nulls last, c.updated_at desc limit 1;
    select coalesce(jsonb_agg(j order by j->>'nombre'), '[]'::jsonb) into pl
      from conv_plantillas cp, jsonb_array_elements(cp.jugadores) j where cp.equipo_id = e.id;
    out := out || jsonb_build_object('id', e.id, 'nombre', e.data->>'nombre', 'categoria', e.data->>'categoria',
      'partidoId', pid, 'partido', pdata, 'pabellon', pab->>'nombre', 'fondo', fdoc, 'plantilla', pl, 'convocatoria', conv, 'dorsales', dors, 'tecnicosPrev', tecp);
  end loop;
  return jsonb_build_object('activo', conv_activo(), 'equipos', out,
    'club', (select coalesce(jsonb_agg(distinct jsonb_build_object('nombre', j->>'nombre', 'lic', j->>'lic', 'futgal', j->>'futgal', 'equipo', cp.categoria)), '[]'::jsonb)
             from conv_plantillas cp, jsonb_array_elements(cp.jugadores) j),
    'plantillasAt', (select max(updated_at) from conv_plantillas));
end $$;
revoke all on function conv_mis_equipos() from public, anon;
grant execute on function conv_mis_equipos() to authenticated;

-- Bot de plantillas: martes, después del calendario (15:30/16:30 UTC) y de los escudos (15:36/16:36 UTC).
select cron.schedule('futgal-plantillas', '45 15,16 * * 2',
  replace((select command from cron.job where jobname = 'futgal-escudos'), 'futgal-escudos', 'futgal-plantillas'));

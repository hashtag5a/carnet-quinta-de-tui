-- Gestión → Socios: lista «Pagados en Cluber sin alta» con botón de WhatsApp.
-- avisado_at: cuándo se le mandó el enlace por WhatsApp desde Gestión.
alter table public.cluber_pagos add column if not exists avisado_at timestamptz;

create or replace function public.admin_cluber_sin_alta()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not is_admin() then raise exception 'Solo administradores'; end if;
  return jsonb_build_object(
    'sync', (select data->>'at' from panel_docs where col = 'config' and id = 'cluber_campana'),
    'lista', coalesce((select jsonb_agg(jsonb_build_object(
        'order_id', p.order_id, 'kind', p.kind, 'qty', p.qty, 'used', p.used,
        'nombre', p.nombre, 'email', p.email, 'phone', p.phone, 'paid_at', p.paid_at, 'avisado_at', p.avisado_at,
        'cuenta', exists(select 1 from auth.users u where p.email is not null and lower(u.email) = lower(p.email)))
      order by p.paid_at desc) from cluber_pagos p where p.used < p.qty), '[]'::jsonb));
end $$;

create or replace function public.admin_cluber_avisado(p_order text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_admin() then raise exception 'Solo administradores'; end if;
  update cluber_pagos set avisado_at = now() where order_id = p_order;
end $$;

revoke all on function public.admin_cluber_sin_alta() from public, anon;
revoke all on function public.admin_cluber_avisado(text) from public, anon;
grant execute on function public.admin_cluber_sin_alta() to authenticated;
grant execute on function public.admin_cluber_avisado(text) to authenticated;

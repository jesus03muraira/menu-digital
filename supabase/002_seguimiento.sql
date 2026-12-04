-- ============================================================
--  002 — Seguimiento del pedido y avisos al cliente
-- ============================================================

alter table public.pedidos add column if not exists telefono text not null default '';
alter table public.pedidos add column if not exists token uuid not null default gen_random_uuid();
alter table public.pedidos add column if not exists actualizado timestamptz not null default now();

alter table public.pedidos drop constraint if exists pedidos_estatus_check;
alter table public.pedidos add constraint pedidos_estatus_check
  check (estatus in ('nuevo', 'preparando', 'listo', 'en_camino', 'entregado', 'cancelado'));
alter table public.pedidos drop constraint if exists pedidos_telefono_check;
alter table public.pedidos add constraint pedidos_telefono_check check (telefono ~ '^[0-9]{0,13}$');

-- Fecha de la última actualización de estatus
create or replace function public.marcar_actualizado() returns trigger
language plpgsql as $$
begin
  new.actualizado := now();
  return new;
end $$;
drop trigger if exists pedidos_actualizado on public.pedidos;
create trigger pedidos_actualizado before update on public.pedidos
  for each row execute function public.marcar_actualizado();

-- Crear pedido (ahora con teléfono y regresa el token de seguimiento)
drop function if exists public.crear_pedido(text, text, text, text, text, jsonb);
create or replace function public.crear_pedido(
  p_cliente text, p_telefono text, p_entrega text, p_direccion text, p_pago text, p_notas text, p_items jsonb
) returns json
language plpgsql security definer set search_path = public as $$
declare r public.pedidos;
begin
  insert into public.pedidos (cliente, telefono, entrega, direccion, pago, notas, items)
  values (trim(p_cliente), regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g'), p_entrega,
          coalesce(trim(p_direccion), ''), coalesce(p_pago, ''), coalesce(trim(p_notas), ''), p_items)
  returning * into r;
  return json_build_object('id', r.id, 'token', r.token, 'items', r.items, 'subtotal', r.subtotal, 'envio', r.envio, 'total', r.total);
end $$;
revoke all on function public.crear_pedido(text, text, text, text, text, text, jsonb) from public;
grant execute on function public.crear_pedido(text, text, text, text, text, text, jsonb) to anon, authenticated;

-- Estado público de UN pedido: solo con su número y su token secreto
create or replace function public.estado_pedido(p_id bigint, p_token uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', id, 'estatus', estatus, 'entrega', entrega, 'items', items,
    'subtotal', subtotal, 'envio', envio, 'total', total, 'creado', creado, 'actualizado', actualizado
  )
  from public.pedidos where id = p_id and token = p_token;
$$;
revoke all on function public.estado_pedido(bigint, uuid) from public;
grant execute on function public.estado_pedido(bigint, uuid) to anon, authenticated;

-- ============================================================
--  Menú digital — esquema de base de datos (Supabase / Postgres)
-- ============================================================

-- Configuración del negocio (una sola fila)
create table if not exists public.config (
  id int primary key default 1 check (id = 1),
  abierto boolean not null default true,
  costo_envio numeric(10,2) not null default 25,
  actualizado timestamptz not null default now()
);
insert into public.config (id) values (1) on conflict do nothing;

-- Productos del menú
create table if not exists public.productos (
  id text primary key,
  categoria text not null,
  nombre text not null,
  descripcion text not null default '',
  precio numeric(10,2) not null check (precio >= 0),
  agotado boolean not null default false,
  activo boolean not null default true,
  orden int not null default 0,
  img text not null default '',
  etiquetas text[] not null default '{}'
);

-- Pedidos
create table if not exists public.pedidos (
  id bigint generated always as identity primary key,
  creado timestamptz not null default now(),
  cliente text not null check (char_length(cliente) between 1 and 80),
  entrega text not null check (entrega in ('domicilio', 'recoger')),
  direccion text not null default '' check (char_length(direccion) <= 200),
  pago text not null default '' check (char_length(pago) <= 40),
  notas text not null default '' check (char_length(notas) <= 300),
  items jsonb not null,
  subtotal numeric(10,2) not null default 0,
  envio numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  estatus text not null default 'nuevo' check (estatus in ('nuevo', 'preparando', 'listo', 'entregado', 'cancelado'))
);
create index if not exists pedidos_creado_idx on public.pedidos (creado desc);

-- Los precios y totales los calcula la base de datos, no el navegador del cliente
create or replace function public.calcular_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  linea jsonb;
  p public.productos;
  cant int;
  detalle jsonb := '[]'::jsonb;
  suma numeric := 0;
begin
  if not (select abierto from public.config where id = 1) then
    raise exception 'El restaurante está cerrado';
  end if;
  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0 or jsonb_array_length(new.items) > 50 then
    raise exception 'Pedido vacío o inválido';
  end if;
  for linea in select * from jsonb_array_elements(new.items) loop
    select * into p from public.productos where id = linea->>'id' and activo and not agotado;
    if not found then raise exception 'Producto no disponible: %', linea->>'id'; end if;
    cant := greatest(1, least(50, coalesce((linea->>'cantidad')::int, 1)));
    detalle := detalle || jsonb_build_object('id', p.id, 'nombre', p.nombre, 'cantidad', cant, 'precio', p.precio);
    suma := suma + p.precio * cant;
  end loop;
  new.items := detalle;
  new.subtotal := suma;
  new.envio := case when new.entrega = 'domicilio' then (select costo_envio from public.config where id = 1) else 0 end;
  new.total := new.subtotal + new.envio;
  new.estatus := 'nuevo';
  new.creado := now();
  return new;
end $$;

drop trigger if exists pedidos_calcular on public.pedidos;
create trigger pedidos_calcular before insert on public.pedidos
  for each row execute function public.calcular_pedido();

-- Usuarios con acceso al panel (el dueño y su equipo)
create table if not exists public.duenos (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.duenos enable row level security;
create or replace function public.es_dueno() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.duenos where user_id = auth.uid());
$$;
grant execute on function public.es_dueno() to authenticated;
drop policy if exists "dueno se ve" on public.duenos;
create policy "dueno se ve" on public.duenos for select to authenticated using (user_id = auth.uid());

-- ---------- Seguridad (Row Level Security) ----------
alter table public.config enable row level security;
alter table public.productos enable row level security;
alter table public.pedidos enable row level security;

-- Público: ver el menú y la configuración
drop policy if exists "menu publico" on public.productos;
create policy "menu publico" on public.productos for select to anon, authenticated using (true);
drop policy if exists "config publica" on public.config;
create policy "config publica" on public.config for select to anon, authenticated using (true);

-- Público: solo puede CREAR pedidos, a través de esta función (no verlos ni cambiarlos)
create or replace function public.crear_pedido(
  p_cliente text, p_entrega text, p_direccion text, p_pago text, p_notas text, p_items jsonb
) returns json
language plpgsql security definer set search_path = public as $$
declare r public.pedidos;
begin
  insert into public.pedidos (cliente, entrega, direccion, pago, notas, items)
  values (trim(p_cliente), p_entrega, coalesce(trim(p_direccion), ''), coalesce(p_pago, ''), coalesce(trim(p_notas), ''), p_items)
  returning * into r;
  return json_build_object('id', r.id, 'items', r.items, 'subtotal', r.subtotal, 'envio', r.envio, 'total', r.total);
end $$;
revoke all on function public.crear_pedido(text, text, text, text, text, jsonb) from public;
grant execute on function public.crear_pedido(text, text, text, text, text, jsonb) to anon, authenticated;

-- Dueño (usuario registrado en public.duenos): ver y actualizar todo
drop policy if exists "dueno ve pedidos" on public.pedidos;
create policy "dueno ve pedidos" on public.pedidos for select to authenticated using (public.es_dueno());
drop policy if exists "dueno actualiza pedidos" on public.pedidos;
create policy "dueno actualiza pedidos" on public.pedidos for update to authenticated using (public.es_dueno()) with check (public.es_dueno());
drop policy if exists "dueno edita productos" on public.productos;
create policy "dueno edita productos" on public.productos for all to authenticated using (public.es_dueno()) with check (public.es_dueno());
drop policy if exists "dueno edita config" on public.config;
create policy "dueno edita config" on public.config for update to authenticated using (public.es_dueno()) with check (public.es_dueno());

grant select on public.productos, public.config to anon;
revoke select, insert, update, delete on public.pedidos from anon;
revoke insert, update, delete on public.productos, public.config from anon;
grant select, insert, update, delete on public.productos to authenticated;
grant select, update on public.config to authenticated;
grant select, insert, update on public.pedidos to authenticated;

-- ---------- Productos iniciales ----------
insert into public.productos (id, categoria, nombre, descripcion, precio, agotado, orden, etiquetas) values
  ('pastor', 'Tacos', 'Tacos al pastor', 'Orden de 3. Piña, cebolla y cilantro en tortilla de maíz.', 75, false, 1, '{cerdo}'),
  ('bistec', 'Tacos', 'Tacos de bistec', 'Orden de 3. Bistec a la plancha con salsa verde.', 80, false, 2, '{res,picante}'),
  ('suadero', 'Tacos', 'Tacos de suadero', 'Orden de 3. Suadero dorado, cebolla y cilantro.', 75, false, 3, '{res}'),
  ('campechanos', 'Tacos', 'Campechanos', 'Orden de 3. Bistec con chorizo y chicharrón.', 85, true, 4, '{res,cerdo}'),
  ('gringa-pastor', 'Gringas', 'Gringa de pastor', 'Tortilla de harina con queso gratinado y pastor.', 65, false, 5, '{cerdo,queso}'),
  ('gringa-bistec', 'Gringas', 'Gringa de bistec', 'Tortilla de harina con queso gratinado y bistec.', 70, false, 6, '{res,queso}'),
  ('papas', 'Extras', 'Papas a la francesa', 'Porción individual con sal de la casa.', 35, false, 7, '{vegetariano,"sin picante"}'),
  ('frijoles', 'Extras', 'Frijoles charros', 'Vaso de 300 ml.', 30, false, 8, '{"sin picante"}'),
  ('horchata', 'Bebidas', 'Agua de horchata', 'Vaso de 500 ml.', 30, false, 9, '{"sin picante"}'),
  ('jamaica', 'Bebidas', 'Agua de jamaica', 'Vaso de 500 ml.', 30, false, 10, '{"sin picante"}'),
  ('refresco', 'Bebidas', 'Refresco', 'Lata de 355 ml.', 28, false, 11, '{}')
on conflict (id) do nothing;

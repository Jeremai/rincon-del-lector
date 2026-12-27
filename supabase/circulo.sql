-- El Rincón del Lector: círculo de lectores
-- Pegar entero en Supabase > SQL Editor y pulsar Run, después de esquema.sql.
-- Sustituye a visitas.sql: da igual si aquel se ejecutó o no.
begin;

-- Cada persona tiene un código de lector. Quien lo recibe puede agregarla a su círculo.
create table if not exists privado.lectores (
  usuario uuid primary key references auth.users on delete cascade,
  codigo text not null unique
);
alter table privado.lectores enable row level security;

create table if not exists public.circulo (
  usuario uuid not null references auth.users on delete cascade,
  lector uuid not null references auth.users on delete cascade,
  desde timestamptz not null default now(),
  primary key (usuario, lector),
  check (usuario <> lector)
);
alter table public.circulo enable row level security;
revoke all on public.circulo from anon, authenticated;
grant select on public.circulo to authenticated;
drop policy if exists "mi circulo" on public.circulo;
create policy "mi circulo" on public.circulo for select to authenticated using (usuario = (select auth.uid()));

-- Los nombres solo los ve tu círculo
drop policy if exists "ver nombres" on public.perfiles;
create policy "ver nombres" on public.perfiles for select to authenticated using (
  id = (select auth.uid()) or id in (select c.lector from public.circulo c where c.usuario = (select auth.uid()))
);

create or replace function privado.codigo_nuevo() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b.x, i) % 31), 1), '' order by i)
  from (select uuid_send(gen_random_uuid()) as x) b, unnest(array[0,1,2,3,4,5,10,11]) i;
$$;

create or replace function public.mi_circulo() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare yo uuid := auth.uid();
begin
  if yo is null then raise exception 'hace falta una cuenta'; end if;
  insert into privado.lectores values (yo, privado.codigo_nuevo()) on conflict do nothing;
  return jsonb_build_object(
    'codigo', (select l.codigo from privado.lectores l where l.usuario = yo),
    'gente', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'nombre', p.nombre,
        'libros', (select count(*) from public.mis_libros m where m.usuario = p.id and m.tengo),
        'leyendo', (select coalesce(jsonb_agg(l.titulo), '[]') from public.mis_libros m join public.libros l on l.id = m.libro
                    where m.usuario = p.id and m.leyendo is not null and m.leyendo <> 'null'::jsonb)
      ) order by p.nombre), '[]')
      from public.circulo c join public.perfiles p on p.id = c.lector where c.usuario = yo));
end $$;

-- Al agregar a alguien, quedáis los dos en el círculo del otro
create or replace function public.agregar_lector(su_codigo text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare yo uuid := auth.uid(); otro uuid;
begin
  if yo is null then raise exception 'hace falta una cuenta'; end if;
  select l.usuario into otro from privado.lectores l
    where l.codigo = upper(regexp_replace(coalesce(su_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  if otro is null then raise exception 'codigo_lector_incorrecto'; end if;
  if otro = yo then raise exception 'codigo_lector_propio'; end if;
  insert into public.circulo (usuario, lector) values (yo, otro), (otro, yo) on conflict do nothing;
  return (select p.nombre from public.perfiles p where p.id = otro);
end $$;

create or replace function public.quitar_lector(persona uuid) returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.circulo where auth.uid() is not null
    and ((usuario = auth.uid() and lector = persona) or (usuario = persona and lector = auth.uid()));
$$;

create or replace function public.cambiar_codigo() returns text
language sql volatile security definer set search_path = '' as $$
  update privado.lectores set codigo = privado.codigo_nuevo() where usuario = auth.uid() returning codigo;
$$;

-- La habitación de alguien de tu círculo.
-- Nunca salen las notas, a quién presta los libros, su correo ni sus fotos.
create or replace function public.visitar(persona uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nombre', p.nombre,
    'ajustes', (select coalesce((select a.datos - 'fp' from public.ajustes a where a.usuario = p.id), '{}')),
    'estanterias', (select coalesce(jsonb_agg(to_jsonb(e) - 'usuario' - 'actualizado' order by e.posicion), '[]') from public.estanterias e where e.usuario = p.id),
    'mios', (select coalesce(jsonb_agg(jsonb_build_object('libro', m.libro, 'tengo', m.tengo, 'deseado', m.deseado, 'estanteria', m.estanteria,
        'conseguido', m.conseguido, 'lecturas', m.lecturas, 'leyendo', m.leyendo, 'valoracion', m.valoracion, 'edicion', m.edicion, 'cambios', m.cambios)), '[]')
      from public.mis_libros m where m.usuario = p.id),
    'libros', (select coalesce(jsonb_agg(to_jsonb(l) - 'creado_por' - 'creado'), '[]') from public.libros l
      where exists (select 1 from public.mis_libros m where m.usuario = p.id and m.libro = l.id))
  )
  from public.perfiles p
  where p.id = persona and exists (select 1 from public.circulo c where c.usuario = auth.uid() and c.lector = persona);
$$;

-- Fuera lo de las puertas
drop function if exists public.vecinos();
alter table public.perfiles drop column if exists visible;

revoke all on function public.mi_circulo(), public.agregar_lector(text), public.quitar_lector(uuid), public.cambiar_codigo(), public.visitar(uuid), privado.codigo_nuevo() from public, anon;
grant execute on function public.mi_circulo(), public.agregar_lector(text), public.quitar_lector(uuid), public.cambiar_codigo(), public.visitar(uuid) to authenticated;

commit;

select 'Listo: el círculo de lectores ya funciona' as resultado;

-- El Rincón del Lector: visitar la habitación de los demás
-- Pegar entero en Supabase > SQL Editor y pulsar Run, después de esquema.sql.
begin;

-- Cada persona decide si abre su puerta. Al principio está cerrada.
alter table public.perfiles add column if not exists visible boolean not null default false;
grant update (visible) on public.perfiles to authenticated;

-- Quién tiene la puerta abierta
create or replace function public.vecinos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'nombre', p.nombre,
    'libros', (select count(*) from public.mis_libros m where m.usuario = p.id and m.tengo),
    'leyendo', (select coalesce(jsonb_agg(l.titulo), '[]') from public.mis_libros m join public.libros l on l.id = m.libro
                where m.usuario = p.id and m.leyendo is not null and m.leyendo <> 'null'::jsonb)
  ) order by p.nombre), '[]')
  from public.perfiles p
  where auth.uid() is not null and p.visible and p.id <> auth.uid();
$$;

-- La habitación de una persona, solo si tiene la puerta abierta.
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
  where auth.uid() is not null and p.id = persona and p.visible;
$$;

revoke all on function public.vecinos(), public.visitar(uuid) from public, anon;
grant execute on function public.vecinos(), public.visitar(uuid) to authenticated;

commit;

select 'Listo: ya se pueden hacer visitas' as resultado;

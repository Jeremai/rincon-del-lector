-- El Rincón del Lector: base de datos
-- Pegar entero en Supabase > SQL Editor y pulsar Run, una sola vez.
begin;

create schema privado;
revoke all on schema privado from public, anon, authenticated;

-- Código de invitación: sin él nadie puede crear una cuenta
create table privado.invitacion (codigo text not null);
insert into privado.invitacion
  select upper(substr(md5(gen_random_uuid()::text), 1, 8));

-- Personas
create table public.perfiles (
  id uuid primary key references auth.users on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 40),
  creado timestamptz not null default now()
);

create function privado.comprobar_invitacion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from privado.invitacion i
    where upper(i.codigo) = upper(trim(coalesce(new.raw_user_meta_data ->> 'codigo', '')))
  ) then
    raise exception 'codigo_invitacion_incorrecto';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'codigo';
  return new;
end $$;

create function privado.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, nombre) values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'nombre'), 40), ''), 'Lector')
  );
  return new;
end $$;

create trigger rincon_invitacion before insert on auth.users
  for each row execute function privado.comprobar_invitacion();
create trigger rincon_perfil after insert on auth.users
  for each row execute function privado.crear_perfil();

-- Catálogo común: cada libro se guarda una vez y sirve para todos
create table public.libros (
  id uuid primary key default gen_random_uuid(),
  isbn text unique check (isbn ~ '^97[89][0-9]{10}$'),
  titulo text not null check (char_length(titulo) between 1 and 300),
  autor text not null default '' check (char_length(autor) <= 200),
  saga text not null default '' check (char_length(saga) <= 150),
  numero numeric(6,1),
  genero text not null default '' check (char_length(genero) <= 60),
  paginas integer check (paginas between 1 and 20000),
  anio integer check (anio between -3000 and 2200),
  sinopsis text not null default '' check (char_length(sinopsis) <= 6000),
  portada text check (portada ~ '^https://' and char_length(portada) <= 500),
  fuente text not null default 'manual' check (char_length(fuente) <= 40),
  creado_por uuid default auth.uid() references auth.users on delete set null,
  creado timestamptz not null default now()
);
create index libros_saga on public.libros (saga, numero) where saga <> '';

-- Lo de cada persona
create table public.estanterias (
  id uuid primary key default gen_random_uuid(),
  usuario uuid not null default auth.uid() references auth.users on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 60),
  ordenar_por text not null default 'saga' check (ordenar_por in ('saga','author','genre','title')),
  posicion integer not null default 0,
  orden jsonb not null default '{}',
  actualizado timestamptz not null default now(),
  unique (usuario, id)
);

create table public.mis_libros (
  usuario uuid not null default auth.uid() references auth.users on delete cascade,
  libro uuid not null references public.libros on delete cascade,
  tengo boolean not null default false,
  deseado boolean not null default false,
  estanteria uuid,
  conseguido text check (conseguido ~ '^[0-9]{4}-[0-9]{2}$'),
  lecturas text[] not null default '{}',
  leyendo jsonb,
  valoracion smallint not null default 0 check (valoracion between 0 and 5),
  notas text not null default '' check (char_length(notas) <= 10000),
  prestado_a text not null default '' check (char_length(prestado_a) <= 80),
  edicion text not null default 'col' check (edicion in ('col','mia')),
  foto text check (char_length(foto) <= 300),
  cambios jsonb not null default '{}',
  actualizado timestamptz not null default now(),
  primary key (usuario, libro),
  foreign key (usuario, estanteria) references public.estanterias (usuario, id)
    on delete set null (estanteria)
);
create index mis_libros_libro on public.mis_libros (libro);
create index mis_libros_estanteria on public.mis_libros (usuario, estanteria);

create table public.ajustes (
  usuario uuid primary key default auth.uid() references auth.users on delete cascade,
  datos jsonb not null default '{}' check (pg_column_size(datos) < 100000),
  actualizado timestamptz not null default now()
);

create function privado.marcar_fecha() returns trigger
language plpgsql set search_path = '' as $$
begin new.actualizado := now(); return new; end $$;
create trigger fecha before update on public.estanterias for each row execute function privado.marcar_fecha();
create trigger fecha before update on public.mis_libros  for each row execute function privado.marcar_fecha();
create trigger fecha before update on public.ajustes     for each row execute function privado.marcar_fecha();

-- Reglas de acceso: cada uno, lo suyo
alter table privado.invitacion enable row level security;
alter table public.perfiles    enable row level security;
alter table public.libros      enable row level security;
alter table public.estanterias enable row level security;
alter table public.mis_libros  enable row level security;
alter table public.ajustes     enable row level security;

create policy "ver nombres" on public.perfiles for select to authenticated using (true);
create policy "cambiar mi nombre" on public.perfiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "ver catalogo" on public.libros for select to authenticated using (true);
create policy "anadir al catalogo" on public.libros for insert to authenticated
  with check (creado_por = (select auth.uid()));
create policy "corregir los que anadi" on public.libros for update to authenticated
  using (creado_por = (select auth.uid())) with check (creado_por = (select auth.uid()));

create policy "mis estanterias" on public.estanterias for all to authenticated
  using (usuario = (select auth.uid())) with check (usuario = (select auth.uid()));
create policy "mis libros" on public.mis_libros for all to authenticated
  using (usuario = (select auth.uid())) with check (usuario = (select auth.uid()));
create policy "mis ajustes" on public.ajustes for all to authenticated
  using (usuario = (select auth.uid())) with check (usuario = (select auth.uid()));

revoke all on public.perfiles, public.libros, public.estanterias, public.mis_libros, public.ajustes from anon, authenticated;
grant usage on schema public to authenticated;
grant select, update (nombre) on public.perfiles to authenticated;
grant select, insert, update on public.libros to authenticated;
grant select, insert, update, delete on public.estanterias, public.mis_libros, public.ajustes to authenticated;

-- Borrar mi cuenta y todo lo mío
create function public.borrar_mi_cuenta() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke all on function public.borrar_mi_cuenta() from public, anon;
grant execute on function public.borrar_mi_cuenta() to authenticated;

-- Fotos de portadas y del cuadro: carpeta privada de cada persona
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('fotos', 'fotos', false, 1048576, array['image/jpeg','image/webp','image/png']);
create policy "rincon mis fotos" on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;

-- Al terminar, aquí abajo sale tu código de invitación
select codigo as "código de invitación" from privado.invitacion;

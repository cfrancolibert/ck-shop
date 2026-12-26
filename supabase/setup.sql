-- CK Miami Shop: base de datos, fotos y permisos.
-- Antes de ejecutar: crea los dos usuarios en Authentication > Users y desactiva los registros nuevos.
-- Todos los usuarios que existan al ejecutar este archivo quedan con acceso a la tienda.
-- Se puede ejecutar más de una vez sin perder datos.

create table if not exists public.miembros (email text primary key);
alter table public.miembros enable row level security;
revoke all on public.miembros from anon, authenticated;

create or replace function public.es_miembro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.email = lower(auth.jwt() ->> 'email'));
$$;
revoke execute on function public.es_miembro() from public, anon;
grant execute on function public.es_miembro() to authenticated;

create table if not exists public.docs (
  col text not null check (col in ('productos', 'ingresos', 'ventas', 'deudas', 'cuenta')),
  id text not null check (length(id) between 1 and 60),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (col, id)
);
alter table public.docs enable row level security;
revoke all on public.docs from anon;
grant select, insert, update, delete on public.docs to authenticated;
drop policy if exists "solo miembros" on public.docs;
create policy "solo miembros" on public.docs for all to authenticated
  using ((select public.es_miembro())) with check ((select public.es_miembro()));

-- Cambios en vivo entre los dos celulares.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'docs') then
    alter publication supabase_realtime add table public.docs;
  end if;
end $$;

-- Fotos: carpeta privada, solo JPG de hasta 5 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];
drop policy if exists "fotos solo miembros" on storage.objects;
create policy "fotos solo miembros" on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and (select public.es_miembro()))
  with check (bucket_id = 'fotos' and (select public.es_miembro()));

insert into public.miembros (email) select lower(email) from auth.users where email is not null on conflict do nothing;

-- Debe mostrar solo los correos de Christian y Kathy.
select email as "Correos con acceso a la tienda" from public.miembros order by 1;

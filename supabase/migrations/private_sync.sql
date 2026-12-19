-- Private sync: one person's library, shared only between their own devices.
-- RLS is on with no policies, so only the "sync" edge function (service role) can read or write.
create table public.sync_library(
  id uuid primary key default gen_random_uuid(),
  one boolean not null default true unique check(one),   -- one library only: strangers cannot open their own here
  code_sha256 text not null unique,
  rev bigint not null default 0,
  created_at timestamptz not null default now());
create table public.sync_books(
  lib uuid not null references public.sync_library on delete cascade,
  key text not null, rev bigint not null, data jsonb not null, file text, size bigint, cover text,
  primary key(lib,key));
create index on public.sync_books(lib,rev);
alter table public.sync_library enable row level security;
alter table public.sync_books enable row level security;
revoke all on public.sync_library,public.sync_books from anon,authenticated;
grant all on public.sync_library,public.sync_books to service_role;

-- Saves a book only if nobody changed it since the caller last saw it (p_expect). Locking the library row keeps revisions in order.
-- Returns {ok, drop}: drop is a stored file that is no longer needed.
create function public.sync_push(p_lib uuid,p_key text,p_expect bigint,p_data jsonb) returns jsonb language plpgsql set search_path='' as $$
declare r bigint; cur public.sync_books; gone boolean:=p_data ? 'removed';
begin
  select rev+1 into r from public.sync_library where id=p_lib for update;
  select * into cur from public.sync_books where lib=p_lib and key=p_key;
  if coalesce(cur.rev,0)<>p_expect then return '{"ok":false}'; end if;
  update public.sync_library set rev=r where id=p_lib;
  insert into public.sync_books(lib,key,rev,data) values(p_lib,p_key,r,p_data)
    on conflict(lib,key) do update set rev=r,data=p_data,
      file=case when gone then null else public.sync_books.file end,
      size=case when gone then null else public.sync_books.size end,
      cover=case when gone then null else public.sync_books.cover end;
  return jsonb_build_object('ok',true,'drop',case when gone then cur.file end);
end $$;

-- Attaches an uploaded file to a book that has none yet.
create function public.sync_file(p_lib uuid,p_key text,p_path text,p_size bigint,p_cover text) returns boolean language plpgsql set search_path='' as $$
declare r bigint;
begin
  select rev+1 into r from public.sync_library where id=p_lib for update;
  update public.sync_books set file=p_path,size=p_size,cover=p_cover,rev=r where lib=p_lib and key=p_key and file is null and not data ? 'removed';
  if not found then return false; end if;
  update public.sync_library set rev=r where id=p_lib;
  return true;
end $$;
revoke execute on function public.sync_push(uuid,text,bigint,jsonb),public.sync_file(uuid,text,text,bigint,text) from public,anon,authenticated;
grant execute on function public.sync_push(uuid,text,bigint,jsonb),public.sync_file(uuid,text,text,bigint,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit) values('sync','sync',false,52428800);

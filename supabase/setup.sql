-- Trip Companion: family sharing. Safe to run more than once.
-- It only adds things whose names start with tc_ and touches nothing else.
create table if not exists public.tc_families (
  id uuid primary key default gen_random_uuid(),
  code_hash bytea not null unique,
  rev bigint not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.tc_items (
  family_id uuid not null references public.tc_families(id) on delete cascade,
  id text not null,
  kind text not null,
  data jsonb not null,
  rev bigint not null,
  primary key (family_id, id)
);
create index if not exists tc_items_rev on public.tc_items (family_id, rev);

-- Nobody can read the tables directly. The two functions below need the family code.
alter table public.tc_families enable row level security;
alter table public.tc_items enable row level security;
revoke all on public.tc_families, public.tc_items from public, anon, authenticated;

create or replace function public.tc_create(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_code !~ '^[A-Z2-9]{20}$' then raise exception 'tc_bad_code'; end if;
  if (select count(*) from public.tc_families) >= 50 then raise exception 'tc_full'; end if;
  insert into public.tc_families (code_hash) values (sha256(convert_to(p_code, 'UTF8')));
end $$;

-- Sends this phone's changes and returns everything newer than p_since.
-- Changes merge field by field, so two people can edit one plan at once.
create or replace function public.tc_sync(p_code text, p_since bigint default 0, p_ops jsonb default '[]') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fam public.tc_families;
  op jsonb;
begin
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 500 or length(p_ops::text) > 2000000 then
    raise exception 'tc_too_big';
  end if;
  if jsonb_array_length(p_ops) > 0 then
    -- Updating the family row makes its members' changes queue up one after another.
    update public.tc_families f set rev = f.rev + 1
      where f.code_hash = sha256(convert_to(p_code, 'UTF8')) returning f.* into fam;
  else
    select f.* into fam from public.tc_families f where f.code_hash = sha256(convert_to(p_code, 'UTF8'));
  end if;
  if fam.id is null then raise exception 'tc_not_found'; end if;

  for op in select * from jsonb_array_elements(p_ops) loop
    if coalesce(op->>'id', '') !~ '^[A-Za-z0-9-]{1,64}$'
      or coalesce(op->>'kind', '') not in ('trip', 'plan', 'comment', 'person')
      or jsonb_typeof(op->'patch') is distinct from 'object'
      or length((op->'patch')::text) > 40000 then raise exception 'tc_bad_change'; end if;
    insert into public.tc_items as i (family_id, id, kind, data, rev)
      values (fam.id, op->>'id', op->>'kind', op->'patch', fam.rev)
      on conflict (family_id, id) do update set data = i.data || excluded.data, rev = excluded.rev;
  end loop;
  if jsonb_array_length(p_ops) > 0 and (select count(*) from public.tc_items i where i.family_id = fam.id) > 10000 then
    raise exception 'tc_full';
  end if;

  return jsonb_build_object('rev', fam.rev, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'data', i.data))
    from public.tc_items i where i.family_id = fam.id and i.rev > p_since), '[]'::jsonb));
end $$;

revoke all on function public.tc_create(text), public.tc_sync(text, bigint, jsonb) from public;
grant execute on function public.tc_create(text), public.tc_sync(text, bigint, jsonb) to anon, authenticated;

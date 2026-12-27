create table public.custom_packs (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check (char_length(trim(name)) between 1 and 100),
 cards jsonb not null default '[]'::jsonb check (jsonb_typeof(cards) = 'array' and jsonb_array_length(cards) <= 100),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index custom_packs_owner_idx on public.custom_packs(owner_id, created_at desc);
alter table public.custom_packs enable row level security;
revoke all on public.custom_packs from anon, authenticated;
grant select, insert, update, delete on public.custom_packs to authenticated;
create policy own_packs_select on public.custom_packs for select to authenticated using ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');
create policy own_packs_insert on public.custom_packs for insert to authenticated with check ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');
create policy own_packs_update on public.custom_packs for update to authenticated using ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true') with check ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');
create policy own_packs_delete on public.custom_packs for delete to authenticated using ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');

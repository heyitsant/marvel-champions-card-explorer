create table public.saved_decks (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check (char_length(name) between 1 and 100),
 note text not null default '' check (char_length(note) <= 4000),
 is_public boolean not null default false,
 deck jsonb not null check (jsonb_typeof(deck) = 'object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index saved_decks_owner_idx on public.saved_decks(owner_id, updated_at desc);
alter table public.saved_decks enable row level security;
revoke all on public.saved_decks from anon, authenticated;
grant select, insert, update, delete on public.saved_decks to authenticated;
create policy deck_read on public.saved_decks for select to authenticated using ((select auth.uid()) = owner_id or (is_public and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true'));
create policy deck_create on public.saved_decks for insert to authenticated with check ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');
create policy deck_update on public.saved_decks for update to authenticated using ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true') with check ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');
create policy deck_delete on public.saved_decks for delete to authenticated using ((select auth.uid()) = owner_id and coalesce((select auth.jwt()->>'is_anonymous'),'false') <> 'true');

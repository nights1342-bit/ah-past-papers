-- The table behind saving flashcards to an account. Run it once, in the Supabase dashboard: SQL Editor, New query, paste, Run.
-- It is safe to run again: every statement checks first. It does not touch any other table.
--
-- What it gives you
--   * one row per student, holding their flashcard progress and the cards they wrote;
--   * row rules, so a logged-in student can read, write and delete ONLY their own row, and a visitor who is not logged in can do nothing;
--   * a size limit that holds even if somebody skips the page and talks to the table directly;
--   * the row disappears when the login it belongs to is deleted (on delete cascade).
--
-- What was checked: tests/sql/check-flashcards-sql.sh runs this file twice on a local PostgreSQL 16 (with a stand-in for Supabase's
-- `auth` schema and its two roles) and tries each of the rules above. It has not been run on the real Supabase project by that check.

create table if not exists public.user_cards (
  user_id    uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  constraint user_cards_data_is_object check (jsonb_typeof(data) = 'object'),
  -- the page allows 1,000 cards of the student's own, 2,600 characters each at most; this is a backstop above that
  constraint user_cards_data_size check (octet_length(data::text) <= 4000000)
);

alter table public.user_cards enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_cards' and policyname = 'own cards: read') then
    create policy "own cards: read"   on public.user_cards for select to authenticated using ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_cards' and policyname = 'own cards: add') then
    create policy "own cards: add"    on public.user_cards for insert to authenticated with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_cards' and policyname = 'own cards: change') then
    create policy "own cards: change" on public.user_cards for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_cards' and policyname = 'own cards: delete') then
    create policy "own cards: delete" on public.user_cards for delete to authenticated using ((select auth.uid()) = user_id);
  end if;
end $$;

-- Supabase gives every new table in `public` ALL permissions by default (including TRUNCATE, which row rules do not cover), so everything
-- is taken away first and the four things the page does are granted back.
revoke all on public.user_cards from anon, authenticated, public;
grant select, insert, update, delete on public.user_cards to authenticated;

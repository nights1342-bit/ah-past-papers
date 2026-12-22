#!/usr/bin/env bash
# Runs supabase/flashcards.sql on a throwaway local PostgreSQL (16 or newer) and checks the rules it sets up. It uses a small stand-in for
# Supabase's `auth` schema, NOT the real Supabase.
#
#   bash tests/sql/check-flashcards-sql.sh
#
# Needs the PostgreSQL server programs (initdb, pg_ctl, psql). When run as root it runs the server as the `postgres` user.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
bin="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
[ -n "$bin" ] || { echo "PostgreSQL server programs not found (looked in /usr/lib/postgresql/*/bin)"; exit 2; }
work="$(mktemp -d)"
port=54331
run_as() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$work"
cleanup() { run_as "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

run_as "$bin/initdb" -D "$work/data" -A trust -U postgres >/dev/null
run_as "$bin/pg_ctl" -D "$work/data" -o "-p $port -k $work -c listen_addresses=''" -l "$work/log" -w start >/dev/null
q() { psql -h "$work" -p $port -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X "$@"; }

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
q <<SQL
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
grant usage on schema auth, public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated; -- what Supabase does
insert into auth.users values ('$A'), ('$B');
SQL
q -f "$here/supabase/flashcards.sql"
q -f "$here/supabase/flashcards.sql" # a second run changes nothing

pass=0; fail=0
# check "name" <expect: ok|error:<text>|<exact output>> <user or anon> "sql"
check() {
  local name="$1" expect="$2" who="$3" sql="$4" out rc good=1
  local setup="set role authenticated; set request.jwt.claim.sub = '$who';"
  [ "$who" = anon ] && setup="set role anon;"
  out="$(q -tA <<<"$setup $sql" 2>&1)" && rc=0 || rc=$?
  case "$expect" in
    ok)      [ $rc -eq 0 ] || good=0 ;;
    error:*) { [ $rc -ne 0 ] && grep -qiF "${expect#error:}" <<<"$out"; } || good=0 ;;
    *)       { [ $rc -eq 0 ] && [ "$(tail -1 <<<"$out")" = "$expect" ]; } || good=0 ;;
  esac
  if [ $good = 1 ]; then pass=$((pass+1)); echo "ok   $name"; else fail=$((fail+1)); echo "FAIL $name: expected '$expect', got rc=$rc: ${out:0:300}"; fi
}
save() { echo "insert into public.user_cards (user_id, data) values ('$1', '$2') on conflict (user_id) do update set data = excluded.data, updated_at = now();"; }

check "a student saves their cards" ok $A "$(save $A '{"v":1,"cards":{},"own":{}}')"
check "saving again replaces the row" ok $A "$(save $A '{"v":2}')"
check "and reads it back" 2 $A "select data->>'v' from public.user_cards;"
check "another student sees nothing" 0 $B "select count(*) from public.user_cards;"
check "another student cannot write a row in that name" error:"row-level security" $B "$(save $A '{}')"
check "another student cannot change the row" 0 $B "with u as (update public.user_cards set data = '{}' returning 1) select count(*) from u;"
check "another student cannot delete the row" 0 $B "with d as (delete from public.user_cards returning 1) select count(*) from d;"
check "a student cannot hand their row to somebody else" error:"row-level security" $A "update public.user_cards set user_id = '$B';"
check "a visitor cannot read" error:"permission denied" anon "select * from public.user_cards;"
check "a visitor cannot write" error:"permission denied" anon "$(save $A '{}')"
check "a student cannot empty the table" error:"permission denied" $A "truncate public.user_cards;"
check "something that is not an object is refused" error:user_cards_data_is_object $A "$(save $A '[]')"
check "3 MB of cards fits" ok $A "insert into public.user_cards (user_id, data) values ('$A', jsonb_build_object('x', repeat('a', 3000000))) on conflict (user_id) do update set data = excluded.data;"
check "5 MB is refused" error:user_cards_data_size $A "update public.user_cards set data = jsonb_build_object('x', repeat('a', 5000000));"
q -c "delete from auth.users where id = '$A';"
[ "$(q -tA -c 'select count(*) from public.user_cards;')" = 0 ] && { pass=$((pass+1)); echo "ok   deleting the login deletes the row"; } || { fail=$((fail+1)); echo "FAIL the row outlived its login"; }

echo
echo "$pass checks passed, $fail failed"
[ "$fail" -eq 0 ]

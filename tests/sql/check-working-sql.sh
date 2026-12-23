#!/usr/bin/env bash
# Runs supabase/working.sql on a throwaway local PostgreSQL (16 or newer) and checks the rules it sets up. It uses a small stand-in for
# Supabase's `auth` schema, NOT the real Supabase.
#
#   bash tests/sql/check-working-sql.sh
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

q <<'SQL'
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b'), ('00000000-0000-0000-0000-00000000000c');
SQL
q -f "$here/supabase/working.sql"; q -f "$here/supabase/working.sql" 2>/dev/null

A=00000000-0000-0000-0000-00000000000a
B=00000000-0000-0000-0000-00000000000b
C=00000000-0000-0000-0000-00000000000c
pass=0; fail=0
# check "name" <ok | error:<text> | exact last line> <user or anon> "sql"
check() {
  local name="$1" expect="$2" who="$3" sql="$4" out rc good=0
  local setup="set role authenticated; set request.jwt.claim.sub = '$who';"
  [ "$who" = anon ] && setup="set role anon;"
  out="$(q -tA -c "$setup $sql" 2>&1)" && rc=0 || rc=$?
  case "$expect" in
    ok) [ $rc -eq 0 ] && good=1 ;;
    error:*) [ $rc -ne 0 ] && grep -qiF "${expect#error:}" <<<"$out" && good=1 ;;
    *) [ $rc -eq 0 ] && [ "$(tail -1 <<<"$out")" = "$expect" ] && good=1 ;;
  esac
  if [ $good = 1 ]; then pass=$((pass+1)); echo "ok   $name"; else fail=$((fail+1)); echo "FAIL $name: expected '$expect', got rc=$rc: $out"; fi
}
check "a student can add a row" ok $A "insert into public.user_work (user_id, item, body) values ('$A', 'maths-2025-p2__3', 'x');"
check "saving over the revision last seen works" 2 $A "update public.user_work set body = 'y', rev = 2 where user_id = '$A' and item = 'maths-2025-p2__3' and rev = 1 returning rev;"
check "saving over an old revision changes nothing" 0 $A "with u as (update public.user_work set body = 'z', rev = 2 where item = 'maths-2025-p2__3' and rev = 1 returning 1) select count(*) from u;"
check "adding the same item twice is refused" "error:duplicate key" $A "insert into public.user_work (user_id, item, body) values ('$A', 'maths-2025-p2__3', 'x');"
check "another student sees nothing" 0 $B "select count(*) from public.user_work;"
check "another student cannot change it" 0 $B "with u as (update public.user_work set body = 'hacked' returning 1) select count(*) from u;"
check "another student cannot delete it" 0 $B "with d as (delete from public.user_work returning 1) select count(*) from d;"
check "a row for somebody else is refused" "error:row-level security" $B "insert into public.user_work (user_id, item, body) values ('$A', 'home', 'x');"
check "a visitor cannot read" "error:permission denied" anon "select count(*) from public.user_work;"
check "a visitor cannot add" "error:permission denied" anon "insert into public.user_work (user_id, item) values ('$A', 'home');"
check "nobody can empty the table" "error:permission denied" $A "truncate public.user_work;"
check "a row over 4 MB is refused" "error:user_work_body_size" $B "insert into public.user_work (user_id, item, body) values ('$B', 'big', repeat('x', 4000001));"
check "60 MB fits" ok $B "insert into public.user_work (user_id, item, body) select '$B', 'n' || i, repeat('x', 4000000) from generate_series(1, 15) i;"
check "and one byte more does not" "error:storage limit" $B "insert into public.user_work (user_id, item, body) values ('$B', 'more', 'x');"
check "5,000 rows fit" ok $C "insert into public.user_work (user_id, item) select '$C', 'n' || i from generate_series(1, 5000) i;"
check "and one more does not" "error:storage limit" $C "insert into public.user_work (user_id, item) values ('$C', 'more');"
check "a full account can still change its rows" ok $C "update public.user_work set body = 'x', rev = 2 where item = 'n1';"
q -c "delete from auth.users where id = '$A';"
left="$(q -tA -c "select count(*) from public.user_work where user_id = '$A'")"
if [ "$left" = 0 ]; then pass=$((pass+1)); echo "ok   deleting the login deletes its rows"; else fail=$((fail+1)); echo "FAIL rows left after the login was deleted: $left"; fi
echo; echo "$pass passed, $fail failed"; [ $fail = 0 ]

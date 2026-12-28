-- SquadPlay: players, friends and leaderboards for a Supabase (Postgres) project.
-- Run the whole file once in the SQL editor. It can be run again: nothing is lost.
-- The website only calls the kg_ functions below. The tables themselves are closed to everybody.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists kg_players (id uuid primary key default gen_random_uuid(), name text not null, key text not null unique, pass text not null, rescue text not null, made timestamptz not null default now(), seen timestamptz not null default now(), game text, room text);
alter table kg_players add column if not exists face smallint not null default 1;
-- the 8-digit number that friends use to find each other, and the Google login that belongs to the player
alter table kg_players add column if not exists uid integer;
alter table kg_players add column if not exists google uuid;
create unique index if not exists kg_players_uid on kg_players (uid);
create unique index if not exists kg_players_google on kg_players (google);
create or replace function kg_uid() returns integer language plpgsql volatile security definer set search_path = public as $$
declare n integer; begin loop n := 10000000 + floor(random() * 90000000)::integer; exit when not exists (select 1 from kg_players p where p.uid = n); end loop; return n; end $$;
do $$ declare q uuid; begin for q in select id from kg_players where uid is null loop update kg_players set uid = kg_uid() where id = q; end loop; end $$;
alter table kg_players alter column uid set default kg_uid();
alter table kg_players alter column uid set not null;
create table if not exists kg_tokens (hash text primary key, player uuid not null references kg_players on delete cascade, used timestamptz not null default now());
create table if not exists kg_tries (key text not null, at timestamptz not null default now());
create table if not exists kg_friends (a uuid not null references kg_players on delete cascade, b uuid not null references kg_players on delete cascade, primary key (a, b));
create table if not exists kg_asks (a uuid not null references kg_players on delete cascade, b uuid not null references kg_players on delete cascade, at timestamptz not null default now(), primary key (a, b));
create table if not exists kg_scores (game text not null, player uuid not null references kg_players on delete cascade, v bigint not null, at timestamptz not null default now(), primary key (game, player));
create index if not exists kg_scores_top on kg_scores (game, v desc, at);
create index if not exists kg_tries_key on kg_tries (key, at);
create index if not exists kg_tokens_player on kg_tokens (player);
create index if not exists kg_friends_b on kg_friends (b);
create index if not exists kg_asks_b on kg_asks (b);
alter table kg_players enable row level security;
alter table kg_tokens enable row level security;
alter table kg_tries enable row level security;
alter table kg_friends enable row level security;
alter table kg_asks enable row level security;
alter table kg_scores enable row level security;
revoke all on kg_players, kg_tokens, kg_tries, kg_friends, kg_asks, kg_scores from public, anon, authenticated;

create table if not exists kg_msgs (id bigint generated always as identity primary key, a uuid not null references kg_players on delete cascade, b uuid not null references kg_players on delete cascade, text text not null default '', game text, room text, at timestamptz not null default now(), seen boolean not null default false);
create table if not exists kg_reports (id bigint generated always as identity primary key, who uuid references kg_players on delete set null, name text not null, text text not null, place text not null, at timestamptz not null default now());
create index if not exists kg_msgs_pair on kg_msgs (a, b, id);
create index if not exists kg_msgs_new on kg_msgs (b, a) where not seen;
create index if not exists kg_reports_who on kg_reports (who);
alter table kg_msgs enable row level security;
alter table kg_reports enable row level security;
revoke all on kg_msgs, kg_reports from public, anon, authenticated;

-- helpers, not callable from outside
create or replace function kg_hash(t text) returns text language sql immutable set search_path = public, extensions as $$ select encode(digest(coalesce(t, ''), 'sha256'), 'hex') $$;
create or replace function kg_err(t text) returns jsonb language sql immutable set search_path = public as $$ select jsonb_build_object('error', t) $$;
create or replace function kg_who(t text) returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare p uuid; begin
  update kg_tokens set used = now() where hash = kg_hash(t) and used > now() - interval '180 days' returning player into p; return p;
end $$;
create or replace function kg_ip() returns text language plpgsql stable set search_path = public as $$
declare h json; begin h := current_setting('request.headers', true)::json; return 'ip:' || coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), '?'); exception when others then return 'ip:?'; end $$;
-- true when something was tried too often lately; otherwise notes this try
create or replace function kg_much(k text, most int, span interval) returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from kg_tries where at < now() - interval '1 day';
  if (select count(*) from kg_tries where key = k and at > now() - span) >= most then return true; end if;
  insert into kg_tries (key) values (k); return false;
end $$;
create or replace function kg_enter(p uuid) returns text language plpgsql security definer set search_path = public, extensions as $$
declare t text := encode(gen_random_bytes(24), 'hex'); begin
  insert into kg_tokens (hash, player) values (kg_hash(t), p);
  delete from kg_tokens where player = p and hash not in (select hash from kg_tokens where player = p order by used desc limit 8); return t;
end $$;

create or replace function kg_join(name text, pass text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare n text := btrim(coalesce(name, '')); p uuid; code text; begin
  if n !~ '^[[:alnum:]_]{3,12}$' then return kg_err('The name needs 3 to 12 letters or numbers, without spaces.'); end if;
  if length(coalesce(pass, '')) < 6 or length(pass) > 60 then return kg_err('The password needs 6 letters or more.'); end if;
  if exists (select 1 from kg_players where key = lower(n)) then return kg_err('This name is taken. Try another one.'); end if;
  if kg_much('join ' || kg_ip(), 20, interval '1 hour') then return kg_err('Too many new accounts from here. Try again in an hour.'); end if;
  code := upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10));
  insert into kg_players (name, key, pass, rescue) values (n, lower(n), crypt(pass, gen_salt('bf', 9)), kg_hash(code)) on conflict (key) do nothing returning id into p;
  if p is null then return kg_err('This name is taken. Try another one.'); end if;
  return jsonb_build_object('token', kg_enter(p), 'name', n, 'rescue', code, 'uid', (select q.uid from kg_players q where q.id = p));
end $$;
create or replace function kg_login(name text, pass text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare k text := lower(btrim(coalesce(name, ''))); r kg_players; begin
  if (select count(*) from kg_tries where key = 'pass ' || k and at > now() - interval '10 minutes') >= 8 or (select count(*) from kg_tries where key = 'pass ' || kg_ip() and at > now() - interval '10 minutes') >= 60 then return kg_err('Too many wrong passwords. Wait 10 minutes.'); end if;
  select * into r from kg_players where key = k;
  if r.pass = '-' then return kg_err('This account logs in with Google.'); end if;
  if r.id is null or r.pass <> crypt(left(coalesce(pass, ''), 60), r.pass) then perform kg_much('pass ' || k, 1000, interval '1 day'); perform kg_much('pass ' || kg_ip(), 1000, interval '1 day'); return kg_err('Wrong name or password.'); end if;
  return jsonb_build_object('token', kg_enter(r.id), 'name', r.name, 'uid', r.uid);
end $$;
-- Called with the login that Supabase made after Google. Knows the player already, or asks for a player name first. With a token, Google is added to that account.
create or replace function kg_google(name text default null, token text default null) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare g uuid := auth.uid(); n text := btrim(coalesce(kg_google.name, '')); r kg_players; p uuid; begin
  if g is null or coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') <> 'google' then return kg_err('Google did not log you in. Try again.'); end if;
  select * into r from kg_players q where q.google = g;
  if token is not null then
    p := kg_who(token); if p is null then return kg_err('login'); end if;
    if r.id is not null and r.id <> p then return kg_err('That Google account already belongs to another player.'); end if;
    update kg_players q set google = g where q.id = p; return '{"linked": true}';
  end if;
  if r.id is not null then return jsonb_build_object('token', kg_enter(r.id), 'name', r.name, 'uid', r.uid); end if;
  if n = '' then return '{"new": true}'; end if;
  if n !~ '^[[:alnum:]_]{3,12}$' then return kg_err('The name needs 3 to 12 letters or numbers, without spaces.'); end if;
  if kg_much('google ' || g, 20, interval '1 hour') then return kg_err('Too many tries. Wait an hour.'); end if;
  insert into kg_players (name, key, pass, rescue, google) values (n, lower(n), '-', kg_hash(encode(gen_random_bytes(24), 'hex')), g) on conflict do nothing returning * into r;
  if r.id is null then return kg_err('This name is taken. Try another one.'); end if;
  return jsonb_build_object('token', kg_enter(r.id), 'name', r.name, 'uid', r.uid, 'fresh', true);
end $$;
create or replace function kg_reset(name text, code text, pass text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare k text := lower(btrim(coalesce(name, ''))); r kg_players; fresh text; begin
  if length(coalesce(pass, '')) < 6 or length(pass) > 60 then return kg_err('The password needs 6 letters or more.'); end if;
  if kg_much('reset ' || k, 6, interval '1 hour') or kg_much('reset ' || kg_ip(), 20, interval '1 hour') then return kg_err('Too many tries. Wait an hour.'); end if;
  select * into r from kg_players where key = k; if r.id is null or r.rescue <> kg_hash(upper(btrim(coalesce(code, '')))) then return kg_err('That name and code do not belong together.'); end if;
  fresh := upper(substr(encode(gen_random_bytes(8), 'hex'), 1, 10)); update kg_players p set pass = crypt(kg_reset.pass, gen_salt('bf', 9)), rescue = kg_hash(fresh) where p.id = r.id; delete from kg_tokens where player = r.id;
  return jsonb_build_object('token', kg_enter(r.id), 'name', r.name, 'rescue', fresh, 'uid', r.uid);
end $$;
create or replace function kg_logout(token text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin update kg_players set room = null, seen = now() - interval '1 hour' where id = kg_who(token); delete from kg_tokens where hash = kg_hash(token); return '{}'; end $$;
create or replace function kg_remove(token text, pass text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r kg_players; begin
  select * into r from kg_players where id = kg_who(token); if r.id is null then return kg_err('login'); end if;
  if kg_much('pass ' || r.key, 8, interval '10 minutes') then return kg_err('Too many tries. Wait 10 minutes.'); end if;
  if r.pass <> '-' and r.pass <> crypt(left(coalesce(pass, ''), 60), r.pass) then return kg_err('Wrong password.'); end if; delete from auth.users u where u.id = r.google; delete from kg_players where id = r.id; return '{}';
end $$;

-- The one call the site makes now and then: here I am, these are my scores; who is around?
create or replace function kg_sync(token text, scores jsonb default '{}', game text default null, room text default null) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); s record; top bigint; begin
  if me is null then return kg_err('login'); end if;
  update kg_players p set seen = now(), game = left(kg_sync.game, 12), room = case when kg_sync.room ~ '^[A-Z0-9]{5}$' then kg_sync.room end where p.id = me;
  if jsonb_typeof(scores) = 'object' then
    for s in select e.key, e.value from jsonb_each(scores) e limit 20 loop
      top := case s.key when 'car' then 1000000 when 'tdm' then 1000000 when 'hide' then 100000 when 'headball' then 100000 when 'ludo' then 100000 when 'chess' then 100000 when 'lastcard' then 100000 when 'dragon' then 10000 when 'diamond' then 1000000 when 'snake' then 100000 when 'g2048' then 4000000 when 'memory' then 1000 when 'xo' then 100000 when 'bricks' then 10000000 end;
      if top is null or jsonb_typeof(s.value) <> 'number' or (s.value #>> '{}')::numeric not between 1 and top then continue; end if;
      insert into kg_scores as k (game, player, v) values (s.key, me, floor((s.value #>> '{}')::numeric)) on conflict on constraint kg_scores_pkey do update set v = excluded.v, at = now() where excluded.v > k.v;
    end loop;
  end if;
  return jsonb_build_object('uid', (select p.uid from kg_players p where p.id = me), 'google', (select p.google is not null from kg_players p where p.id = me), 'nopass', (select p.pass = '-' from kg_players p where p.id = me),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'uid', p.uid, 'face', p.face, 'on', p.seen > now() - interval '110 seconds', 'game', case when p.seen > now() - interval '110 seconds' then p.game end, 'room', case when p.seen > now() - interval '110 seconds' then p.room end, 'new', (select count(*) from kg_msgs m where m.a = p.id and m.b = me and not m.seen)) order by p.seen > now() - interval '110 seconds' desc, p.key) from kg_friends f join kg_players p on p.id = f.b where f.a = me), '[]'),
    'calls', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', p.name, 'face', p.face, 'game', m.game, 'room', m.room) order by m.id) from kg_msgs m join kg_players p on p.id = m.a where m.b = me and not m.seen and m.room is not null and m.at > now() - interval '10 minutes'), '[]'),
    'asks', coalesce((select jsonb_agg(p.name order by k.at) from kg_asks k join kg_players p on p.id = k.a where k.b = me), '[]'),
    'sent', coalesce((select jsonb_agg(p.name order by k.at) from kg_asks k join kg_players p on p.id = k.b where k.a = me), '[]'));
end $$;
-- a friend is added by the 8-digit UID
create or replace function kg_ask(token text, name text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); you uuid; who text; begin
  if me is null then return kg_err('login'); end if; if kg_much('ask ' || me, 30, interval '1 hour') then return kg_err('That is a lot of requests. Wait a while.'); end if;
  if btrim(coalesce(kg_ask.name, '')) !~ '^[0-9]{8}$' then return kg_err('A UID has 8 digits.'); end if; select p.id, p.name into you, who from kg_players p where p.uid = btrim(kg_ask.name)::integer; if you is null then return kg_err('Nobody has that UID.'); end if; if you = me then return kg_err('That is you.'); end if;
  if exists (select 1 from kg_friends where a = me and b = you) then return kg_err('You are friends already.'); end if;
  if (select count(*) from kg_friends where a = me) >= 100 then return kg_err('Your friend list is full.'); end if;
  if exists (select 1 from kg_asks where a = you and b = me) then delete from kg_asks where a = you and b = me; insert into kg_friends values (me, you), (you, me) on conflict do nothing; return jsonb_build_object('done', true, 'name', who); end if;
  insert into kg_asks (a, b) values (me, you) on conflict do nothing; return jsonb_build_object('name', who);
end $$;
create or replace function kg_answer(token text, name text, yes boolean) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); you uuid; begin
  if me is null then return kg_err('login'); end if; select id into you from kg_players where key = lower(btrim(coalesce(kg_answer.name, '')));
  delete from kg_asks where a = you and b = me; if not found then return kg_err('That request is gone.'); end if; if yes then insert into kg_friends values (me, you), (you, me) on conflict do nothing; end if; return '{}';
end $$;
create or replace function kg_unfriend(token text, name text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); you uuid; begin
  if me is null then return kg_err('login'); end if; select id into you from kg_players where key = lower(btrim(coalesce(kg_unfriend.name, ''))); delete from kg_friends where (a = me and b = you) or (a = you and b = me); delete from kg_asks where a = me and b = you; delete from kg_msgs m where (m.a = me and m.b = you) or (m.a = you and m.b = me); return '{}';
end $$;
create or replace function kg_board(game text, token text default null, friends boolean default false) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); begin
  return (with all1 as (select s.player, p.name, p.face, s.v, rank() over (order by s.v desc) n, s.at from kg_scores s join kg_players p on p.id = s.player where s.game = kg_board.game and (not friends or s.player = me or s.player in (select b from kg_friends where a = me)))
    select jsonb_build_object('top', coalesce((select jsonb_agg(jsonb_build_object('n', t.n, 'name', t.name, 'face', t.face, 'v', t.v, 'me', t.player = me) order by t.n, t.at) from (select * from all1 order by n, at limit 50) t), '[]'), 'mine', (select jsonb_build_object('n', n, 'v', v) from all1 where player = me)));
end $$;
-- a message or a room invitation, between friends only; kept for 30 days
create or replace function kg_say(token text, name text, text text default '', game text default null, room text default null) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); you uuid; t text := left(btrim(regexp_replace(coalesce(kg_say.text, ''), '[[:cntrl:]]', ' ', 'g')), 300); r text := case when kg_say.room ~ '^[A-Z0-9]{5}$' then kg_say.room end; g text := case when kg_say.game in ('tdm', 'cubes', 'hide', 'headball', 'ludo', 'chess', 'lastcard') then kg_say.game end; begin
  if me is null then return kg_err('login'); end if; select p.id into you from kg_players p where p.key = lower(btrim(coalesce(kg_say.name, '')));
  if you is null or not exists (select 1 from kg_friends f where f.a = me and f.b = you) then return kg_err('You are not friends.'); end if;
  if r is null or g is null then r := null; g := null; end if; if t = '' and r is null then return kg_err('Write something first.'); end if;
  if kg_much('say ' || me, 30, interval '1 minute') then return kg_err('That is fast. Wait a moment.'); end if;
  delete from kg_msgs m where m.at < now() - interval '30 days'; insert into kg_msgs (a, b, text, game, room) values (me, you, t, g, r); return '{}';
end $$;
create or replace function kg_chat(token text, name text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); you uuid; begin
  if me is null then return kg_err('login'); end if; select p.id into you from kg_players p where p.key = lower(btrim(coalesce(kg_chat.name, '')));
  if you is null or not exists (select 1 from kg_friends f where f.a = me and f.b = you) then return kg_err('You are not friends.'); end if;
  update kg_msgs m set seen = true where m.a = you and m.b = me and not m.seen;
  return jsonb_build_object('list', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'me', q.a = me, 's', q.text, 'game', q.game, 'room', q.room, 'ago', floor(extract(epoch from now() - q.at))) order by q.id) from (select * from kg_msgs m where (m.a = me and m.b = you) or (m.a = you and m.b = me) order by m.id desc limit 60) q), '[]'));
end $$;
create or replace function kg_report(token text, name text, text text, place text) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); begin
  if kg_much('report ' || kg_ip(), 20, interval '1 hour') then return kg_err('That is a lot of reports. Try again later.'); end if;
  insert into kg_reports (who, name, text, place) values (me, left(coalesce(kg_report.name, ''), 12), left(coalesce(kg_report.text, ''), 300), left(coalesce(kg_report.place, ''), 20)); return '{}';
end $$;
-- one of the drawn pictures, 1 to 12
create or replace function kg_face(token text, face int) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := kg_who(token); begin
  if me is null then return kg_err('login'); end if; if kg_face.face is null or kg_face.face not between 1 and 12 then return kg_err('No such picture.'); end if; update kg_players p set face = kg_face.face where p.id = me; return '{}';
end $$;

revoke all on function kg_hash(text), kg_err(text), kg_who(text), kg_ip(), kg_much(text, int, interval), kg_enter(uuid), kg_uid() from public, anon, authenticated;
revoke all on function kg_google(text, text) from public, anon;
grant execute on function kg_google(text, text) to authenticated;
revoke all on function kg_join(text, text), kg_login(text, text), kg_reset(text, text, text), kg_logout(text), kg_remove(text, text), kg_sync(text, jsonb, text, text), kg_ask(text, text), kg_answer(text, text, boolean), kg_unfriend(text, text), kg_board(text, text, boolean), kg_face(text, int), kg_say(text, text, text, text, text), kg_chat(text, text), kg_report(text, text, text, text) from public;
grant execute on function kg_join(text, text), kg_login(text, text), kg_reset(text, text, text), kg_logout(text), kg_remove(text, text), kg_sync(text, jsonb, text, text), kg_ask(text, text), kg_answer(text, text, boolean), kg_unfriend(text, text), kg_board(text, text, boolean), kg_face(text, int), kg_say(text, text, text, text, text), kg_chat(text, text), kg_report(text, text, text, text) to anon, authenticated;

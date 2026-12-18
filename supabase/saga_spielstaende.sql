-- Saga der Schildmaid: ein Spielstand für Handy, iPad und Laptop (Version 5, 17.12.2026).
-- Liegt in Tobis Supabase-Projekt „Finanzdienste's Project“ (EU), angelegt als Migration
-- „saga_spielstaende“. Diese Datei ist nur die Abschrift; das Spiel lädt sie nicht.
--
-- Zugang nur über den Geräte-Code (12 Zeichen aus ABCDEFGHJKLMNPQRSTUVWXYZ23456789,
-- ca. 60 Bit). Gespeichert wird nur die SHA-256 von 'saga:' || Code.
-- Regel: (gen, rang) gewinnt – gen = Beginn der Saga (neu begonnene Saga ersetzt die alte),
-- rang = vollendet, Kapitel, Aufgabe, Ruhm, Spielzeit (siehe rang() in js/sync.js).
-- Die Tabelle ist ohne Richtlinien gesperrt; anon darf nur die zwei Funktionen aufrufen.
--
-- Seit dem 18.12.2026 (Version 7) hängt an der Tabelle der Trigger saga_nutzung aus Tobis
-- Übersicht „Meine Apps“ (Repo Finanzdienste/Apps, tools/apps-uebersicht.sql): je Spielstand
-- und zwei Minuten Uhrzeit, Spielzeit, Kapitel und Aufgabe in saga_nutzung. Er fängt jeden
-- eigenen Fehler ab; am Speichern ändert er nichts. Im Spiel steht das unter „Auf allen
-- Geräten spielen“.

create table if not exists public.saga_spielstaende (
  code_hash bytea primary key,
  daten jsonb not null,
  gen bigint not null default 0,
  rang bigint not null default 0,
  alt jsonb,            -- Spielstand vor der letzten neu begonnenen Saga (zum Zurückholen von Hand)
  fassung int,
  erstellt timestamptz not null default now(),
  geaendert timestamptz not null default now()
);
alter table public.saga_spielstaende enable row level security;
revoke all on table public.saga_spielstaende from anon, authenticated, public;

create or replace function public.saga_laden(p_code text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.saga_spielstaende;
begin
  if p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{12}$' then
    raise exception 'ungueltiger Code' using errcode = '22023';
  end if;
  select * into r from public.saga_spielstaende where code_hash = sha256(convert_to('saga:' || p_code, 'UTF8'));
  if not found then return null; end if;
  return jsonb_build_object('daten', r.daten, 'gen', r.gen, 'rang', r.rang, 'geaendert', r.geaendert);
end; $$;

create or replace function public.saga_speichern(p_code text, p_daten jsonb, p_gen bigint, p_rang bigint, p_fassung int default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare h bytea; r public.saga_spielstaende; n int;
begin
  if p_code is null or p_code !~ '^[A-HJ-NP-Z2-9]{12}$' then
    raise exception 'ungueltiger Code' using errcode = '22023';
  end if;
  if p_daten is null or jsonb_typeof(p_daten) <> 'object' or octet_length(p_daten::text) > 32768 then
    raise exception 'ungueltiger Spielstand' using errcode = '22023';
  end if;
  if p_gen is null or p_rang is null or p_gen < 0 or p_rang < 0 then
    raise exception 'ungueltiger Rang' using errcode = '22023';
  end if;
  h := sha256(convert_to('saga:' || p_code, 'UTF8'));
  select * into r from public.saga_spielstaende where code_hash = h for update;
  if not found then
    select count(*) into n from public.saga_spielstaende;   -- Schutz gegen Zumüllen
    if n >= 2000 then raise exception 'zu viele Spielstaende' using errcode = '53400'; end if;
    insert into public.saga_spielstaende (code_hash, daten, gen, rang, fassung)
    values (h, p_daten, p_gen, p_rang, p_fassung) on conflict (code_hash) do nothing;
    if found then return jsonb_build_object('angenommen', true, 'gen', p_gen, 'rang', p_rang); end if;
    select * into r from public.saga_spielstaende where code_hash = h for update;
  end if;
  if (p_gen, p_rang) >= (r.gen, r.rang) then
    update public.saga_spielstaende
       set daten = p_daten, gen = p_gen, rang = p_rang, fassung = p_fassung, geaendert = now(),
           alt = case when p_gen <> r.gen then r.daten else r.alt end
     where code_hash = h;
    return jsonb_build_object('angenommen', true, 'gen', p_gen, 'rang', p_rang);
  end if;
  return jsonb_build_object('angenommen', false, 'daten', r.daten, 'gen', r.gen, 'rang', r.rang, 'geaendert', r.geaendert);
end; $$;

revoke all on function public.saga_laden(text) from public;
revoke all on function public.saga_speichern(text, jsonb, bigint, bigint, int) from public;
grant execute on function public.saga_laden(text) to anon;
grant execute on function public.saga_speichern(text, jsonb, bigint, bigint, int) to anon;

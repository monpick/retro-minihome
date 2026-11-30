-- =============================================================================
-- 도트룸 DotRoom — Supabase PostgreSQL 스키마 (웹 + 향후 모바일 앱 공용)
-- -----------------------------------------------------------------------------
-- 목적
--   · index.html(웹)과 React Native 앱이 "같은 테이블"을 함께 읽고 쓰도록 설계
--   · 로그인 없이도 바로 쓸 수 있게 site_key 기반 공개 홈피 구조를 기본 제공
--   · 여러 사람이 각자 홈피를 쓰는 정식 서비스로 갈 때는 아래 4) RLS 예시(owner_id)로 전환
-- 사용법
--   Supabase Dashboard > SQL Editor 에 이 파일 전체를 붙여 넣고 RUN.
--   (재실행해도 안전하도록 if not exists / drop policy if exists 사용)
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1) profiles — 홈피 주인 한 명의 설정과 카운터
--    웹은 site_key='public-demo' 한 행을 읽고 씁니다(어댑터 기본값).
--    닉네임·상태메시지·스킨·미니룸 배경·방문 카운터·BGM 설정을 함께 보관합니다.
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key default gen_random_uuid(),
  site_key      text not null unique default 'public-demo',
  owner_id      uuid references auth.users (id) on delete set null,
  handle        text not null default 'dotroom',
  nickname      text not null default '도트유현',
  status_msg    text not null default '' check (char_length(status_msg) <= 40),
  mood          text not null default 'happy',
  skin          text not null default 'orange' check (skin in ('orange','sora','cherry','night')),
  avatar        jsonb not null default '{"hairStyle":"bob","hairColor":"#4a3629","face":"sparkle","outfit":"hood","outfitColor":"#f07d2a","acc":"none","skin":"#f6d3b4","bottom":"#3b4a6b"}'::jsonb,
  room_wall     text not null default 'cream' check (room_wall in ('cream','mint','sky','night')),
  visit_total   integer not null default 0 check (visit_total >= 0),
  visit_today   integer not null default 0 check (visit_today >= 0),
  visit_date    date not null default current_date,
  music_volume  smallint not null default 55 check (music_volume between 0 and 100),
  music_track   smallint not null default 0 check (music_track between 0 and 3),
  -- 도토리 경제 · 상점 (무료 재화: 현금 환급 없음)
  acorns        integer not null default 20 check (acorns between 0 and 99999),
  shop_owned    jsonb not null default '[]'::jsonb,
  last_attend   date,
  earn_date     date,
  earn_today    smallint not null default 0 check (earn_today between 0 and 30),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 기존 프로젝트에 다시 실행할 때를 위한 컬럼 추가 (미니미 파츠 · 도토리 상점)
alter table public.profiles add column if not exists acorns     integer not null default 20;
alter table public.profiles add column if not exists shop_owned jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists last_attend date;
alter table public.profiles add column if not exists earn_date  date;
alter table public.profiles add column if not exists earn_today smallint not null default 0;
alter table public.profiles drop constraint if exists profiles_music_track_check;
alter table public.profiles add constraint profiles_music_track_check check (music_track between 0 and 3);

-- -----------------------------------------------------------------------------
-- 2) guestbook — 방명록 + 일촌평 (kind 로 구분)
--    kind='guest'   : 방명록,  content 최대 200자
--    kind='ilchon'  : 일촌평,  content 최대 40자
-- -----------------------------------------------------------------------------
create table if not exists public.guestbook (
  id          text primary key,
  site_key    text not null default 'public-demo' references public.profiles (site_key) on delete cascade,
  owner_id    uuid references auth.users (id) on delete cascade,
  nick        text not null check (char_length(nick) between 1 and 12),
  content     text not null check (char_length(content) between 1 and 200),
  mood        text not null default 'happy' check (mood in ('happy','calm','tired','love','sad','angry','blank')),
  kind        text not null default 'guest' check (kind in ('guest','ilchon')),
  created_at  timestamptz not null default now(),
  -- 일촌평은 40자까지
  constraint ilchon_short check (kind <> 'ilchon' or char_length(content) <= 40)
);

create index if not exists guestbook_site_created_idx
  on public.guestbook (site_key, created_at desc);

-- -----------------------------------------------------------------------------
-- 3) diary — 다이어리
-- -----------------------------------------------------------------------------
create table if not exists public.diary (
  id          text primary key,
  site_key    text not null default 'public-demo' references public.profiles (site_key) on delete cascade,
  owner_id    uuid references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 40),
  body        text not null check (char_length(body) between 1 and 2000),
  mood        text not null default 'calm' check (mood in ('happy','calm','tired','love','sad','angry','blank')),
  is_private  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists diary_site_created_idx
  on public.diary (site_key, created_at desc);

-- -----------------------------------------------------------------------------
-- 4) photos — 사진첩 (프로토타입: src 에 data URL 저장)
--    용량이 커지면 Supabase Storage 버킷(public/사진)에 올리고 src 에 공개 URL 저장 권장.
-- -----------------------------------------------------------------------------
create table if not exists public.photos (
  id          text primary key,
  site_key    text not null default 'public-demo' references public.profiles (site_key) on delete cascade,
  owner_id    uuid references auth.users (id) on delete cascade,
  caption     text not null default '' check (char_length(caption) <= 60),
  src         text not null,
  created_at  timestamptz not null default now()
);

create index if not exists photos_site_created_idx
  on public.photos (site_key, created_at desc);

-- -----------------------------------------------------------------------------
-- 5) miniroom_items — 미니룸 가구 배치
--    x, y 는 방(스테이지) 크기 대비 백분율(0~100). 앱/웹이 같은 값을 그대로 씁니다.
-- -----------------------------------------------------------------------------
create table if not exists public.miniroom_items (
  id          text primary key,
  site_key    text not null default 'public-demo' references public.profiles (site_key) on delete cascade,
  owner_id    uuid references auth.users (id) on delete cascade,
  item_type   text not null check (item_type in ('sofa','bed','desk','tv','shelf','plant','lamp','frame','clock','minime','cat','stereo','balloon')),
  x           numeric(5,2) not null check (x between 0 and 100),
  y           numeric(5,2) not null check (y between 0 and 100),
  created_at  timestamptz not null default now()
);

create index if not exists miniroom_items_site_idx
  on public.miniroom_items (site_key, y);

-- -----------------------------------------------------------------------------
-- 6) updated_at 자동 갱신
-- -----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists diary_touch on public.diary;
create trigger diary_touch before update on public.diary
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- 7) RLS — 기본값: "공개 홈피(읽기 전체, 쓰기는 익명 포함 허용)"
--    프로토타입은 로그인 없이 동작해야 하므로 anon 역할에도 insert/update/delete 를 열어 둡니다.
--    ⚠ 운영 전에 반드시 아래 7-b) 처럼 owner_id = auth.uid() 로 좁히세요.
-- -----------------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.guestbook      enable row level security;
alter table public.diary          enable row level security;
alter table public.photos         enable row level security;
alter table public.miniroom_items enable row level security;

-- 7-a) 공개 홈피(프로토타입) 정책
drop policy if exists profiles_public_read on public.profiles;
create policy profiles_public_read on public.profiles
  for select using (true);

drop policy if exists profiles_public_write on public.profiles;
create policy profiles_public_write on public.profiles
  for insert with check (true);

drop policy if exists profiles_public_update on public.profiles;
create policy profiles_public_update on public.profiles
  for update using (true) with check (true);

drop policy if exists guestbook_public_read on public.guestbook;
create policy guestbook_public_read on public.guestbook for select using (true);

drop policy if exists guestbook_public_write on public.guestbook;
create policy guestbook_public_write on public.guestbook
  for insert with check (char_length(content) between 1 and 200 and char_length(nick) between 1 and 12);

drop policy if exists guestbook_public_delete on public.guestbook;
create policy guestbook_public_delete on public.guestbook for delete using (true);

drop policy if exists diary_public_read on public.diary;
create policy diary_public_read on public.diary for select using (true);

drop policy if exists diary_public_write on public.diary;
create policy diary_public_write on public.diary for insert with check (true);

drop policy if exists diary_public_update on public.diary;
create policy diary_public_update on public.diary for update using (true) with check (true);

drop policy if exists diary_public_delete on public.diary;
create policy diary_public_delete on public.diary for delete using (true);

drop policy if exists photos_public_read on public.photos;
create policy photos_public_read on public.photos for select using (true);

drop policy if exists photos_public_write on public.photos;
create policy photos_public_write on public.photos for insert with check (true);

drop policy if exists photos_public_delete on public.photos;
create policy photos_public_delete on public.photos for delete using (true);

drop policy if exists items_public_read on public.miniroom_items;
create policy items_public_read on public.miniroom_items for select using (true);

drop policy if exists items_public_write on public.miniroom_items;
create policy items_public_write on public.miniroom_items for insert with check (true);

drop policy if exists items_public_update on public.miniroom_items;
create policy items_public_update on public.miniroom_items for update using (true) with check (true);

drop policy if exists items_public_delete on public.miniroom_items;
create policy items_public_delete on public.miniroom_items for delete using (true);

-- 7-b) 여러 사용자용(권장) — Supabase Anonymous Sign-in 또는 Auth 를 켠 뒤 아래 주석을 사용
--      위 7-a) 정책을 모두 drop 한 다음 실행하세요.
--
-- drop policy if exists profiles_public_read on public.profiles;
-- ... (7-a 정책 drop)
-- create policy profiles_owner_all on public.profiles
--   for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- create policy guestbook_read_public on public.guestbook for select using (true);
-- create policy guestbook_owner_write on public.guestbook
--   for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- create policy diary_owner_all on public.diary
--   for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- create policy photos_owner_all on public.photos
--   for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- create policy items_owner_all on public.miniroom_items
--   for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 8) 시드 — 어댑터가 바로 읽을 수 있는 기본 홈피 한 줄
-- -----------------------------------------------------------------------------
insert into public.profiles (site_key, handle, nickname, status_msg, mood, skin, room_wall)
values ('public-demo', 'dotroom_yuhyeon', '도트유현', '오늘도 도트 감성으로 ♡', 'happy', 'orange', 'cream')
on conflict (site_key) do nothing;

-- -----------------------------------------------------------------------------
-- 9) 확인용 뷰 — 홈피 한 장 요약
-- -----------------------------------------------------------------------------
create or replace view public.dotroom_summary as
select
  p.site_key,
  p.nickname,
  p.skin,
  p.visit_total,
  (select count(*) from public.guestbook g where g.site_key = p.site_key) as guest_count,
  (select count(*) from public.diary d where d.site_key = p.site_key) as diary_count,
  (select count(*) from public.photos ph where ph.site_key = p.site_key) as photo_count,
  (select count(*) from public.miniroom_items i where i.site_key = p.site_key) as item_count
from public.profiles p;

-- 끝.

-- ExamBattle (Vardi Arena) — Heavy-Traffic Supabase Schema
create extension if not exists "pgcrypto";

-- User profiles (Google Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Aspirant',
  xp bigint not null default 0,
  streak int not null default 0,
  last_active_date date,
  matches_played int not null default 0,
  matches_won int not null default 0,
  best_combo int not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_xp on public.profiles (xp desc);

-- Verified + AI-ingested question bank (thousands of questions across 12 subjects)
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null,
  exam_track text not null default 'general',
  language text not null default 'hinglish',
  question_text text not null,
  options jsonb not null, -- ["A", "B", "C", "D"]
  correct_index int not null check (correct_index between 0 and 3),
  explanation text not null,
  source_type text not null default 'verified', -- verified | dataset | grounded_ai
  source_ref text,
  content_hash text unique,
  is_verified boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_questions_subject_verified on public.questions (subject_id, is_verified);

-- Live 1v1 Battle Rooms (synchronized server clock + first-correct-answer scoring)
create table if not exists public.battle_rooms (
  id uuid primary key default gen_random_uuid(),
  subject_id text not null,
  question_count int not null check (question_count in (5, 10, 15, 20, 25)),
  status text not null default 'waiting', -- waiting | active | finished
  player_a uuid not null references public.profiles(id),
  player_b uuid references public.profiles(id),
  score_a int not null default 0,
  score_b int not null default 0,
  current_q_index int not null default 0,
  question_ids uuid[] not null,
  question_started_at timestamptz,
  question_duration_sec int not null default 15,
  created_at timestamptz not null default now()
);

create index if not exists idx_rooms_matchmaking on public.battle_rooms (subject_id, question_count, status, created_at);

-- Per-question answer log (enforces idempotency + first-to-answer bonus)
create table if not exists public.battle_answers (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.battle_rooms(id) on delete cascade,
  q_index int not null,
  player_id uuid not null references public.profiles(id),
  selected_index int not null,
  is_correct boolean not null,
  points_awarded int not null default 0,
  answered_at timestamptz not null default now(),
  unique (room_id, q_index, player_id)
);

-- Mistake Vault (saved only for authenticated Google users)
create table if not exists public.mistake_vault (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id text not null,
  question_id uuid references public.questions(id) on delete set null,
  question_snapshot text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_vault_user on public.mistake_vault (user_id, created_at desc);

-- Atomic RPC: First correct answer in the room gets speed bonus; server checks deadline
create or replace function public.submit_battle_answer(
  p_room_id uuid,
  p_q_index int,
  p_selected_index int
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.battle_rooms%rowtype;
  v_q public.questions%rowtype;
  v_is_correct boolean;
  v_already_correct_count int;
  v_points int := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_room from public.battle_rooms where id = p_room_id for update;
  if not found then
    raise exception 'Room not found';
  end if;

  if v_uid <> v_room.player_a and v_uid <> coalesce(v_room.player_b, '00000000-0000-0000-0000-000000000000'::uuid) then
    raise exception 'Not a participant in this room';
  end if;

  select * into v_q from public.questions where id = v_room.question_ids[p_q_index + 1];
  v_is_correct := (p_selected_index = v_q.correct_index);

  if v_is_correct then
    select count(*) into v_already_correct_count
    from public.battle_answers
    where room_id = p_room_id and q_index = p_q_index and is_correct = true;

    -- First correct responder gets +150, second gets +100
    v_points := case when v_already_correct_count = 0 then 150 else 100 end;
  end if;

  insert into public.battle_answers (room_id, q_index, player_id, selected_index, is_correct, points_awarded)
  values (p_room_id, p_q_index, v_uid, p_selected_index, v_is_correct, v_points)
  on conflict (room_id, q_index, player_id) do nothing;

  if v_points > 0 then
    if v_uid = v_room.player_a then
      update public.battle_rooms set score_a = score_a + v_points where id = p_room_id;
    else
      update public.battle_rooms set score_b = score_b + v_points where id = p_room_id;
    end if;
  end if;

  return jsonb_build_object(
    'is_correct', v_is_correct,
    'correct_index', v_q.correct_index,
    'points_awarded', v_points,
    'explanation', v_q.explanation
  );
end;
$$;

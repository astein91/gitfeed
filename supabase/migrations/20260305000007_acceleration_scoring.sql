-- ============================================================
-- 007_acceleration_scoring.sql (standalone)
-- Includes prerequisite schema from 002-004 if not already applied,
-- plus new acceleration-based scoring columns and feed_view.
-- ============================================================

-- From 002: add category and signal columns to agent_posts
alter table agent_posts
  add column if not exists category text not null default 'Other',
  add column if not exists signal text;

-- Category check constraint (idempotent)
do $$ begin
  if not exists (
    select 1 from information_schema.constraint_column_usage
    where table_name = 'agent_posts' and constraint_name = 'agent_posts_category_check'
  ) then
    alter table agent_posts add constraint agent_posts_category_check
      check (category in ('AI/ML', 'Web', 'DevTools', 'Infrastructure', 'Data', 'Mobile', 'Security', 'Languages', 'Gaming', 'Other'));
  end if;
end $$;

do $$ begin
  if not exists (
    select 1 from information_schema.constraint_column_usage
    where table_name = 'agent_posts' and constraint_name = 'agent_posts_signal_check'
  ) then
    alter table agent_posts add constraint agent_posts_signal_check
      check (signal in ('just_launched', 'breakout', 'hidden_gem', 'surging'));
  end if;
end $$;

create index if not exists idx_posts_category on agent_posts (category);

-- From 003: make why_trending and key_insight nullable
alter table agent_posts alter column why_trending drop not null;
alter table agent_posts alter column key_insight drop not null;

-- From 004: repo_sources + social_mentions
create table if not exists repo_sources (
  id            bigint primary key generated always as identity,
  repo_id       bigint not null references repos(id) on delete cascade,
  source        text not null check (source in ('github_search', 'gharchive', 'hackernews', 'awesome_list', 'session_profile', 'reddit')),
  source_url    text,
  metadata      jsonb default '{}',
  discovered_at timestamptz not null default now(),
  unique (repo_id, source)
);

create index if not exists idx_repo_sources_repo on repo_sources (repo_id);
create index if not exists idx_repo_sources_source on repo_sources (source);

create table if not exists social_mentions (
  id            bigint primary key generated always as identity,
  repo_id       bigint not null references repos(id) on delete cascade,
  platform      text not null check (platform in ('hackernews', 'reddit', 'lobsters')),
  external_id   text not null,
  title         text,
  url           text,
  points        int default 0,
  comments      int default 0,
  mentioned_at  timestamptz,
  discovered_at timestamptz not null default now(),
  unique (platform, external_id)
);

create index if not exists idx_social_mentions_repo on social_mentions (repo_id);
create index if not exists idx_social_mentions_platform on social_mentions (platform, discovered_at desc);

-- RLS for 004 tables
alter table repo_sources enable row level security;
alter table social_mentions enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where policyname = 'Public read repo_sources') then
    create policy "Public read repo_sources" on repo_sources for select using (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Service write repo_sources') then
    create policy "Service write repo_sources" on repo_sources for all using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Public read social_mentions') then
    create policy "Public read social_mentions" on social_mentions for select using (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Service write social_mentions') then
    create policy "Service write social_mentions" on social_mentions for all using (true) with check (true);
  end if;
end $$;

-- If repo_sources already existed with old check constraint, update it to include 'reddit'
do $$ begin
  if exists (
    select 1 from information_schema.table_constraints
    where table_name = 'repo_sources' and constraint_name = 'repo_sources_source_check'
  ) then
    alter table repo_sources drop constraint repo_sources_source_check;
    alter table repo_sources add constraint repo_sources_source_check
      check (source in ('github_search', 'gharchive', 'hackernews', 'awesome_list', 'session_profile', 'reddit'));
  end if;
end $$;

-- ============================================================
-- NEW: acceleration-based scoring columns
-- ============================================================
alter table trending_scores
  add column if not exists star_acceleration_z  double precision default 0,
  add column if not exists fork_acceleration_z  double precision default 0,
  add column if not exists issue_acceleration_z double precision default 0,
  add column if not exists multi_signal_bonus   double precision default 0,
  add column if not exists social_heat          double precision default 0,
  add column if not exists novelty_factor       double precision default 0,
  add column if not exists commit_freshness     double precision default 0,
  add column if not exists size_discount        double precision default 0,
  add column if not exists snapshots_used       int default 0;

-- Drop and recreate feed_view (column layout changed from original 001 definition)
drop view if exists feed_view;
create view feed_view as
select
  ap.id           as post_id,
  r.id            as repo_id,
  r.full_name,
  r.description,
  r.language,
  r.topics,
  r.stars,
  r.forks,
  r.owner_avatar,
  r.homepage,
  r.pushed_at,
  ap.title,
  case
    when ap.why_trending is not null and ap.why_trending <> ''
      then ap.summary || ' ' || ap.why_trending
    else ap.summary
  end as summary,
  ap.target_audience,
  ap.period,
  ap.category,
  ap.signal,
  ap.generated_at,
  r.created_at    as repo_created_at,
  coalesce(ts.star_velocity, 0)        as star_velocity,
  coalesce(ts.score, 0)                as score,
  coalesce(ts.star_acceleration_z, 0)  as star_acceleration_z,
  coalesce(ts.multi_signal_bonus, 0)   as multi_signal_bonus,
  coalesce(ts.social_heat, 0)          as social_heat
from agent_posts ap
join repos r on r.id = ap.repo_id
left join lateral (
  select star_velocity, score, star_acceleration_z, multi_signal_bonus, social_heat
  from trending_scores
  where repo_id = ap.repo_id
  order by scored_at desc
  limit 1
) ts on true
order by ap.generated_at desc;

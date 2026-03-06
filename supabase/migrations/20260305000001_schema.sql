-- GitFeed MVP Schema

-- 1. Repos — canonical record per GitHub repo
create table repos (
  id            bigint primary key generated always as identity,
  github_id     bigint unique not null,
  full_name     text unique not null,
  description   text,
  language      text,
  topics        text[] default '{}',
  stars         int not null default 0,
  forks         int not null default 0,
  open_issues   int not null default 0,
  created_at    timestamptz not null,
  pushed_at     timestamptz,
  homepage      text,
  owner_avatar  text not null,
  first_seen_at timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index idx_repos_language on repos (language);
create index idx_repos_stars on repos (stars desc);

-- 2. Repo Snapshots — point-in-time stats for velocity computation
create table repo_snapshots (
  id          bigint primary key generated always as identity,
  repo_id     bigint not null references repos(id) on delete cascade,
  stars       int not null,
  forks       int not null,
  open_issues int not null,
  captured_at timestamptz not null default now()
);

create index idx_snapshots_repo_captured on repo_snapshots (repo_id, captured_at desc);

-- 3. Trending Scores — computed ranking per repo per period
create table trending_scores (
  id            bigint primary key generated always as identity,
  repo_id       bigint not null references repos(id) on delete cascade,
  period        text not null check (period in ('daily', 'weekly', 'monthly')),
  score         double precision not null default 0,
  star_velocity double precision not null default 0,
  fork_velocity double precision not null default 0,
  scored_at     timestamptz not null default now(),
  unique (repo_id, period, scored_at)
);

create index idx_scores_period_score on trending_scores (period, score desc);

-- 4. Pipeline Runs — observability
create table pipeline_runs (
  id              bigint primary key generated always as identity,
  started_at      timestamptz not null default now(),
  finished_at     timestamptz,
  status          text not null default 'running' check (status in ('running', 'completed', 'failed')),
  repos_fetched   int not null default 0,
  repos_scored    int not null default 0,
  posts_generated int not null default 0,
  error           text
);

-- 5. Agent Posts — LLM-generated content
create table agent_posts (
  id              bigint primary key generated always as identity,
  repo_id         bigint not null references repos(id) on delete cascade,
  title           text not null,
  summary         text not null,
  why_trending    text not null,
  target_audience text not null,
  diagram         text,
  key_insight     text not null,
  period          text not null check (period in ('daily', 'weekly', 'monthly')),
  generated_at    timestamptz not null default now(),
  model_used      text not null,
  pipeline_run_id bigint references pipeline_runs(id)
);

create index idx_posts_generated on agent_posts (generated_at desc);
create index idx_posts_repo on agent_posts (repo_id);

-- 6. Feed View — joins posts + repos + scores for efficient feed queries
create or replace view feed_view as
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
  ap.summary,
  ap.why_trending,
  ap.target_audience,
  ap.diagram,
  ap.key_insight,
  ap.period,
  ap.generated_at,
  coalesce(ts.star_velocity, 0) as star_velocity,
  coalesce(ts.score, 0)         as score
from agent_posts ap
join repos r on r.id = ap.repo_id
left join lateral (
  select star_velocity, score
  from trending_scores
  where repo_id = ap.repo_id and period = ap.period
  order by scored_at desc
  limit 1
) ts on true
order by ap.generated_at desc;

-- Enable RLS (allow public reads via anon key)
alter table repos enable row level security;
alter table repo_snapshots enable row level security;
alter table trending_scores enable row level security;
alter table agent_posts enable row level security;
alter table pipeline_runs enable row level security;

-- Public read policies
create policy "Public read repos" on repos for select using (true);
create policy "Public read snapshots" on repo_snapshots for select using (true);
create policy "Public read scores" on trending_scores for select using (true);
create policy "Public read posts" on agent_posts for select using (true);
create policy "Public read runs" on pipeline_runs for select using (true);

-- Service role write policies (for pipeline)
create policy "Service write repos" on repos for all using (true) with check (true);
create policy "Service write snapshots" on repo_snapshots for all using (true) with check (true);
create policy "Service write scores" on trending_scores for all using (true) with check (true);
create policy "Service write posts" on agent_posts for all using (true) with check (true);
create policy "Service write runs" on pipeline_runs for all using (true) with check (true);

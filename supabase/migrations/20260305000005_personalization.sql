-- ============================================================
-- 005_personalization.sql
-- User contexts, search sessions, full-text search infrastructure
-- ============================================================

-- 1. User Contexts: what the user is building (intent-focused)
create table if not exists user_contexts (
  id           bigint primary key generated always as identity,
  user_id      uuid not null references auth.users(id) on delete cascade,
  label        text not null default 'default',
  projects     jsonb not null default '[]',
  interests    text,
  raw_context  jsonb default '{}',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, label)
);

-- 2. Search Sessions: tracks personalized searches
create table if not exists search_sessions (
  id            bigint primary key generated always as identity,
  user_id       uuid not null references auth.users(id) on delete cascade,
  context_id    bigint not null references user_contexts(id) on delete cascade,
  queries_run   jsonb not null default '[]',
  result_count  int not null default 0,
  model_used    text not null,
  created_at    timestamptz not null default now()
);

-- 3. Full-Text Search vectors on repos
alter table repos add column if not exists search_vector tsvector;

update repos r2 set search_vector =
  setweight(to_tsvector('english', coalesce(r2.full_name, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(r2.description, '')), 'B') ||
  setweight(to_tsvector('english', coalesce(array_to_string(r2.topics, ' '), '')), 'C');

create index if not exists repos_search_vector_idx on repos using gin(search_vector);

-- Auto-update trigger for repos
create or replace function repos_search_vector_update() returns trigger as $$
begin
  new.search_vector :=
    setweight(to_tsvector('english', coalesce(new.full_name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(new.description, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(array_to_string(new.topics, ' '), '')), 'C');
  return new;
end;
$$ language plpgsql;

drop trigger if exists repos_search_vector_trigger on repos;
create trigger repos_search_vector_trigger
  before insert or update of full_name, description, topics on repos
  for each row execute function repos_search_vector_update();

-- 4. Full-Text Search vectors on agent_posts
alter table agent_posts add column if not exists search_vector tsvector;

update agent_posts ap2 set search_vector =
  setweight(to_tsvector('english', coalesce(ap2.title, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(ap2.summary, '')), 'B') ||
  setweight(to_tsvector('english', coalesce(ap2.target_audience, '')), 'C');

create index if not exists agent_posts_search_vector_idx on agent_posts using gin(search_vector);

-- Auto-update trigger for agent_posts
create or replace function agent_posts_search_vector_update() returns trigger as $$
begin
  new.search_vector :=
    setweight(to_tsvector('english', coalesce(new.title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(new.summary, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(new.target_audience, '')), 'C');
  return new;
end;
$$ language plpgsql;

drop trigger if exists agent_posts_search_vector_trigger on agent_posts;
create trigger agent_posts_search_vector_trigger
  before insert or update of title, summary, target_audience on agent_posts
  for each row execute function agent_posts_search_vector_update();

-- 5. search_feed() function — weighted FTS across repos + posts
create or replace function search_feed(search_query text, max_results int default 20)
returns table (
  post_id       bigint,
  repo_id       bigint,
  full_name     text,
  description   text,
  language      text,
  topics        text[],
  stars         int,
  forks         int,
  owner_avatar  text,
  homepage      text,
  pushed_at     timestamptz,
  title         text,
  summary       text,
  target_audience text,
  period        text,
  generated_at  timestamptz,
  repo_created_at timestamptz,
  star_velocity double precision,
  score         double precision,
  search_rank   real
) as $$
begin
  return query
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
    ap.generated_at,
    r.created_at    as repo_created_at,
    coalesce(ts.star_velocity, 0) as star_velocity,
    coalesce(ts.score, 0)         as score,
    greatest(
      ts_rank(r.search_vector, websearch_to_tsquery('english', search_query)),
      ts_rank(ap.search_vector, websearch_to_tsquery('english', search_query))
    ) as search_rank
  from agent_posts ap
  join repos r on r.id = ap.repo_id
  left join lateral (
    select ts2.star_velocity, ts2.score
    from trending_scores ts2
    where ts2.repo_id = ap.repo_id and ts2.period = ap.period
    order by ts2.scored_at desc
    limit 1
  ) ts on true
  where
    r.search_vector @@ websearch_to_tsquery('english', search_query)
    or ap.search_vector @@ websearch_to_tsquery('english', search_query)
  order by search_rank desc, coalesce(ts.score, 0) desc
  limit max_results;
end;
$$ language plpgsql stable;

-- 6. RLS Policies
alter table user_contexts enable row level security;
alter table search_sessions enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where policyname = 'Users manage own contexts') then
    create policy "Users manage own contexts" on user_contexts for all
      using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Service role full access on user_contexts') then
    create policy "Service role full access on user_contexts" on user_contexts for all
      using (auth.role() = 'service_role');
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Users read own search sessions') then
    create policy "Users read own search sessions" on search_sessions for select
      using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Service role full access on search_sessions') then
    create policy "Service role full access on search_sessions" on search_sessions for all
      using (auth.role() = 'service_role');
  end if;
end $$;

-- Indexes for performance
create index if not exists user_contexts_user_id_idx on user_contexts(user_id);
create index if not exists search_sessions_user_id_idx on search_sessions(user_id);
create index if not exists search_sessions_context_id_idx on search_sessions(context_id);

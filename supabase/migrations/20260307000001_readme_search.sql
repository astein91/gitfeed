-- ============================================================
-- readme_search.sql
-- Add readme_excerpt to repos, update tsvector, create search_repos()
-- ============================================================

-- 1. Add readme_excerpt column
alter table repos add column if not exists readme_excerpt text;

-- 2. Update tsvector trigger to include readme_excerpt as weight D
create or replace function repos_search_vector_update() returns trigger as $$
begin
  new.search_vector :=
    setweight(to_tsvector('english', coalesce(new.full_name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(new.description, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(array_to_string(new.topics, ' '), '')), 'C') ||
    setweight(to_tsvector('english', coalesce(new.readme_excerpt, '')), 'D');
  return new;
end;
$$ language plpgsql;

drop trigger if exists repos_search_vector_trigger on repos;
create trigger repos_search_vector_trigger
  before insert or update of full_name, description, topics, readme_excerpt on repos
  for each row execute function repos_search_vector_update();

-- Backfill existing search_vectors to include readme_excerpt (will be empty for now)
update repos set search_vector =
  setweight(to_tsvector('english', coalesce(full_name, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(description, '')), 'B') ||
  setweight(to_tsvector('english', coalesce(array_to_string(topics, ' '), '')), 'C') ||
  setweight(to_tsvector('english', coalesce(readme_excerpt, '')), 'D');

-- 3. Create search_repos() — searches ALL repos with >=200 stars
create or replace function search_repos(search_query text, max_results int default 30)
returns table (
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
  created_at    timestamptz,
  title         text,
  summary       text,
  star_velocity     double precision,
  score             double precision,
  star_acceleration_z double precision,
  signal        text,
  has_post      boolean,
  post_id       bigint,
  search_rank   real
) as $$
begin
  return query
  select
    r.id                as repo_id,
    r.full_name,
    r.description,
    r.language,
    r.topics,
    r.stars,
    r.forks,
    r.owner_avatar,
    r.homepage,
    r.pushed_at,
    r.created_at,
    -- Title: use post title if available, else repo full_name
    coalesce(ap.title, r.full_name)  as title,
    -- Summary: use post summary if available, else readme_excerpt, else description
    coalesce(
      case
        when ap.why_trending is not null and ap.why_trending <> ''
          then ap.summary || ' ' || ap.why_trending
        else ap.summary
      end,
      r.readme_excerpt,
      r.description
    ) as summary,
    coalesce(ts.star_velocity, 0)       as star_velocity,
    coalesce(ts.score, 0)               as score,
    coalesce(ts.star_acceleration_z, 0) as star_acceleration_z,
    ap.signal,
    (ap.id is not null)                 as has_post,
    ap.id                               as post_id,
    ts_rank(r.search_vector, websearch_to_tsquery('english', search_query)) as search_rank
  from repos r
  left join lateral (
    select ap2.id, ap2.title, ap2.summary, ap2.why_trending, ap2.signal
    from agent_posts ap2
    where ap2.repo_id = r.id
    order by ap2.generated_at desc
    limit 1
  ) ap on true
  left join lateral (
    select ts2.star_velocity, ts2.score, ts2.star_acceleration_z
    from trending_scores ts2
    where ts2.repo_id = r.id
    order by ts2.scored_at desc
    limit 1
  ) ts on true
  where
    r.stars >= 200
    and r.search_vector @@ websearch_to_tsquery('english', search_query)
  order by
    (0.4 * ts_rank(r.search_vector, websearch_to_tsquery('english', search_query))
     + 0.6 * coalesce(ts.score, 0)) desc
  limit max_results;
end;
$$ language plpgsql stable;

-- ============================================================
-- embedding_search.sql
-- Enable pgvector, add embedding column + HNSW index,
-- create search_repos_semantic() for cosine similarity search
-- ============================================================

-- 1. Enable pgvector extension
create extension if not exists vector with schema extensions;

-- 2. Add 768-dim embedding column (gemini-embedding-001)
alter table repos add column if not exists embedding extensions.vector(768);

-- 3. HNSW index for fast cosine similarity (better than ivfflat for <1000 rows)
create index if not exists repos_embedding_idx
  on repos using hnsw (embedding extensions.vector_cosine_ops);

-- 4. Semantic search function — replaces FTS-based search_repos for main search path
create or replace function search_repos_semantic(
  query_embedding extensions.vector(768),
  max_results int default 20
) returns table (
  repo_id             bigint,
  full_name           text,
  description         text,
  language            text,
  topics              text[],
  stars               int,
  forks               int,
  owner_avatar        text,
  homepage            text,
  pushed_at           timestamptz,
  created_at          timestamptz,
  title               text,
  summary             text,
  star_velocity       double precision,
  score               double precision,
  star_acceleration_z double precision,
  signal              text,
  has_post            boolean,
  post_id             bigint,
  similarity          double precision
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
    coalesce(ap.title, r.full_name)  as title,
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
    (1 - (r.embedding <=> query_embedding))::double precision as similarity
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
    and r.embedding is not null
  order by r.embedding <=> query_embedding
  limit max_results;
end;
$$ language plpgsql stable;

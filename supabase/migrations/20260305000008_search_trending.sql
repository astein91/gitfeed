-- Drop and recreate search_feed with new return columns
drop function if exists search_feed(text, int);
create function search_feed(search_query text, max_results int default 20)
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
  category      text,
  signal        text,
  period        text,
  generated_at  timestamptz,
  repo_created_at timestamptz,
  star_velocity double precision,
  score         double precision,
  star_acceleration_z double precision,
  multi_signal_bonus double precision,
  social_heat   double precision,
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
    ap.category,
    ap.signal,
    ap.period,
    ap.generated_at,
    r.created_at    as repo_created_at,
    coalesce(ts.star_velocity, 0)       as star_velocity,
    coalesce(ts.score, 0)               as score,
    coalesce(ts.star_acceleration_z, 0) as star_acceleration_z,
    coalesce(ts.multi_signal_bonus, 0)  as multi_signal_bonus,
    coalesce(ts.social_heat, 0)         as social_heat,
    greatest(
      ts_rank(r.search_vector, websearch_to_tsquery('english', search_query)),
      ts_rank(ap.search_vector, websearch_to_tsquery('english', search_query))
    ) as search_rank
  from agent_posts ap
  join repos r on r.id = ap.repo_id
  left join lateral (
    select ts2.star_velocity, ts2.score, ts2.star_acceleration_z,
           ts2.multi_signal_bonus, ts2.social_heat
    from trending_scores ts2
    where ts2.repo_id = ap.repo_id
    order by ts2.scored_at desc
    limit 1
  ) ts on true
  where
    r.stars >= 200
    and (
      r.search_vector @@ websearch_to_tsquery('english', search_query)
      or ap.search_vector @@ websearch_to_tsquery('english', search_query)
    )
  order by
    (0.4 * greatest(
      ts_rank(r.search_vector, websearch_to_tsquery('english', search_query)),
      ts_rank(ap.search_vector, websearch_to_tsquery('english', search_query))
    ) + 0.6 * coalesce(ts.score, 0)) desc
  limit max_results;
end;
$$ language plpgsql stable;

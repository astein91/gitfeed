-- Make why_trending and key_insight nullable (they were NOT NULL before)
alter table agent_posts alter column why_trending drop not null;
alter table agent_posts alter column key_insight drop not null;

-- Recreate feed_view: drop diagram, key_insight, why_trending columns.
-- For old posts that have why_trending, concatenate it into summary.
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

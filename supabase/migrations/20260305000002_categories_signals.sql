-- Add category and signal columns to agent_posts

alter table agent_posts
  add column category text not null default 'Other'
    check (category in ('AI/ML', 'Web', 'DevTools', 'Infrastructure', 'Data', 'Mobile', 'Security', 'Languages', 'Gaming', 'Other')),
  add column signal text
    check (signal in ('just_launched', 'breakout', 'hidden_gem', 'surging'));

create index idx_posts_category on agent_posts (category);

-- Recreate feed_view to include category, signal, and repo_created_at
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

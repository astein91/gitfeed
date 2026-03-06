-- ============================================================
-- 006_personalized_cache.sql
-- Cache for personalized feed results (avoids repeated Claude calls)
-- ============================================================

create table if not exists personalized_feed_cache (
  id              bigint primary key generated always as identity,
  user_id         uuid not null references auth.users(id) on delete cascade,
  post_id         bigint not null references agent_posts(id) on delete cascade,
  relevance_reason text not null,
  relevance_score  double precision not null,
  queries_used    jsonb not null default '[]',
  computed_at     timestamptz not null default now(),
  unique (user_id, post_id)
);

create index idx_pfc_user on personalized_feed_cache(user_id, relevance_score desc);

-- RLS: users read own rows, service role full access
alter table personalized_feed_cache enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where policyname = 'Users read own cache') then
    create policy "Users read own cache" on personalized_feed_cache for select
      using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Service role full access on personalized_feed_cache') then
    create policy "Service role full access on personalized_feed_cache" on personalized_feed_cache for all
      using (auth.role() = 'service_role');
  end if;
end $$;

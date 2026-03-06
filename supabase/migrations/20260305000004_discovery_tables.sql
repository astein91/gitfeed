-- repo_sources: tracks where each repo was discovered from
create table repo_sources (
  id            bigint primary key generated always as identity,
  repo_id       bigint not null references repos(id) on delete cascade,
  source        text not null check (source in ('github_search', 'gharchive', 'hackernews', 'awesome_list', 'session_profile')),
  source_url    text,
  metadata      jsonb default '{}',
  discovered_at timestamptz not null default now(),
  unique (repo_id, source)
);

create index idx_repo_sources_repo on repo_sources (repo_id);
create index idx_repo_sources_source on repo_sources (source);

-- social_mentions: tracks mentions of repos on social platforms (HN, Reddit, etc.)
create table social_mentions (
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

create index idx_social_mentions_repo on social_mentions (repo_id);
create index idx_social_mentions_platform on social_mentions (platform, discovered_at desc);

-- RLS
alter table repo_sources enable row level security;
alter table social_mentions enable row level security;

-- Public read
create policy "Public read repo_sources" on repo_sources for select using (true);
create policy "Public read social_mentions" on social_mentions for select using (true);

-- Service role write
create policy "Service write repo_sources" on repo_sources for all using (true) with check (true);
create policy "Service write social_mentions" on social_mentions for all using (true) with check (true);

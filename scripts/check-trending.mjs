import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const envText = readFileSync('.env.local', 'utf8');
for (const line of envText.split('\n')) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] = match[2].trim();
}

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const repos = [
  'moeru-ai/airi',
  'QwenLM/Qwen-Agent',
  'microsoft/hve-core',
  'Ed1s0nZ/CyberStrikeAI',
  'inclusionAI/AReaL',
  'lingfengQAQ/webnovel-writer',
  'openai/skills',
  'TheCraigHewitt/seomachine',
  'virattt/ai-hedge-fund',
  'aidenybai/react-grab',
  'msitarzewski/agency-agents'
];

const { data: found } = await sb.from('repos').select('id, full_name, stars, first_seen_at').in('full_name', repos);

const foundNames = new Set((found || []).map(r => r.full_name));
const missing = repos.filter(r => !foundNames.has(r));

console.log('=== IN OUR DB ===');
for (const r of (found || [])) {
  const { data: ts } = await sb.from('trending_scores').select('score, star_acceleration_z, snapshots_used, scored_at').eq('repo_id', r.id).order('scored_at', { ascending: false }).limit(1);
  const { data: snaps } = await sb.from('repo_snapshots').select('stars, captured_at').eq('repo_id', r.id).order('captured_at', { ascending: true });
  const { data: ap } = await sb.from('agent_posts').select('id, title').eq('repo_id', r.id).limit(1);
  console.log(JSON.stringify({
    name: r.full_name,
    stars: r.stars,
    score: ts?.[0]?.score ?? null,
    star_z: ts?.[0]?.star_acceleration_z ?? null,
    snapshots: snaps?.length ?? 0,
    snap_stars: snaps?.map(s => s.stars) ?? [],
    has_post: ap?.length > 0,
  }, null, 0));
}

console.log('\n=== MISSING FROM OUR DB ===');
missing.forEach(m => console.log(m));

// Check velocity snapshots
const { count: velCount } = await sb.from('star_velocity_snapshots').select('*', { count: 'exact', head: true });
console.log(`\n=== VELOCITY SNAPSHOTS: ${velCount} total ===`);

const { data: recentVel } = await sb.from('star_velocity_snapshots')
  .select('repo_id, stars_current, stars_previous, measured_at')
  .order('measured_at', { ascending: false })
  .limit(5);
console.log('Recent snapshots:', JSON.stringify(recentVel, null, 2));

// Check latest scores directly
const { data: latestScores } = await sb.from('trending_scores')
  .select('repo_id, score, star_acceleration_z, snapshots_used, scored_at')
  .order('scored_at', { ascending: false })
  .limit(5);
console.log('\n=== LATEST SCORE ROWS ===');
console.log(JSON.stringify(latestScores, null, 2));

// Check scores with score > 0
const { data: nonzero } = await sb.from('trending_scores')
  .select('repo_id, score, star_acceleration_z, snapshots_used')
  .gt('score', 0)
  .order('score', { ascending: false })
  .limit(10);
console.log(`\n=== NON-ZERO SCORES: ${nonzero?.length ?? 0} ===`);
if (nonzero) console.log(JSON.stringify(nonzero, null, 2));

// Also show our top 10 by score for comparison
const { data: top } = await sb.from('feed_view')
  .select('full_name, stars, score')
  .order('score', { ascending: false, nullsFirst: false })
  .limit(15);

console.log('\n=== OUR TOP 15 BY SCORE ===');
for (const t of (top || [])) {
  console.log(`${t.score?.toFixed(3)}  ${t.stars} ★  ${t.full_name}`);
}

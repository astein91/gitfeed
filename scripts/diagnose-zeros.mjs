import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const envText = readFileSync('.env.local', 'utf8');
for (const line of envText.split('\n')) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] = match[2].trim();
}

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const zeroRepos = ['moeru-ai/airi', 'Ed1s0nZ/CyberStrikeAI', 'virattt/ai-hedge-fund', 'msitarzewski/agency-agents'];
const nonzeroRepos = ['aidenybai/react-grab', 'openai/skills']; // for comparison

for (const name of [...zeroRepos, ...nonzeroRepos]) {
  const { data: repo } = await sb.from('repos').select('id, full_name, stars').eq('full_name', name).single();
  const { data: snaps } = await sb.from('repo_snapshots')
    .select('stars, captured_at')
    .eq('repo_id', repo.id)
    .order('captured_at', { ascending: true });

  // Dedup same-timestamp
  const deduped = [];
  for (const s of snaps) {
    if (deduped.length === 0 || deduped[deduped.length - 1].captured_at !== s.captured_at) {
      deduped.push(s);
    }
  }

  // Compute velocities
  const velocities = [];
  for (let i = 1; i < deduped.length; i++) {
    const dt = (new Date(deduped[i].captured_at).getTime() - new Date(deduped[i - 1].captured_at).getTime()) / 3_600_000;
    if (dt <= 0) continue;
    const base = deduped[i - 1].stars || 1;
    const gained = deduped[i].stars - deduped[i - 1].stars;
    velocities.push({ gained, dt: dt.toFixed(1), vel: gained / base / dt, from: deduped[i-1].stars, to: deduped[i].stars });
  }

  const latest = velocities[velocities.length - 1];
  const mean = velocities.reduce((s, v) => s + v.vel, 0) / velocities.length;
  const variance = velocities.reduce((s, v) => s + (v.vel - mean) ** 2, 0) / velocities.length;
  const stddev = Math.sqrt(variance);
  const z = stddev === 0 ? 0 : (latest.vel - mean) / stddev;

  console.log(`\n=== ${name} (${repo.stars} ★, ${deduped.length} snaps deduped) ===`);
  console.log(`  Star trajectory: ${deduped.map(s => s.stars).join(' → ')}`);
  console.log(`  Velocities: ${velocities.map(v => v.vel.toFixed(8)).join(', ')}`);
  console.log(`  Latest: ${latest.from}→${latest.to} (${latest.gained >= 0 ? '+' : ''}${latest.gained}) over ${latest.dt}h`);
  console.log(`  Z-score: ${z.toFixed(4)}, mean: ${mean.toFixed(8)}, stddev: ${stddev.toFixed(8)}`);
  console.log(`  Has negative velocity: ${velocities.some(v => v.vel < 0) ? 'YES' : 'no'}`);
}

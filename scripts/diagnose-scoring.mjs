import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const envText = readFileSync('.env.local', 'utf8');
for (const line of envText.split('\n')) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] = match[2].trim();
}

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

// Pick moeru-ai/airi as test case (29K stars, 2544 stars TODAY per GitHub)
const { data: repo } = await sb.from('repos').select('id, full_name, stars').eq('full_name', 'moeru-ai/airi').single();
console.log('=== REPO ===', repo);

// Get ALL snapshots with timestamps
const { data: snaps } = await sb.from('repo_snapshots')
  .select('id, stars, forks, open_issues, captured_at')
  .eq('repo_id', repo.id)
  .order('captured_at', { ascending: true });

console.log(`\n=== ${snaps.length} SNAPSHOTS (ordered by captured_at) ===`);
for (const s of snaps) {
  console.log(`  ${s.captured_at}  stars=${s.stars}  forks=${s.forks}`);
}

// Manually compute velocities like the scoring code does
console.log('\n=== RELATIVE VELOCITIES ===');
const velocities = [];
for (let i = 1; i < snaps.length; i++) {
  const dt = (new Date(snaps[i].captured_at).getTime() - new Date(snaps[i-1].captured_at).getTime()) / 3_600_000;
  if (dt <= 0) { console.log(`  SKIP: dt=0 at index ${i}`); continue; }
  const base = snaps[i-1].stars || 1;
  const gained = snaps[i].stars - snaps[i-1].stars;
  const vel = gained / base / dt;
  velocities.push(vel);
  console.log(`  [${i-1}→${i}] ${snaps[i-1].stars}→${snaps[i].stars} (${gained>=0?'+':''}${gained}) over ${dt.toFixed(1)}h  vel=${vel.toFixed(8)}`);
}

console.log(`\n=== VELOCITY SUMMARY ===`);
console.log(`Total velocities: ${velocities.length}`);
console.log(`Latest velocity: ${velocities[velocities.length-1]}`);
const mean = velocities.reduce((s,v) => s+v, 0) / velocities.length;
const variance = velocities.reduce((s,v) => s + (v-mean)**2, 0) / velocities.length;
const stddev = Math.sqrt(variance);
const latest = velocities[velocities.length-1];
const z = stddev === 0 ? (latest > 0 ? 2 : 0) : (latest - mean) / stddev;
console.log(`Mean: ${mean.toFixed(10)}`);
console.log(`Stddev: ${stddev.toFixed(10)}`);
console.log(`Z-score of latest: ${z.toFixed(4)}`);
console.log(`Clamped (z/4, [0,1]): ${Math.max(0, Math.min(z/4, 1)).toFixed(4)}`);

// Check how many score rows exist for this repo
const { data: scores } = await sb.from('trending_scores')
  .select('score, star_acceleration_z, snapshots_used, scored_at')
  .eq('repo_id', repo.id)
  .order('scored_at', { ascending: false });
console.log(`\n=== SCORE ROWS (${scores.length}) ===`);
for (const s of scores) {
  console.log(`  scored_at=${s.scored_at}  score=${s.score}  starZ=${s.star_acceleration_z}  snaps=${s.snapshots_used}`);
}

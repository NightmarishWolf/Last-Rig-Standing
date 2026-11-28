// ============================================================
// COMPUTER-VS-COMPUTER SIMULATOR: plays whole real-time matches with no screen and reports what happened
// (the same games as the Balance lab: js/lab/match.js). Needs Node.js 18+. From the project folder:
//
//   node tools/simulate.mjs                          10 games, small map, 2 Normal computers (Navy vs Free Tide)
//   node tools/simulate.mjs games=20 size=standard players=4 difficulty=hard
//   node tools/simulate.mjs factions=navy,tide commanders=hale,ruiz minutes=30 map=strait
//
// Options: games, size (small|standard|large|huge), players, difficulty (easy|normal|hard),
//          factions (one per seat), commanders (one per seat: an id, auto or none), map (a map type or random),
//          events (off|light|chaotic), fog (on|reveal|off), minutes (stop a game after), seed
//   out=results.json    also save the results: open them in the game (Main menu → Balance lab → Add downloaded results)
// ============================================================
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import fs from 'node:fs';

const root = join(dirname(new URL(import.meta.url).pathname), '..');
const { playOne } = await import(pathToFileURL(join(root, 'js/lab/match.js')).href);
const { aggregate } = await import(pathToFileURL(join(root, 'js/lab/stats.js')).href);

const args = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const players = +(args.players || 2), facs = (args.factions || 'navy,tide').split(','), cmds = (args.commanders || '').split(',');
const o = {
  games: +(args.games || 10), size: args.size || 'small', mapType: args.map || 'classic', events: args.events || 'off', fog: args.fog || 'on',
  maxMinutes: +(args.minutes || 40), seed: +(args.seed || 1000),
  seats: Array.from({ length: players }, (_, i) => ({ faction: facs[i % facs.length], difficulty: args.difficulty || 'normal', personality: 'random', commander: cmds[i] || 'auto' })),
};
const records = [], t0 = Date.now();
for (let g = 0; g < o.games; g++) {
  const r = playOne(o, g);
  records.push(r);
  const w = r.players.filter(p => p.won).map(p => `seat ${p.seat + 1} (${p.faction}${p.commander ? ', ' + p.commander : ''})`).join(' + ') || 'nobody (time limit)';
  console.log(`game ${g + 1}: ${r.minutes} min, ${r.how}: ${w}`);
}
const A = aggregate(records), pct = v => `${Math.round(v.wins / v.games * 100)}% of ${v.games}`;
console.log(`\n${A.games} games in ${Math.round((Date.now() - t0) / 1000)}s · average ${A.avgMinutes.toFixed(1)} min · conquest ${A.how.conquest || 0}, post-oil ${A.how.postoil || 0}, time limit ${A.how.time || 0}`);
console.log('wins by faction:  ', Object.entries(A.faction).map(([k, v]) => `${k} ${pct(v)}`).join(' · '));
console.log('wins by commander:', Object.entries(A.commander).map(([k, v]) => `${k} ${pct(v)}`).join(' · '));
console.log('wins by seat:     ', Object.entries(A.seat).map(([k, v]) => `${k} ${pct(v)}`).join(' · '));
console.log('ships built (per game):', Object.entries(A.ships).sort((a, b) => b[1].built - a[1].built).map(([k, v]) => `${k} ${(v.built / A.games).toFixed(1)}`).join(' · '));
if (args.out) { fs.writeFileSync(args.out, JSON.stringify({ lastRigStanding: 'lab-results', version: 2, savedAt: new Date().toISOString(), records })); console.log(`saved ${args.out}`); }

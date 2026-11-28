// RTS · computer players. A few times a second each one: sells oil before its storage overflows (or when
// it's short of money), keeps enough workers, drills the nearest free deposits, adds Crew Quarters before
// supply runs out and Storage Tanks when oil spills, levels up its Admiralty, fills its yards with a mix of
// warships, defends whatever of its own is under fire, and sends a wave at the nearest enemy base once its
// fleet is big enough (each wave bigger). Difficulty sets how often it thinks and how big a wave it waits for.
// Research: it works down a plan for its faction (supply and bases first, then its warships, then the rest
// of the tree), builds a Research Lab or two, funds research when it's rich, and uses its commander's powers.
import { UNITS, PLATS, ROSTER, SUPPORT, BASE_LEVELS, MARKET } from './data.js';
import { order, orderBuild, queueUnit, supplyOf, canPlace, sellOil, oilCapOf, basesOf, foundingCost, upgradeBase, yardsOf, platsOf, usedSlots, slotsOf, useAbility, enemyOf, seen, setGoal, inClaim } from './sim.js';
import { clrAt } from './map.js';
import { BOARDING } from '../data/factions.js';
import { shipOk, platOk, queueResearch, setFunding, status, TECHS, ud, techCost } from './tech.js';
import { aiPowers } from './powers.js';
import { fixBlowout } from './events.js';

const PLAN = {
  navy: ['modular_platforms', 'crew_quarters', 'destroyer_program', 'pipelines', 'research_labs', 'artillery', 'gun_platforms', 'trading', 'dry_docks', 'fire_control',
    'guided_missiles', 'mine_warfare', 'radar', 'quality', 'salvage_ops', 'base_complex', 'air_defense', 'repair_tenders', 'cruiser_program', 'steel_hulls', 'damage_control', 'hydrofoils', 'naval_aviation',
    'battleship_program', 'amphibious_warfare', 'electronic_warfare', 'subsea_manifolds', 'compartments', 'big_guns', 'refineries', 'storage_tanks', 'deep_water'],
  tide: ['modular_platforms', 'crew_quarters', 'brig_yards', 'fireships', 'pipelines', 'research_labs', 'scrap_guns', 'gun_platforms', 'smuggler_subs', 'raft_lashing',
    'dry_docks', 'mine_junks', 'rocket_racks', 'trading', 'boarding_parties', 'tide_healers', 'base_complex', 'tough_hulls', 'black_market', 'leviathans', 'q_ships', 'hydrofoils', 'fast_yards',
    'long_rockets', 'mobile_drilling', 'drone_swarms', 'tide_queen', 'subsea_manifolds', 'refineries', 'storage_tanks', 'deep_water'],
};
function research(G, team, P) {
  const r = P.research;
  if (!r.current && r.queue.length < 2) {
    const next = PLAN[P.side].find(id => status(G, team, id) !== 'done' && status(G, team, id) !== 'locked' && !r.queue.includes(id))
      || TECHS.filter(t => status(G, team, t.id) === 'available').sort((a, b) => techCost(a.id) - techCost(b.id))[0]?.id;
    if (next) queueResearch(G, team, next);
  }
  setFunding(G, team, P.money > 2500 ? 10 : P.money > 1500 ? 4 : 0);
}

// how often each level rethinks (seconds) and how soon its attack waves come (×); Admiral+ also gets AI_BONUS (data.js)
const LEVEL = { easy: { think: 1.4, wave: 1.5 }, normal: { think: 0.7, wave: 1 }, hard: { think: 0.4, wave: 0.8 }, admiral: { think: 0.3, wave: 0.7 } };

export function aiStep(G, team, dt) {
  const P = G.players[team]; if (P.out) return;
  const L = LEVEL[P.difficulty] || LEVEL.normal;
  const A = (G.ai ||= {})[team] ||= { t: Math.random(), wave: 0 };
  A.t -= dt; if (A.t > 0) return; A.t = L.think;
  const [worker, ...war] = ROSTER[P.side];
  const bases = basesOf(G, team), hq = bases.find(b => b.capital && b.built >= 1); if (!hq) return;
  const mine = G.units.filter(u => u.team === team), workers = mine.filter(u => UNITS[u.type].worker), army = mine.filter(u => !UNITS[u.type].worker && !OWN_JOB.has(u.type) && !u.locked);
  const sup = supplyOf(G, team), cap = oilCapOf(G, team);
  research(G, team, P); aiPowers(G, team);
  for (const b of bases) if (b.blowUntil > G.t && P.money > 400) fixBlowout(G, b.id);
  // oil: sell before it spills, or when money's short
  // (sells into a good market, holds in a poor one unless the tanks are nearly full or it's broke)
  const good = G.market.price >= MARKET.basePrice;
  if (P.oil > cap * 0.9 || (good && P.oil > cap * 0.4) || (P.money < 200 && P.oil > 8)) sellOil(G, team, Math.ceil(P.oil * (good ? 0.7 : 0.5)));
  const busy = w => w.order.type === 'build';
  const freeWorker = () => workers.find(w => !busy(w));
  const tryBuild = (what, b) => {
    const w = freeWorker(); if (!w || !platOk(G, team, what) || P.money < (PLATS[what]?.cost || 0)) return false;
    const r = 1 + Math.random() * 2.2;
    for (let k = 0; k < 16; k++) { const a = Math.random() * Math.PI * 2; if (orderBuild(G, w.id, what, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r).ok) return true; }
    return false;
  };
  const building = what => workers.some(w => busy(w) && w.order.what === what) || G.structs.some(s => s.team === team && s.type === what && s.built < 1);
  // supply first, then storage, then a level for the Admiralty
  const tight = sup.cap < 100 && sup.cap - sup.used <= 4 && !building('quarters') && platOk(G, team, 'quarters');
  if (tight) for (const b of bases.filter(b => b.built >= 1 && usedSlots(G, b) < slotsOf(G, b))) if (tryBuild('quarters', b)) break;
  if (P.oil >= cap * 0.9 && !building('storage')) { const b = bases.find(b => b.built >= 1 && usedSlots(G, b) < slotsOf(G, b)); if (b) tryBuild('storage', b); }
  // levels: the Admiralty first, then the other bases (each needs Crew Quarters of its own from level 2)
  for (const b of [hq, ...bases.filter(b => b !== hq && b.built >= 1)]) {
    if (b.level >= 3 || b.upgrading || P.money < (BASE_LEVELS[b.level + 1]?.cost || 1e9) + 200) continue;
    if (upgradeBase(G, b.id).ok) break;
    if (!platsOf(G, b).some(p => p.type === 'quarters') && usedSlots(G, b) < slotsOf(G, b) && !building('quarters')) { tryBuild('quarters', b); break; }
  }
  // workers out to the free deposits nearest home
  const claimed = new Set([...G.structs.map(s => s.dep), ...workers.filter(busy).map(w => w.order.dep)].filter(Boolean));
  for (const w of workers.filter(w => !busy(w))) {
    if (tight && !building('quarters')) break; // (a worker waits for the money for Crew Quarters rather than wandering off)
    const d = P.money < foundingCost(G, team) ? null : G.m.deposits.filter(d => !claimed.has(d.id) && d.reserves > 0 && !d.hidden)
      .sort((a, b) => Math.hypot(a.x - hq.x, a.y - hq.y) - Math.hypot(b.x - hq.x, b.y - hq.y)).slice(0, 6).find(d => canPlace(G, team, 'base', d.x, d.y).ok);
    if (d && P.money >= foundingCost(G, team) && bases.length < 3 + Math.floor(G.t / 120)) { if (orderBuild(G, w.id, 'base', d.x, d.y).ok) claimed.add(d.id); continue; }
    // spare money: a wellhead on a deposit inside a claim, or a gun platform
    const inside = P.money > 300 && G.m.deposits.find(dd => !claimed.has(dd.id) && !dd.hidden && bases.some(b => Math.abs(b.x - dd.x) <= 7 && Math.abs(b.y - dd.y) <= 7) && canPlace(G, team, 'wellhead', dd.x, dd.y).ok);
    if (inside && P.money > 300) { if (orderBuild(G, w.id, 'wellhead', inside.x, inside.y).ok) claimed.add(inside.id); continue; }
    const labs = G.structs.filter(s => s.team === team && s.type === 'lab').length;
    if (P.money > 700 && labs < 1 + Math.floor(G.t / 400) && platOk(G, team, 'lab')) { const b = bases.find(b => b.built >= 1 && usedSlots(G, b) < slotsOf(G, b) - 1); if (b && tryBuild('lab', b)) continue; }
    if (P.money > 1200 && !G.structs.some(s => s.team === team && s.type === 'drydock') && platOk(G, team, 'drydock')) { const b = bases.find(b => b.built >= 1 && usedSlots(G, b) < slotsOf(G, b) - 1); if (b && tryBuild('drydock', b)) continue; }
    if (P.money > 900) { const b = bases[Math.floor(Math.random() * bases.length)]; if (b?.built >= 1 && usedSlots(G, b) < slotsOf(G, b) - 1) tryBuild(Math.random() < 0.6 ? 'gun' : 'radar', b); } // (one slot kept free for Crew Quarters)
  }
  // the yards
  for (const y of yardsOf(G, team)) {
    if ((y.queue?.length || 0) >= 2) continue;
    // (now and then a support ship: a few of each kind it has the research for)
    if (y.capital && Math.random() < 0.25) { const s = supportPick(G, team, P, mine); if (s && P.money >= ud(G, team, s).cost + 300 && P.oil >= ud(G, team, s).oil && queueUnit(G, y.id, s).ok) continue; }
    const want = Math.min(8, 3 + bases.length);
    let pick = workers.length < want && y.capital && !G.structs.some(s => s.queue.some(q => q.type === worker)) ? worker : null;
    if (!pick) {
      const late = G.t / 60, open = war.filter(t => shipOk(G, team, t)), pool = open.filter((t, i) => i < 3 + Math.floor(late * 1.2)); // (the bigger ships come into the mix over time)
      pick = pool[Math.floor(Math.pow(Math.random(), 1.4) * pool.length)];
      // (against a swarm of small boats, often a ship that splashes: the Corvette's flak, Fireships, Burning Oil)
      // (it remembers the biggest swarm it has seen lately: no peeking through the fog)
      const now = G.units.filter(u => enemyOf(G, team, u.team) && UNITS[u.type].cls === 'light' && UNITS[u.type].weapons.length && seen(G, team, u)).length;
      const swarm = P._swarm = Math.max(now, (P._swarm || 0) * 0.97);
      const splash = open.filter(t => UNITS[t].weapons.some(w => w.area && !w.subsOnly));
      if (swarm >= 4 && splash.length && Math.random() < Math.min(0.8, swarm / 12)) pick = splash[Math.floor(Math.random() * splash.length)];
    }
    if (pick && P.money > 0 && P.money >= ud(G, team, pick).cost + (pick === worker ? 0 : 80) && P.oil >= ud(G, team, pick).oil) queueUnit(G, y.id, pick);
  }
  // defend
  const hurt = [...G.structs, ...workers].find(e => e.team === team && e.hitAt && G.t - e.hitAt < 4);
  const home = army.filter(u => u.order.type === 'idle');
  if (hurt && home.length) order(G, home.map(u => u.id), { type: 'amove', x: hurt.x, y: hurt.y });
  // attack
  const armySupply = army.reduce((t, u) => t + UNITS[u.type].supply, 0);
  if (G.t >= (P.holdUntil || 0) && armySupply >= Math.min((12 + A.wave * 6) * L.wave, Math.max(8, sup.cap * 0.6))) { // (holdUntil: a mission gives you time to settle in)
    const foes = G.structs.filter(s => s.team !== team && s.type === 'base' && !G.players[s.team].out && !P.allies.includes(s.team))
      .sort((a, b) => Math.hypot(a.x - hq.x, a.y - hq.y) - Math.hypot(b.x - hq.x, b.y - hq.y));
    const t = foes.find(s => !s.capital) || foes[0];
    if (t) { order(G, army.map(u => u.id), { type: 'amove', x: t.x, y: t.y }); A.wave++; } // (no warning to the target: an attack is a surprise until you see it coming)
  }
  // stragglers left idle far from home after a wave push on to the nearest enemy base
  if (A.wave) {
    const out = army.filter(u => u.order.type === 'idle' && Math.hypot(u.x - hq.x, u.y - hq.y) > 15);
    if (out.length) {
      const c = out[0], t = G.structs.filter(s => s.team !== team && s.type === 'base' && !P.allies.includes(s.team)).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
      if (t) order(G, out.map(u => u.id), { type: 'amove', x: t.x, y: t.y });
    }
  }
  specials(G, team, P, mine, hq);
  void platsOf;
}

// ---------- support ships ----------
// how many of each the computer keeps, from when (minutes in)
const WANT = { repair: [1, 5], decoy: [2, 7], minelayer: [1, 4], minejunk: [1, 4], jammer: [1, 8], salvage: [1, 6], drillship: [1, 5], rigraft: [1, 5],
  command: [1, 10], assault: [1, 8], landingcraft: [2, 6], boarder: [2, 5], broodraft: [1, 7], ghost: [2, 5] };
const OWN_JOB = new Set(['minelayer', 'minejunk', 'drillship', 'rigraft', 'ghost', 'broodraft']); // (these don't sail with the fleet)
function supportPick(G, team, P, mine) {
  const queued = t => [...G.structs, ...G.units].filter(s => s.team === team && s.queue?.length).reduce((n, s) => n + s.queue.filter(q => q.type === t).length, 0);
  return SUPPORT[P.side].filter(t => WANT[t] && G.t / 60 >= WANT[t][1] && shipOk(G, team, t) && (!UNITS[t].commander || UNITS[t].commander === P.cmd?.id)
    && mine.filter(u => u.type === t).length + queued(t) < WANT[t][0]).sort(() => Math.random() - 0.5)[0];
}
const ready = (u, id) => !(u.cds[id] > 0);
function specials(G, team, P, mine, hq) {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const foes = G.units.filter(e => enemyOf(G, team, e.team) && seen(G, team, e));
  for (const u of mine) {
    const d = UNITS[u.type];
    const ab = d.abilities.find(a => ['mine', 'board', 'assault', 'siphon'].includes(a.kind));
    // minelayers: a few mines in the water round home
    if (ab?.kind === 'mine') {
      if (u.order.type !== 'idle') continue;
      if (ready(u, ab.id) && (G.mines || []).filter(m => m.layer === u.id).length < ab.max && Math.hypot(u.x - hq.x, u.y - hq.y) > 3 && Math.hypot(u.x - hq.x, u.y - hq.y) < 10 && useAbility(G, u.id, ab.id, u.x, u.y).ok) continue;
      for (let k = 0; k < 8; k++) { const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 5, x = hq.x + Math.cos(a) * r, y = hq.y + Math.sin(a) * r; if (clrAt(G.m, x, y) >= 2) { setGoal(G, u, { type: 'move', x, y }); break; } }
      continue;
    }
    // mobile rigs: onto the nearest free deposit away from the enemy
    if (d.mobileRig) {
      if (u.drilling || u.order.type !== 'idle') continue;
      const dep = G.m.deposits.filter(o => !o.hidden && o.reserves > 0 && !G.structs.some(s => s.dep === o.id) && !G.units.some(x => x !== u && x.team === team && UNITS[x.type].mobileRig && Math.hypot(x.x - o.x, x.y - o.y) < 1)
        && !foes.some(e => Math.hypot(e.x - o.x, e.y - o.y) < 6)).sort((a, b) => dist(a, u) - dist(b, u))[0];
      if (dep) setGoal(G, u, { type: 'move', x: dep.x, y: dep.y });
      continue;
    }
    if (!ab || !ready(u, ab.id)) continue;
    // boarders: a burning enemy ship alongside; marines: a battered enemy base; ghosts: an enemy rig
    if (ab.kind === 'board') {
      const t = foes.filter(e => !UNITS[e.type].submerged && !e.locked && e.hp <= e.max * BOARDING.share && dist(e, u) < 6).sort((a, b) => dist(a, u) - dist(b, u))[0];
      if (t) { if (dist(t, u) <= ab.range + 0.8) useAbility(G, u.id, ab.id, t.x, t.y); else setGoal(G, u, { type: 'move', x: t.x, y: t.y }); }
    } else if (ab.kind === 'assault') {
      const b = G.structs.filter(s => s.type === 'base' && !s.capital && s.built >= 1 && enemyOf(G, team, s.team) && (ab.small ? !G.structs.some(p => p.base === s.id && p.built >= 1) : s.hp <= s.max * 0.5) && dist(s, u) < 12).sort((a, b) => dist(a, u) - dist(b, u))[0];
      if (b) { if (dist(b, u) <= ab.range + 1) useAbility(G, u.id, ab.id, b.x, b.y); else setGoal(G, u, { type: 'move', x: b.x, y: b.y }); }
    } else if (ab.kind === 'siphon') {
      const near = G.structs.filter(s => (s.type === 'base' || s.type === 'wellhead') && s.built >= 1 && enemyOf(G, team, s.team) && s.team >= 0 && G.players[s.team].oil > 5).sort((a, b) => dist(a, u) - dist(b, u))[0];
      if (near) { if (dist(near, u) <= ab.range + 0.9) useAbility(G, u.id, ab.id, near.x, near.y); else if (u.order.type === 'idle' || Math.random() < 0.1) setGoal(G, u, { type: 'move', x: near.x + 1, y: near.y }); }
    }
  }
  void inClaim;
}

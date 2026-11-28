// ============================================================
// RTS · running a campaign mission. A mission (./missions/*.js) is the turn-based mission's story,
// dialogue and goals on its hand-made map (scaled up: def.scale), with real-time rules:
//   setup(G, M, H, marks)        place everything (marks: the map's letters, in real-time squares)
//   steps: [{ say, do, check, done, enter, markers, spot }]   the tutorial / story steps, in order
//   triggers: [{ id, when, then, say }]                     things that happen once, when their moment comes
//   tick(G, M, H, dt)            the scripted side's business, every simulation step
//   watch(G, M, H)               the mission's own bookkeeping, a few times a second
//   won / lost (G, M, H) → bool, onWin / onLose (G, M, H), choices (G, M) → { ... } remembered for later missions
//   goals: { main, lose, progress(G, M) }, secondary: [{ id, name, desc, done(G, M, res), live(G, M) }]
//   par: seconds (the speed score), hide: [HUD parts], talkPauses: true (the game waits while people talk)
// G.camp = M = { id, step, queue (dialogue lines), qi (lines read), fired, flags, outcome, wonAt, ach, picked,
//   choices (from earlier missions), track (unit tags shown as "?" contacts until seen), units0 (your starting HP) }
// ============================================================
import { MISSIONS } from './index.js';
import { upscaleMap } from './upscale.js';
import { newMatch } from '../world.js';
import { addUnit, addBase, addPlat, byId, seen, order, note, near as nearAll, supplyOf } from '../sim.js';
import { UNITS, RESERVES_K } from '../data.js';
import { clrAt } from '../map.js';
import { CHARACTERS } from '../../campaign/portraits.js';
import { RANKS } from '../../campaign/score.js';

export const missionOf = G => (G?.camp ? MISSIONS[G.camp.id] : null);

// ---------- helpers the missions use ----------
export const H = {
  // a unit: { tag, a (heading), locked (sails itself), speedK, name, hp }
  unit(G, team, type, x, y, o = {}) {
    const u = addUnit(G, team, type, x, y, o.a || 0);
    if (o.tag) u.tag = o.tag;
    if (o.locked) u.locked = true;
    if (o.speedK) u.speedK = o.speedK;
    if (o.name) u.label = o.name;
    if (o.hp) { u.hpK = o.hp / u.max; u.hp = u.max = o.hp; }
    if (o.hpK) { u.hpK = o.hpK; u.hp = u.max = u.max * o.hpK; } // (a mission's tougher-than-usual ship: research keeps the multiple)
    if (o.bounty) u.bounty = o.bounty;
    return u;
  },
  deposit(G, id, x, y, type = 'medium', reserves = 80, o = {}) {
    const d = { id, x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5, type, reserves: reserves * RESERVES_K, max: reserves * RESERVES_K, hidden: !!o.hidden };
    G.m.deposits.push(d); return d;
  },
  // a base on a new deposit: { capital, level, type, reserves, id, tag }
  base(G, team, x, y, o = {}) {
    const d = H.deposit(G, o.id || 'd' + G.nextId++, x, y, o.type || 'medium', o.reserves ?? 80);
    const b = addBase(G, team, d, { capital: !!o.capital, level: o.level || 1 });
    if (o.tag) b.tag = o.tag;
    if (o.capital) b.rally = { x: b.x + (o.rally?.[0] ?? 3), y: b.y + (o.rally?.[1] ?? 0) };
    return b;
  },
  plat(G, team, base, kind, x, y, o = {}) { const p = addPlat(G, team, base, kind, Math.floor(x) + 0.5, Math.floor(y) + 0.5, 1); if (o.tag) p.tag = o.tag; return p; },
  get: (G, tag) => G.units.find(u => u.tag === tag) || G.structs.find(s => s.tag === tag) || null,
  mine: G => G.units.filter(u => u.team === 0),
  near: (G, team, x, y, r, f = () => true) => G.units.some(u => u.team === team && Math.hypot(u.x - x, u.y - y) <= r && f(u)),
  dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  inBox: (e, b) => e.x >= b.x0 && e.x <= b.x1 && e.y >= b.y0 && e.y <= b.y1,
  seen: (G, tag) => { const e = H.get(G, tag); return !!e && seen(G, 0, e) && !!G.vis[0][(e.y | 0) * G.m.W + (e.x | 0)]; },
  say(G, lines) { G.camp.queue.push(...lines); },
  achieve(G, id) { if (!G.camp.ach.includes(id)) G.camp.ach.push(id); },
  log: (G, text) => note(G, 0, text),
  order: (G, us, cmd) => order(G, (Array.isArray(us) ? us : [us]).filter(Boolean).map(u => u.id), cmd),
  // a spot of open water the player can't see, about r squares from `from` (inside box if given)
  fogSpot(G, from, r, box, need = 1) {
    let best = null, bd = Infinity;
    for (let i = 0; i < 600; i++) {
      const x = box ? box.x0 + Math.random() * (box.x1 - box.x0) : Math.random() * G.m.W, y = box ? box.y0 + Math.random() * (box.y1 - box.y0) : Math.random() * G.m.H;
      if (x < 1 || y < 1 || x > G.m.W - 1 || y > G.m.H - 1 || clrAt(G.m, x, y) < need || G.vis[0][(y | 0) * G.m.W + (x | 0)]) continue;
      if (nearAll(G, x, y, 1.5).length) continue;
      const d = Math.abs(Math.hypot(x - from.x, y - from.y) - r);
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best;
  },
  // nearest map edge from a point (for ships running off the map)
  edgeFrom(G, e) {
    const opts = [{ x: 0.6, y: e.y }, { x: G.m.W - 0.6, y: e.y }, { x: e.x, y: 0.6 }, { x: e.x, y: G.m.H - 0.6 }];
    return opts.sort((a, b) => H.dist(a, e) - H.dist(b, e))[0];
  },
  onEdge: (G, e) => e.x < 1.5 || e.y < 1.5 || e.x > G.m.W - 1.5 || e.y > G.m.H - 1.5,
  remove(G, e) { if (e) { e.gone = true; G.units = G.units.filter(u => u !== e); G.structs = G.structs.filter(s => s !== e); G.index?.delete(e.id); } },
};
export { line } from './line.js';

// ---------- a new mission ----------
// a mission that hands you a big squadron also gives you the Crew Quarters to crew it, so the
// yard can still build (room for at least four more supply); they're free of upkeep
function roomToBuild(G) {
  const hq = G.structs.find(s => s.team === 0 && s.type === 'base' && s.capital);
  if (!hq) return;
  const spots = [];
  for (let r = 2; r <= 4; r++) for (let a = 0; a < 8 * r; a++) spots.push([Math.round(Math.cos(a / (8 * r) * 2 * Math.PI) * r), Math.round(Math.sin(a / (8 * r) * 2 * Math.PI) * r)]);
  for (const [dx, dy] of spots) {
    const sup = supplyOf(G, 0);
    if (sup.cap >= sup.used + 4) return;
    const x = Math.floor(hq.x + dx) + 0.5, y = Math.floor(hq.y + dy) + 0.5;
    if (clrAt(G.m, x, y) < 1 || G.structs.some(s => Math.hypot(s.x - x, s.y - y) < 1.4) || G.units.some(u => Math.hypot(u.x - x, u.y - y) < 0.8)) continue;
    const q = addPlat(G, 0, hq, 'quarters', x, y, 1); if (q) q.free = true;
  }
}

export function newMission(id, choices = {}) {
  const def = MISSIONS[id];
  const map = upscaleMap(def.map, def.scale || 1, def.seed || 7);
  const M = { id, step: -1, queue: [], qi: 0, fired: {}, flags: {}, outcome: null, wonAt: null, ach: [], picked: {}, choices: { ...choices }, track: [], units0: {}, k: map.k };
  const players = [
    { seat: 'human', faction: def.faction, name: CHARACTERS[def.commander.id]?.short || 'You', cmd: { id: def.commander.id, level: def.commander.level, mastery: 0 }, money: def.start?.money ?? 300, oil: def.start?.oil ?? 20 },
    { seat: def.enemy.ai ? 'ai' : 'script', faction: def.enemy.faction, name: def.enemy.name, cmd: def.enemy.cmd || null, difficulty: def.enemy.ai?.difficulty, personality: def.enemy.ai?.personality, money: def.enemy.money ?? 300, oil: def.enemy.oil ?? 60 },
    ...(def.others || []).map(o => ({ seat: o.ai ? 'ai' : 'script', faction: o.faction, name: o.name, cmd: o.cmd || null, money: o.money ?? 300, oil: o.oil ?? 60, allies: o.allies, color: o.color })),
  ];
  const G = newMatch({ fog: 'on', events: def.events || 'off', victory: { postoil: false }, seed: def.seed || 7, players,
    scenario: { W: map.W, H: map.H, land: map.land, mapType: def.mapType, build(G) { G.camp = M; def.setup(G, M, H, map.marks); roomToBuild(G); } } });
  if (def.enemy.ai?.holdUntil) G.players[1].holdUntil = def.enemy.ai.holdUntil; // (the computer's first attack waits this long)
  if (def.enemy.ai?.maxUnits) G.players[1].maxUnits = def.enemy.ai.maxUnits; // (and it fields no more than this many ships)
  for (const u of G.units) if (u.team === 0 && !u.locked) M.units0[u.id] = u.max;
  enterStep(G, 0);
  return G;
}

// ---------- dialogue ----------
const talkDone = M => M.qi >= M.queue.length;
export const currentLine = G => (G.camp && !talkDone(G.camp) ? G.camp.queue[G.camp.qi] : null);
export const currentStep = G => missionOf(G)?.steps[G.camp.step] || null;
export function readLine(G) { const M = G.camp; if (M && !talkDone(M) && !M.queue[M.qi].choice) M.qi++; }
export function skipTalk(G) { const M = G.camp; if (!M) return; while (!talkDone(M) && !M.queue[M.qi].choice) M.qi++; }
export const pendingChoice = G => currentLine(G)?.choice || null;
export function choose(G, optionId) {
  const M = G.camp, c = pendingChoice(G);
  if (!c || !c.options.some(o => o.id === optionId)) return false;
  M.picked[c.id] = optionId; M.qi++;
  missionOf(G).onChoice?.(G, M, H, c.id, optionId);
  return true;
}

function enterStep(G, i, ui = {}) {
  const M = G.camp, def = missionOf(G);
  M.step = i; M.stepAt = G.t;
  const s = def.steps[i];
  if (!s) return;
  s.enter?.(G, M, H);
  if (s.say && !(i > 0 && s.check?.(G, M, H, ui))) H.say(G, s.say); // (a step already done when you reach it passes quietly)
}

// a few times a second: bookkeeping, triggers, steps, win and loss
export function update(G, ui = {}) {
  const M = G.camp, def = missionOf(G);
  if (!M) return;
  if (M.outcome) { if (talkDone(M)) G.over = true; return; }
  def.watch?.(G, M, H, ui);
  for (const t of def.triggers || []) {
    if (M.fired[t.id] !== undefined || !t.when(G, M, H, ui)) continue;
    M.fired[t.id] = G.t;
    t.then?.(G, M, H);
    if (t.say) H.say(G, typeof t.say === 'function' ? t.say(G, M) : t.say);
  }
  let guard = 0;
  while (talkDone(M) && def.steps[M.step] && def.steps[M.step].check?.(G, M, H, ui) && guard++ < 20) {
    def.steps[M.step].done?.(G, M, H);
    enterStep(G, M.step + 1, ui);
  }
  if (M.wonAt === null && def.won(G, M, H)) { M.wonAt = G.t; def.onWin?.(G, M, H); for (const a of def.achievementsOnWin?.(G, M) || []) H.achieve(G, a); }
  if (M.wonAt !== null && talkDone(M)) { M.outcome = 'won'; G.over = true; }
  else if (M.wonAt === null && def.lost(G, M, H)) { M.outcome = 'lost'; M.lostAt = G.t; def.onLose?.(G, M, H); }
  if (M.outcome === 'lost' && talkDone(M)) G.over = true;
}
// every simulation step: the scripted side
export function tick(G, dt) {
  const M = G.camp, def = missionOf(G);
  if (!M || M.outcome) return;
  def.tick?.(G, M, H, dt);
}
// does the game wait while people talk?
export const talkPause = G => !!(G.camp && missionOf(G).talkPauses && !talkDone(G.camp));

// ---------- the goals as they stand ----------
const fill = (def, t) => String(t).replace('{par}', fmtTime(def.par));
export function goalsNow(G) {
  const def = missionOf(G), M = G.camp, g = def.goals;
  const v = x => (typeof x === 'function' ? x(G, M) : x);
  return { main: v(g.mainNow) || v(g.main), lose: v(g.loseNow) || v(g.lose), progress: g.progress?.(G, M) || '', deadline: v(g.deadline) || null };
}
export const secondaryNow = G => { const def = missionOf(G), M = G.camp; return (def.secondary || []).map(s => ({ ...s, desc: fill(def, s.desc), ok: s.live ? !!s.live(G, M) : null })); };
export const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- markers and props for the map ----------
export function markers(G) {
  const s = currentStep(G), M = G.camp;
  if (!s || !M || M.outcome || !talkDone(M)) return [];
  const m = typeof s.markers === 'function' ? s.markers(G, M, H) : s.markers;
  return m || [];
}
export const props = G => { const p = missionOf(G)?.props; return typeof p === 'function' ? p(G, G.camp) : p || []; };
export const briefingOf = (def, choices = {}) => (typeof def.briefing === 'function' ? def.briefing(choices) : def.briefing);

// ---------- the result ----------
// Scored out of 100: speed 40 (at or under par: 40, then −5 for every tenth of par over), losses 30 (the share
// of your starting fleet's HP kept, −10 per ship lost), secondary goals 30. S+ = 100 and 15% under par.
export function missionResult(G) {
  const M = G.camp, def = missionOf(G), time = M.wonAt ?? G.t;
  let had = 0, kept = 0, lost = 0;
  for (const [id, hp] of Object.entries(M.units0)) { const u = byId(G, +id); had += hp; kept += u ? Math.min(hp, u.hp) : 0; if (!u) lost++; }
  const keptShare = had ? kept / had : 1, par = def.par + (def.parBonus?.(G, M) || 0);
  const ctx = { time, par, keptShare, shipsLost: lost, rounds: Math.round(time) };
  const secondary = (def.secondary || []).map(g => ({ id: g.id, name: g.name, desc: fill(def, g.desc), done: !!g.done(G, M, ctx) }));
  const speed = Math.max(0, 40 - 5 * Math.ceil(Math.max(0, time - par) / (par * 0.1)));
  const losses = Math.max(0, Math.round(30 * keptShare) - 10 * lost);
  const sec = secondary.length ? Math.round(30 * secondary.filter(s => s.done).length / secondary.length) : 30;
  const score = speed + losses + sec;
  let rank = RANKS.find(r => r.rank !== 'S+' && score >= r.min).rank;
  if (score >= 100 && time <= par * 0.85) rank = 'S+';
  const res = { ...ctx, secondary, score, rank, parts: { speed, losses, secondary: sec }, choices: def.choices?.(G, M) || null };
  const up = def.rankUp?.(G, M, res); if (up) Object.assign(res, { rank: up.rank, rankNote: up.note });
  return res;
}
void UNITS;

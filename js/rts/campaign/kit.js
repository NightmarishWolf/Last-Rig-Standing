// ============================================================
// Shared pieces for the real-time missions 4–10: speakers, map coordinates (a mission's numbers are on
// its hand-made map; at() turns a square there into real-time squares), founding bases and platforms,
// spawning groups out of your sight, scripted sailing, and the clock ("rounds" of the turn-based missions
// become ROUND_S seconds each).
// ============================================================
import { line } from './line.js';
import { addPlat, setGoal, basesOf } from '../sim.js';
import { clrAt } from '../map.js';
import { TURN } from '../data.js';

export const ROUND_S = 20; // (one round of a turn-based mission, in real-time seconds, for timings and durations)
export const say = who => (t, m) => line(who, t, m);
export const ortiz = say('ortiz'), sato = say('sato'), vance = say('vance'), hale = say('hale'), kade = say('kade');
export const ruiz = say('ruiz'), nyx = say('nyx'), maren = say('maren'), lio = say('lio'), council = say('council');
export { line };

// coordinates: k = the map's scale
export const coords = k => ({
  at: (x, y) => ({ x: x * k + k / 2, y: y * k + k / 2 }),
  box: (x0, y0, x1, y1, extra) => ({ x0: x0 * k, y0: y0 * k, x1: (x1 + 1) * k, y1: (y1 + 1) * k, ...extra }),
});

// a base on a new deposit, kept as M.flags.bases[key]: { capital, level, tideAge (turns: how far its Tide has grown), type, reserves }
// (hpK: a mission's tougher-than-usual base: a raft-town several times the size of a rig)
export function foundAt(G, M, H, key, at, team, { capital = false, level = 1, tideAge = 0, type = 'medium', reserves = 140, hpK = 1 } = {}) {
  const p = Array.isArray(at) ? { x: at[0], y: at[1] } : at;
  const b = H.base(G, team, p.x, p.y, { capital, level, type, reserves, id: 'd_' + M.id + '_' + key, tag: 'base_' + key });
  b.doneAt = -tideAge * TURN;
  if (hpK !== 1) { b.hpK = hpK; b.max *= hpK; b.hp = b.max; }
  return b;
}
export const baseOf = (G, key) => G.structs.find(s => s.tag === 'base_' + key) || null;
export const lost = (G, key, team) => { const b = baseOf(G, key); return !b || b.team !== team; };
// a platform next to a base (dx, dy in real-time squares), finished
export function plat(G, b, kind, dx, dy) {
  let x = Math.floor(b.x + dx) + 0.5, y = Math.floor(b.y + dy) + 0.5;
  if (clrAt(G.m, x, y) < 1) for (let r = 1; r < 4 && clrAt(G.m, x, y) < 1; r++) for (const [a, c] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (clrAt(G.m, x + a, y + c) >= 1 && !G.structs.some(s => Math.hypot(s.x - x - a, s.y - y - c) < 0.9)) { x += a; y += c; break; }
  return addPlat(G, b.team, b, kind, x, y, 1);
}
export const freeDeposit = (G, H, M, key, at, type = 'medium', reserves = 120) => H.deposit(G, 'd_' + M.id + '_' + key, at.x ?? at[0], at.y ?? at[1], type, reserves);

// a group of ships in a box, out of your sight if it can be (kept on your radar as "?" contacts)
export function spawn(G, M, H, team, types, box, { hidden = true, track = true, near = null } = {}) {
  const out = [];
  const from = near || { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  for (const type of types) {
    let p = hidden ? H.fogSpot(G, from, 0, box, 1.5) : null;
    if (!p) for (let i = 0; i < 300 && !p; i++) { const x = box.x0 + Math.random() * (box.x1 - box.x0), y = box.y0 + Math.random() * (box.y1 - box.y0); if (clrAt(G.m, x, y) >= 1.5 && !G.units.some(u => Math.hypot(u.x - x, u.y - y) < 1.4)) p = { x, y }; }
    if (!p) continue;
    const u = H.unit(G, team, type, p.x, p.y, { tag: type + (M.flags.n = (M.flags.n || 0) + 1) });
    if (track && team !== 0) M.track.push(u.tag);
    out.push(u);
  }
  return out;
}
// send a ship (yours, locked, or theirs) somewhere, unless it's already on its way there
export function sailTo(G, u, x, y, type = 'move') {
  const o = u.order;
  if (o.type === type && Math.hypot((o.x ?? -99) - x, (o.y ?? -99) - y) < 1.5 && u.path.length) return;
  setGoal(G, u, { type, x, y });
}
export const capitalOf = (G, team) => basesOf(G, team).find(b => b.capital) || basesOf(G, team)[0] || null;
// money and oil coming in steadily (a turn-based "per turn" budget → per second)
export function trickle(G, team, perRound, dt, oilPerRound = 0) {
  const P = G.players[team]; P.money += perRound / ROUND_S * dt;
  if (oilPerRound) P.oil += oilPerRound / ROUND_S * dt;
}
// nearest spot on the map edge (or one of a list of edges: 'W', 'E', 'N', 'S') with water deep enough
export function edgeSpot(G, from, edges = ['W', 'E', 'N', 'S'], need = 1) {
  const { W, H } = G.m, out = [];
  for (const e of edges) for (let i = 1; i < (e === 'W' || e === 'E' ? H : W) - 1; i++) {
    const p = e === 'W' ? { x: 0.8, y: i + 0.5 } : e === 'E' ? { x: W - 0.8, y: i + 0.5 } : e === 'N' ? { x: i + 0.5, y: 0.8 } : { x: i + 0.5, y: H - 0.8 };
    if (clrAt(G.m, p.x, p.y) >= need) out.push(p);
  }
  return out.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0] || null;
}

// a length of time for the goals panel: "8 minutes", or "4 min 40 s"
export const mins = s => (s % 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${s / 60} minute${s === 60 ? '' : 's'}`);

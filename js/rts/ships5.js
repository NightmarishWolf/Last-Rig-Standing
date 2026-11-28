// ============================================================
// RTS · the special ships (stage 5): what their rules do in real time.
//   mines      a Minelayer / Mine Junk drops one where it is (F); it blows up on the first enemy ship to
//              touch it. Enemies see a mine only close up (2 squares) or with sonar; sonar ships sweep the
//              mines they see within 2 squares, one every 3 seconds.
//   jamming    an Electronic Warfare Ship: enemy scans and recon flights find nothing near it, and enemy
//              missiles aimed near it can miss. F Spoof: a fake "?" contact on everyone else's screen.
//   wrecks     sunk ships leave a wreck for a while; a Salvage Tender next to one salvages half its price
//   mobile rigs a Drillship / Rig Raft stopped on a free deposit pumps it (no base needed); F cleans a slick
//   auras      a Flagship gives ships near it +1 range; the Tide Queen makes light Tide ships near her hit
//              harder
//   marines    an Assault Ship (F) takes an enemy base at half health or less; Landing Craft only bases with
//              no working platforms. An Admiralty can't be taken (but with Decapitation, at 25%).
//   boarding   a Boarding Skiff (F) next to a badly damaged enemy ship (a third of its HP or less) takes it;
//              otherwise it's driven off and hurt
//   siphon     a Ghost Boat (F) next to an enemy rig takes oil from their tanks
//   raft docks a Brood Raft is a yard that sails
//   decoys     a Decoy Barge looks like a Destroyer to enemies until one of their ships is within 3 squares
// ============================================================
import { UNITS, PLATS, PUMP, HP_K, TURN, OIL_K } from './data.js';
import { BOARDING, PLUNDER } from '../data/factions.js';
import { SHIPS } from '../data/ships.js';
import { STRIKES } from '../data/economy.js';
import { clrAt } from './map.js';
import { ud, ps } from './tech.js';
import { near, enemyOf, hurt, note, platsOf, slickAt, oilCapOf, byId, nameOf, radiusOf, addUnit, setGoal } from './sim.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const WRECK_SECS = 90, MINE_SEE = 2, SWEEP = 2, UNMASK = 3, SALVAGE_SECS = 3;

// ---------- every step ----------
export function shipsStep(G, dt) {
  G.mines ??= []; G.wrecks ??= []; G.spoofs ??= [];
  G.wrecks = G.wrecks.filter(w => w.until > G.t);
  G.spoofs = G.spoofs.filter(s => s.until > G.t);
  // mines: the first enemy ship to touch one
  for (const m of G.mines) {
    if (m.gone) continue;
    const hit = near(G, m.x, m.y, 0.5).find(e => e.kind === 'unit' && enemyOf(G, m.team, e.team) && !UNITS[e.type].submerged && dist(e, m) <= radiusOf(e) + 0.35);
    if (hit) {
      m.gone = true;
      for (const e of near(G, m.x, m.y, 1)) if (e.kind === 'unit' && enemyOf(G, m.team, e.team) && !UNITS[e.type].submerged) hurt(G, e, e === hit ? m.dmg : m.dmg * 0.5, m.team);
      G.fx.push({ kind: 'boom', x: m.x, y: m.y, r: 1.4, t: 0, life: 0.9 });
      note(G, hit.team, `Your ${nameOf(hit)} hit a mine!`);
    }
  }
  // (now and then: who can see which mine, sonar sweeps, auras, decoys, salvage)
  G.shipsT = (G.shipsT || 0) - dt;
  const slow = G.shipsT <= 0; if (slow) G.shipsT = 0.5;
  if (slow) {
    for (const m of G.mines) {
      if (m.gone) continue;
      const by = near(G, m.x, m.y, 7).filter(e => e.kind === 'unit' && enemyOf(G, m.team, e.team));
      m.seenBy = [...new Set(by.filter(e => dist(e, m) <= MINE_SEE + radiusOf(e) || (ud(G, e.team, e.type).sonar && dist(e, m) <= ud(G, e.team, e.type).sonar)).map(e => e.team))];
      const sweeper = by.find(e => ud(G, e.team, e.type).sonar && dist(e, m) <= SWEEP + radiusOf(e) && !(e.cds.sweep > 0));
      if (sweeper) { m.gone = true; sweeper.cds.sweep = 3; G.fx.push({ kind: 'hit', x: m.x, y: m.y, r: 0.8, t: 0, life: 0.5 }); note(G, sweeper.team, 'Your sonar found a mine and swept it.'); note(G, m.team, 'One of your mines was swept.'); }
    }
    for (const u of G.units) {
      const d = UNITS[u.type];
      // a Flagship's range bonus; the Tide Queen's swarm
      u.cmdBonus = G.units.some(o => o !== u && o.team === u.team && UNITS[o.type].command && dist(o, u) <= UNITS[o.type].command) ? 1 : 0;
      u.auraK = G.players[u.team]?.side === 'tide' && (d.cls === 'light' || d.cls === 'escort') && G.units.some(o => o !== u && o.team === u.team && UNITS[o.type].swarmAura && dist(o, u) <= UNITS[o.type].swarmAura) ? 1.3 : 1;
      // a decoy is seen for what it is by anyone close enough
      if (d.look) u.unmasked = [...new Set(near(G, u.x, u.y, UNMASK).filter(e => e.kind === 'unit' && e.team !== u.team && dist(e, u) <= UNMASK + radiusOf(e)).map(e => e.team))];
      // salvage: stay by a wreck a few seconds
      if (d.salvager) {
        const w = G.wrecks.filter(w => dist(w, u) <= 1.8 + radiusOf(u)).sort((a, b) => dist(a, u) - dist(b, u))[0];
        if (!w) u.salvaging = null;
        else if (u.salvaging?.id !== w.id) u.salvaging = { id: w.id, t: 0 };
        else if ((u.salvaging.t += 0.5) >= SALVAGE_SECS) {
          const gain = Math.round(w.value * 0.5); G.players[u.team].money += gain; G.wrecks = G.wrecks.filter(o => o !== w); u.salvaging = null;
          note(G, u.team, `Salvaged a ${UNITS[w.type].name} wreck for $${gain}.`); G.fx.push({ kind: 'scan', x: w.x, y: w.y, r: 1, t: 0, life: 0.8, team: u.team });
        }
      }
    }
    G.mines = G.mines.filter(m => !m.gone);
  }
  // mobile rigs: stopped on a free deposit, they pump it
  for (const u of G.units) {
    if (!UNITS[u.type].mobileRig) continue;
    u.drilling = null;
    if (u.v > 0.1) continue;
    const dep = G.m.deposits.find(d => !d.hidden && d.reserves > 0 && Math.hypot(d.x - u.x, d.y - u.y) <= 0.9 && !G.structs.some(s => s.dep === d.id));
    if (!dep || slickAt(G, dep.x, dep.y)) continue;
    const P = G.players[u.team], got = Math.min(PUMP[dep.type] * 0.7 * dt, dep.reserves); // (past the cap it still drains: the oil spills, like a full rig)
    dep.reserves -= got; P.oil = Math.min(oilCapOf(G, u.team), P.oil + got);
    u.drilling = dep.id;
  }
  // raft docks: a yard that sails
  for (const u of G.units) if (u.queue?.length) yardStep(G, u, dt);
}

// a yard's queue (the Admiralty, Dry Docks, Brood Rafts): the front ship builds, then sails to the rally point
export function yardStep(G, s, dt) {
  // (Ruiz's Busy Docks: a Raft Dock works on two ships at once)
  const lines = s.kind === 'unit' && UNITS[s.type].raftDock ? 1 + ps(G, s.team, 'raftSlots') : 1;
  for (const it of s.queue.slice(0, lines)) it.t += dt;
  const i = s.queue.slice(0, lines).findIndex(it => it.t >= (it.need || UNITS[it.type].build));
  if (i < 0) return;
  const [it] = s.queue.splice(i, 1);
  const r = s.rally || { x: s.x + 2, y: s.y }, ang = Math.atan2(r.y - s.y, r.x - s.x);
  for (let i = 0; i < (it.n || 1); i++) { // (a Skiff Pack launches several boats)
    const a = ang + (i - ((it.n || 1) - 1) / 2) * 0.5;
    const u = addUnit(G, s.team, it.type, s.x + Math.cos(a) * 1.6, s.y + Math.sin(a) * 1.6, ang);
    if (clrAt(G.m, u.x, u.y) < 1) { u.x = s.x; u.y = s.y; }
    tallyShip(G, s.team, it.type, 'built');
    setGoal(G, u, { type: 'move', x: r.x + (Math.random() - 0.5) * (it.n > 1 ? 2 : 1), y: r.y + (Math.random() - 0.5) * (it.n > 1 ? 2 : 1) });
  }
}

// ---------- the tallies: ships built and lost, per side (the Balance lab reads them) ----------
export function tallyShip(G, team, type, key) {
  if (team < 0) return;
  const t = ((G.tally ??= {})[team] ??= { built: {}, lost: {} });
  t[key][type] = (t[key][type] || 0) + 1;
}

// ---------- plunder (the Free Tide) ----------
// An enemy ship that sinks within 3 squares of a Free Tide ship pays that ship's side 20% of its price
// (tankers and barges also give oil; with Nyx's Fence every ship gives some). With Nyx's Picked Clean,
// enemy rigs and platforms do too. The wreck is worth that much less. Returns the money taken.
export function plunder(G, e) {
  if (e.team < 0 || e.free || (e.kind === 'struct' && e.built < 1)) return 0;
  const isShip = e.kind === 'unit';
  let best = null, bd = Infinity;
  for (const o of G.units) {
    if (o.hp <= 0 || !enemyOf(G, o.team, e.team) || G.players[o.team]?.side !== 'tide') continue;
    if (!isShip && !ps(G, o.team, 'plunderStructs')) continue;
    const d = Math.hypot(o.x - e.x, o.y - e.y) - radiusOf(o) - radiusOf(e);
    if (d <= PLUNDER.range + ps(G, o.team, 'plunderRange') && d < bd) { best = o; bd = d; }
  }
  if (!best) return 0;
  const p = best.team, P = G.players[p];
  const value = isShip ? UNITS[e.type].cost / UNITS[e.type].pack : e.type === 'base' ? 400 : PLATS[e.type]?.cost || 0;
  const gain = Math.round(value * PLUNDER.share * ps(G, p, 'plunderMult'));
  if (!gain) return 0;
  P.money += gain;
  const oilIn = !isShip ? 0 : SHIPS[e.type]?.role === 'tanker' ? PLUNDER.oil * OIL_K : ps(G, p, 'plunderOilAll') ? Math.ceil(PLUNDER.oil / 3) * OIL_K : 0;
  const oil = oilIn ? Math.min(oilIn, Math.max(0, oilCapOf(G, p) - P.oil)) : 0; P.oil += oil;
  const t = ((G.tally ??= {})[p] ??= { built: {}, lost: {} }); t.plunder = (t.plunder || 0) + gain;
  note(G, p, `☠️ Plunder! Your ${nameOf(best)} picked over ${isShip ? `a sinking ${nameOf(e)}` : 'the wreckage'}: +$${gain}${oil ? ` and ${Math.round(oil)} oil` : ''}.`);
  return gain;
}

// ---------- a sunk ship's wreck ----------
export function addWreck(G, u) {
  if (u.kind !== 'unit' || u.noncombatant || u.free) return;
  G.wrecks ??= [];
  G.wrecks.push({ id: G.nextId++, x: u.x, y: u.y, a: u.a, type: u.type, value: UNITS[u.type].cost / UNITS[u.type].pack, until: G.t + WRECK_SECS });
}

// ---------- jamming ----------
// is (x, y) inside the jamming of a ship that's an enemy of `team`?
export const jammedFor = (G, team, x, y) => G.units.some(j => UNITS[j.type].jam && enemyOf(G, team, j.team) && Math.hypot(j.x - x, j.y - y) <= ud(G, j.team, j.type).jam);
export const jamMiss = (G, team, x, y) => jammedFor(G, team, x, y) && Math.random() < STRIKES.jamChance * 0.7;

// ---------- marines ----------
export function captureBase(G, team, b) {
  const old = b.team;
  if (team >= 0) { const t = ((G.tally ??= {})[team] ??= { built: {}, lost: {} }); t.captures = (t.captures || 0) + 1; } // (for the Prize Crew achievement)
  for (const p of platsOf(G, b)) { if (p.built < 1) p.hp = 0; else { p.team = team; p.queue = []; } } // (half-built platforms are wrecked in the fighting)
  // (Ortiz's Spoils of War: a bounty on the platforms taken)
  const bounty = Math.round(platsOf(G, b).filter(p => p.built >= 1).reduce((a, p) => a + (PLATS[p.type]?.cost || 0), 0) * ps(G, team, 'captureBounty'));
  if (bounty > 0 && G.players[team]) { G.players[team].money += bounty; note(G, team, `Spoils of war: +$${bounty} for the platforms taken.`); }
  b.team = team; b.queue = []; b.upgrading = null; b.noncombatant = false;
  b.hp = ps(G, team, 'captureRepair') ? b.max : Math.max(b.hp, b.max * 0.35);
  note(G, old, 'Enemy marines captured one of your bases!'); note(G, team, "The marines took the base: it's yours, with its platforms.");
}
function assaultProblem(G, team, b, ab) {
  if (!b || b.type !== 'base' || !enemyOf(G, team, b.team) || b.team < 0) return 'Click an enemy base (its central rig).';
  if (b.built < 1) return 'That base is only half-built: sink it instead.';
  const admin = b.capital && ps(G, team, 'adminCapture') > 0;
  if (b.capital && (!admin || ab.small)) return "An Admiralty can't be taken by marines: sink it instead.";
  if (ab.small) { if (platsOf(G, b).some(p => p.built >= 1)) return 'Landing Craft can only take bases with no working platforms.'; return null; }
  const share = admin ? 0.25 : Math.min(0.9, 0.5 + ps(G, team, 'assaultHp'));
  if (b.hp > b.max * share) return `The rig is too strong: the marines land once it's down to ${Math.round(share * 100)}% (now ${Math.round(b.hp / b.max * 100)}%).`;
  return null;
}

// ---------- the F abilities of the special ships ----------
// e: the ship; ab: its ability; (x, y): where the player clicked. Returns { ok, why }.
export function useSpecial(G, e, ab, x, y) {
  const P = G.players[e.team], team = e.team;
  const pay = () => { P.money -= ab.money || 0; e.cds[ab.id] = ab.cooldown || 0; };
  if ((ab.money || 0) > P.money) return { ok: false, why: `Needs $${ab.money}.` };
  switch (ab.kind) {
    case 'mine': {
      G.mines ??= [];
      if (G.mines.filter(m => m.layer === e.id).length >= ab.max) return { ok: false, why: `This ship has all ${ab.max} of its mines out.` };
      if (clrAt(G.m, e.x, e.y) < 1 || G.structs.some(s => dist(s, e) < 1)) return { ok: false, why: 'Not here: lay mines in open water.' };
      pay(); G.mines.push({ id: G.nextId++, team, x: e.x, y: e.y, dmg: ab.dmg, layer: e.id, seenBy: [] });
      return { ok: true };
    }
    case 'spoof': {
      if (Math.hypot(x - e.x, y - e.y) > ab.range + 0.5) return { ok: false, why: `Out of range (${ab.range} squares).` };
      pay(); G.spoofs ??= []; G.spoofs.push({ id: G.nextId++, team, x, y, until: G.t + ab.lasts });
      return { ok: true };
    }
    case 'clean': {
      const k = G.slicks.filter(k => Math.hypot(k.x - x, k.y - y) <= k.r + 0.3 && Math.hypot(k.x - e.x, k.y - e.y) <= k.r + ab.range).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (!k) return { ok: false, why: `Click an oil slick within ${Math.round(ab.range)} squares.` };
      pay(); k.r -= 1.2; if (k.r < 0.8) G.slicks = G.slicks.filter(o => o !== k);
      G.fx.push({ kind: 'scan', x: k.x, y: k.y, r: 1.2, t: 0, life: 0.8, team });
      return { ok: true };
    }
    case 'assault': {
      const b = targetAt(G, x, y, s => s.kind === 'struct' && s.type === 'base') || (() => { const p = targetAt(G, x, y, s => s.kind === 'struct'); return p && byId(G, p.base); })();
      const why = assaultProblem(G, team, b, ab); if (why) return { ok: false, why };
      if (dist(b, e) > ab.range + radiusOf(b) + radiusOf(e)) return { ok: false, why: `Get within ${Math.round(ab.range)} squares of the rig first.` };
      pay(); captureBase(G, team, b);
      return { ok: true };
    }
    case 'board': {
      const t = targetAt(G, x, y, o => o.kind === 'unit' && enemyOf(G, team, o.team));
      if (!t) return { ok: false, why: 'Click an enemy ship next to the Boarding Skiff.' };
      if (dist(t, e) > ab.range + radiusOf(t) + radiusOf(e)) return { ok: false, why: 'Get right alongside first.' };
      if (UNITS[t.type].submerged) return { ok: false, why: "You can't board a submerged submarine." };
      if (t.locked || t.noncombatant) return { ok: false, why: "That ship can't be boarded." };
      pay();
      const share = BOARDING.share + ps(G, team, 'boardShare');
      if (t.hp > t.max * share) {
        hurt(G, e, HP_K, t.team, t.id);
        note(G, team, `Boarders repelled by the ${nameOf(t)}'s crew: it isn't badly damaged enough yet (a third of its HP or less).`); note(G, t.team, `Your ${nameOf(t)} fought off a boarding party!`);
        return { ok: true, repelled: true };
      }
      const old = t.team; t.team = team; t.order = { type: 'idle' }; t.path = []; t.near = null; t.queue = [];
      note(G, team, `Boarded and taken: the ${nameOf(t)} is yours.`); note(G, old, `Your ${nameOf(t)} was boarded and taken!`);
      return { ok: true };
    }
    case 'siphon': {
      const rig = targetAt(G, x, y, s => s.kind === 'struct' && (s.type === 'base' || s.type === 'wellhead') && enemyOf(G, team, s.team) && s.team >= 0);
      if (!rig) return { ok: false, why: 'Click an enemy rig next to the Ghost Boat.' };
      if (dist(rig, e) > ab.range + radiusOf(rig) + radiusOf(e)) return { ok: false, why: 'Get right next to the rig first.' };
      const V = G.players[rig.team], want = Math.round(ab.steal * ps(G, team, 'siphonMult'));
      const got = Math.min(want, Math.max(0, Math.floor(V.oil)), Math.max(0, Math.floor(oilCapOf(G, team) - P.oil)));
      if (got <= 0) return { ok: false, why: V.oil <= 0 ? 'Their tanks are empty.' : 'Your storage is full.' };
      pay(); V.oil -= got; P.oil += got;
      note(G, team, `🦜 Your Ghost Boat siphoned ${got} oil.`); note(G, rig.team, `Oil is going missing from one of your rigs: ${got} siphoned off by someone you can't see.`);
      return { ok: true };
    }
  }
  return { ok: false, why: 'No such ability.' };
}
// the thing under (x, y) that passes the test (the nearest within reach of a click)
function targetAt(G, x, y, test) {
  let best = null, bd = Infinity;
  for (const o of near(G, x, y, 1.5)) { if (!test(o)) continue; const d = Math.hypot(o.x - x, o.y - y) - radiusOf(o); if (d < 0.9 && d < bd) { bd = d; best = o; } }
  return best;
}

// what `viewer` sees a ship as (a decoy passes for a Destroyer until they're close)
export const looksLike = (G, viewer, u) => (u.kind === 'unit' && UNITS[u.type]?.look && u.team !== viewer && !G.players[viewer]?.allies?.includes(u.team) && !(u.unmasked || []).includes(viewer) ? UNITS[u.type].look : u.type);

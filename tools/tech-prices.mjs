// ============================================================
// TECH PRICES: works out a research price for every tech from how useful its effects are, and prints the
// table. The prices the game uses are TECH_COST in js/data/research.js: this only suggests them.
//   node tools/tech-prices.mjs          print the table (current price → suggested)
//   node tools/tech-prices.mjs write    write the suggestions into TECH_COST
// The weights below are a starting point: tune them, or edit TECH_COST by hand.
// ============================================================
import { readFileSync, writeFileSync } from 'node:fs';
const { TECHS, TECH_COST } = await import('../js/data/research.js');
const { SHIPS } = await import('../js/data/ships.js');

const SHIP_SCOPE = { all: 3, light: 1.5, escort: 1.5, capital: 1.5, sub: 1, support: 0.8 };
const WEAPON_SCOPE = { all: 3, gun: 2, missile: 1.5, torpedo: 1.5, air: 1.2 };
const SHIP_STAT = { move: e => 2 * (e.add || 0), hp: e => e.add ? 2.5 * e.add : (e.mult - 1) * 10, armor: e => 2.5 * (e.add || 0), sight: e => e.add || 0,
  sonar: e => e.add || 0, jam: e => e.add || 0, oil: e => (1 - (e.mult ?? 1)) * 3, cost: e => (1 - (e.mult ?? 1)) * 12, build: e => -2.5 * (e.add || 0), upkeepMult: e => (1 - (e.mult ?? 1)) * 8 };
const WEAPON_STAT = { dmg: 3, range: 2, shots: 4, cooldown: -2, size: 1 };
const m1 = (k, e) => (e.mult != null ? (e.mult - 1) * k : 0), d1 = (k, e) => (e.mult != null ? (1 - e.mult) * k : 0);
const PLAYER = { rp: e => 4 * e.add, heal: e => 3 * e.add, oilCap: e => 0.06 * e.add, sellMult: e => m1(25, e), priceDropMult: e => d1(10, e),
  reservesMult: e => m1(10, e), baseCostMult: e => d1(10, e), platformCostMult: e => d1(10, e), surveyRadius: e => e.add, deepLayers: e => 2 * e.add,
  rigRate: e => 4 * e.add, pumpBonus: e => 2 * e.add, slots: e => 3 * e.add, baseSight: e => 0.4 * e.add, stealth: e => 3 * e.add, flashExact: e => 2 * e.add,
  upkeepMult: e => d1(25, e), platformHpMult: e => m1(5, e), platformRepair: e => 1.5 * e.add, portRange: () => 0, claimRadius: e => 2 * e.add,
  platformRange: e => e.add, platformUpkeepMult: e => d1(8, e), tideRadius: e => 2 * e.add, tideHeal: e => 2 * e.add, tideSpeed: e => 10 * e.add,
  tideMax: e => 2 * e.add, tideShip: e => 1.5 * e.add, tideMove: e => 2 * e.add, packBonus: e => 4 * e.add, plunderMult: e => m1(5, e),
  boardShare: e => 18 * e.add, plunderRange: e => 0.75 * e.add };

// what the effect list doesn't show: the satellite pass, auto-selling
const EXTRA = { satellites: 3, auto_trading: 3 };
export function usefulness(t) {
  let s = 0;
  for (const e of t.effects) {
    if (e.ship) s += (SHIP_STAT[e.stat]?.(e) ?? 1) * (SHIP_SCOPE[e.ship] ?? 0.8);
    else if (e.weapon) s += (WEAPON_STAT[e.stat] ?? 1) * (e.add || 1) * (WEAPON_SCOPE[e.weapon] ?? 0.8);
    else if (e.player) s += PLAYER[e.player]?.(e) ?? 2;
  }
  for (const id of t.unlocks.ships || []) s += 2 + (SHIPS[id]?.cost || 300) / 150;
  for (const id of t.unlocks.platforms || []) s += id === 'fusion' ? 12 : 2.5;
  if (t.unlocks.baseLevel) s += 4;
  // ship weapons and abilities that need this tech (Sub-Launched Missiles, ...)
  for (const sh of Object.values(SHIPS)) for (const a of sh.actions || []) if (a.needs === t.id) s += 5;
  s += EXTRA[t.id] || 0;
  return Math.max(1, s);
}

// usefulness → points, scaled so all the techs together cost what they did with eras
const ERA = { 1: 12, 2: 25, 3: 50, 4: 90, 5: 150 };
const raw = Object.fromEntries(TECHS.map(t => [t.id, 6 + usefulness(t) * 7]));
const target = TECHS.reduce((a, t) => a + ERA[t.era], 0), have = Object.values(raw).reduce((a, b) => a + b, 0);
const price = Object.fromEntries(TECHS.map(t => [t.id, Math.max(15, Math.min(200, Math.round(raw[t.id] * target / have / 5) * 5))]));

// a doctrine is a choice between rivals: they all cost the same (their average), so the choice is about what they do
const groups = {};
for (const t of TECHS) if (t.doctrine) (groups[t.doctrine] ||= []).push(t.id);
for (const ids of Object.values(groups)) { const avg = Math.round(ids.reduce((a, id) => a + price[id], 0) / ids.length / 5) * 5; for (const id of ids) price[id] = avg; }

if (process.argv[2] === 'write') {
  const f = new URL('../js/data/research.js', import.meta.url), src = readFileSync(f, 'utf8');
  const body = TECHS.map(t => `${t.id}: ${price[t.id]}`).reduce((lines, s) => { const l = lines.at(-1); if (l && l.length + s.length < 118) lines[lines.length - 1] = l + ', ' + s; else lines.push(s); return lines; }, []).map(l => '  ' + l).join(',\n');
  const out = src.replace(/export const TECH_COST = \{[\s\S]*?\n\};/, `export const TECH_COST = {\n${body},\n};`);
  writeFileSync(f, out); console.log('wrote TECH_COST');
} else {
  for (const t of TECHS) console.log(`${t.id.padEnd(22)} ${String(TECH_COST?.[t.id] ?? ERA[t.era]).padStart(4)} → ${String(price[t.id]).padStart(4)}   (era ${t.era}, usefulness ${usefulness(t).toFixed(1)})`);
}

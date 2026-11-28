// ============================================================
// Making a map: home waters for each player, islands (by map type), and oil deposits — equal home
// deposits for everyone (mirrored positions on a mirrored map), No Man's Sea oil in between, and each
// player's commander. The real-time game (rts/world.js) puts the Admiralties and fleets on it.
//
//   newMap({ size, mapType, players, seed, mirror, seats, commanderLevel1 }) →
//     { W, H, land, mapType, seed, deposits: [{ id, x, y, type, reserves, max }],
//       players: [{ home, spawn, commander }], capitals: [depositId per player] }
// ============================================================
import { DEPOSITS } from '../data/economy.js';
import { HOME_SCALE, MAP_SIZES, WATER_PER_DEPOSIT } from '../data/maps.js';
import { FACTIONS } from '../data/factions.js';
import { BOT_COMMANDER, BOT_LEVEL, COMMANDERS, COMMANDER_ORDER, MAX_LEVEL } from '../data/commanders.js';
import { DIFFICULTY, PERSONALITIES } from '../data/bots.js';
import { cellsOf, inRect, isLand, zoneOf } from './geometry.js';
import { findPath } from './pathfind.js';
import { rand, randInt } from './rng.js';
import { generateTerrain } from './terrain.js';
import { depositScale, oilFocus, resolveMapType } from './maptypes.js';

const SPAWN_DEPTH = 3;

// Home waters and spawn strips: square home waters, spread apart, each with a strip along its map edge.
function layoutWorld(W, H, n) {
  const hs = Math.round(Math.min(W, H) * HOME_SCALE);
  const at = (x0, y0, edge) => {
    const home = { x0, y0, x1: x0 + hs - 1, y1: y0 + hs - 1 };
    const spawn = edge === 'left' ? { x0: 0, y0, x1: SPAWN_DEPTH - 1, y1: home.y1 }
      : edge === 'right' ? { x0: W - SPAWN_DEPTH, y0, x1: W - 1, y1: home.y1 }
      : { x0, y0: H - SPAWN_DEPTH, x1: home.x1, y1: H - 1 };
    return { home, spawn };
  };
  const midY = Math.round((H - hs) / 2), midX = Math.round((W - hs) / 2);
  if (n === 2) return [at(0, midY, 'left'), at(W - hs, midY, 'right')];
  const homes = [at(0, 0, 'left'), at(W - hs, 0, 'right')];
  if (n === 3) homes.push(at(midX, H - hs, 'bottom'));
  else homes.push(at(W - hs, H - hs, 'right'), at(0, H - hs, 'left'));
  return homes;
}

// A seat's commander: { id, level, mastery } or null. People bring theirs from their profile; computer
// players pick by personality ('auto') at their difficulty's level. commanderLevel1: everyone at level 1.
function commanderOf(o, faction, i, seed, opts) {
  let id = o?.commander;
  const bot = o?.seat === 'ai';
  const difficulty = DIFFICULTY[o?.difficulty] ? o.difficulty : 'normal', personality = PERSONALITIES[o?.personality] ? o.personality : 'admiral';
  if (id === 'auto') id = BOT_COMMANDER[faction]?.[personality] || COMMANDER_ORDER[faction][0];
  if (!id || !COMMANDERS[id] || COMMANDERS[id].faction !== faction) return null;
  let level = bot ? (Number.isInteger(o.level) ? o.level : BOT_LEVEL[difficulty] || 1) : (Number.isInteger(o.level) ? o.level : 1);
  level = opts.commanderLevel1 ? 1 : Math.max(1, Math.min(MAX_LEVEL, level));
  const mastery = o.mastery === 0 || o.mastery === 1 ? o.mastery : bot ? (seed + i) % 2 : 0;
  return { id, level, mastery };
}

export function newMap(opts = {}) {
  const size = MAP_SIZES[opts.size] && !MAP_SIZES[opts.size].classic ? opts.size : 'standard';
  const cfg = MAP_SIZES[size], n = Math.min(cfg.maxPlayers, Math.max(2, opts.players || 2));
  const { w: W, h: H } = cfg;
  const seed = Number.isInteger(opts.seed) ? opts.seed : Math.floor(Math.random() * 1e9);
  const st = {
    seed, rng: seed, size, W, H, mirror: opts.mirror !== false, nextId: 1,
    land: new Array(W * H).fill(0), deposits: [], capitals: [],
    players: layoutWorld(W, H, n).map((l, i) => {
      const o = opts.seats?.[i], faction = FACTIONS[o?.faction] ? o.faction : 'navy';
      return { ...l, commander: commanderOf(o, faction, i, seed, opts) };
    }),
  };
  st.mapType = resolveMapType(st, opts.mapType || 'classic');
  generateMap(st, cfg);
  return { W, H, land: st.land, mapType: st.mapType, seed, deposits: st.deposits, players: st.players, capitals: st.capitals };
}

function generateMap(st, cfg) {
  const { W, H } = st;
  // terrain: try a few worlds until warships can sail from every home to every other
  let okWorld = false;
  for (let attempt = 0; attempt < 8 && !okWorld; attempt++) okWorld = generateTerrain(st, cfg.landShare) && warshipsCanCross(st);
  if (!okWorld) { st.land.fill(0); generateTerrain(st, cfg.landShare * 0.5) || st.land.fill(0); }
  if (!warshipsCanCross(st)) carveSeaLanes(st); // (straight lanes: a last resort)

  const pickReserves = (type, where) => { const [a, b] = DEPOSITS[type][where]; return randInt(st, a, b); };
  const placeDeposit = (type, rect, ok, reserves) => {
    for (let tries = 0; tries < 4000; tries++) {
      const x = randInt(st, rect.x0, rect.x1), y = randInt(st, rect.y0, rect.y1);
      if (!ok(x, y) || isLand(st, x, y)) continue;
      const spacing = tries < 2000 ? 4 : tries < 3200 ? 2 : 1;
      if (st.deposits.some(d => Math.max(Math.abs(d.x - x), Math.abs(d.y - y)) < spacing)) continue;
      return addDeposit(st, type, x, y, reserves);
    }
    return null;
  };
  // equal home deposits for every player (same types and amounts; on a mirrored map, mirrored positions too);
  // each player's Admiralty goes on the first (medium) one
  const homeSet = ['medium', 'small', 'small', 'small', 'medium', ...cfg.extraHome];
  const homeReserves = homeSet.map(t => pickReserves(t, 'home'));
  const sym = st.mirror ? symmetry(st) : null;
  if (sym) {
    homeSet.forEach((t, i) => {
      const dep = placeDeposit(t, st.players[0].home, (x, y) => !inRect(st.players[0].spawn, x, y), homeReserves[i]);
      if (!dep) return;
      sym.images(dep.x, dep.y).forEach(([x, y], k) => {
        const d = k === 0 ? dep : addDeposit(st, t, x, y, homeReserves[i]);
        if (i === 0) st.capitals[sym.players[k]] = d.id;
      });
    });
  }
  st.players.forEach((pl, p) => {
    if (sym && sym.players.includes(p)) return; // already done
    homeSet.forEach((t, i) => {
      const dep = placeDeposit(t, pl.home, (x, y) => !inRect(pl.spawn, x, y), homeReserves[i]);
      if (i === 0 && dep) st.capitals[p] = dep.id;
    });
  });
  // No Man's Sea: about one deposit per WATER_PER_DEPOSIT open-water squares, ~40% rich
  let water = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!isLand(st, x, y) && zoneOf(st, x, y) === 'middle') water++;
  const count = Math.max(6, Math.round(water / WATER_PER_DEPOSIT * depositScale(st)));
  const midTypes = ['rich', 'rich'];
  while (midTypes.length < count) midTypes.push(rand(st) < 0.4 ? 'rich' : 'medium');
  const whole = { x0: 0, y0: 0, x1: W - 1, y1: H - 1 };
  // some map types gather the oil in one place (the Strait's narrows, the Inland Sea)
  const focus = oilFocus(st);
  if (focus) midTypes.sort((a, b) => (b === 'rich') - (a === 'rich'));
  const focusN = k => (focus ? Math.round(k * focus.share) : 0);
  const placeMid = (t, rect, ok, res, inFocus) => (inFocus && placeDeposit(t, rect, (x, y) => ok(x, y) && focus.ok(x, y), res)) || placeDeposit(t, rect, ok, res);
  if (sym) {
    // place in one mirrored section and copy (squares on the mirror line would copy onto themselves: skip them)
    const k = Math.max(1, Math.round(midTypes.length / sym.parts));
    midTypes.slice(0, k).forEach((t, i) => {
      const res = pickReserves(t, 'middle');
      const dep = placeMid(t, sym.section, (x, y) => zoneOf(st, x, y) === 'middle' && sym.images(x, y).every(([a, b], j) => j === 0 || a !== x || b !== y), res, i < focusN(k));
      if (dep) sym.images(dep.x, dep.y).slice(1).forEach(([x, y]) => addDeposit(st, t, x, y, res));
    });
  } else midTypes.forEach((t, i) => placeMid(t, whole, (x, y) => zoneOf(st, x, y) === 'middle', pickReserves(t, 'middle'), i < focusN(midTypes.length)));
}

// Can a Cruiser (a long ship that needs room to turn) sail from player 1's spawn strip to every other one?
function warshipsCanCross(st) {
  const grid = Uint8Array.from(st.land, (v, i) => v || (st.ice?.[i] ? 1 : 0)); // (pack ice blocks too)
  const spotIn = rect => {
    for (const r of [1, 0]) for (let y = rect.y0; y <= rect.y1; y++) for (let x = rect.x0; x <= rect.x1; x++)
      if (cellsOf('cruiser', x, y, r).every(([a, b]) => inRect(rect, a, b) && !grid[b * st.W + a])) return { x, y, r };
    return null;
  };
  const a = spotIn(st.players[0].spawn);
  if (!a) return false;
  const ship = { type: 'cruiser', x: a.x, y: a.y, rot: a.r, owner: 0 };
  return st.players.slice(1).every(pl => { const b = spotIn(pl.spawn); return b && findPath(st, ship, b.x, b.y, null, grid) != null; });
}
// Last resort: open 5-square-wide sea lanes between the homes (straight through, kept symmetric).
function carveSeaLanes(st) {
  const { W, H } = st;
  const open = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) { st.land[y * W + x] = 0; if (st.ice) st.ice[y * W + x] = 0; } };
  const mid = pl => ({ x: Math.round((pl.home.x0 + pl.home.x1) / 2), y: Math.round((pl.home.y0 + pl.home.y1) / 2) });
  const rows = new Set(st.players.map(pl => mid(pl).y));
  for (const y of rows) for (let x = 0; x < W; x++) for (let d = -2; d <= 2; d++) open(x, y + d);
  if (st.players.length > 2) {
    const cols = new Set(st.players.map(pl => mid(pl).x));
    if (st.players.length === 3) cols.add(Math.floor(W / 2)).add(W - 1 - Math.floor(W / 2));
    for (const x of cols) for (let y = 0; y < H; y++) for (let d = -2; d <= 2; d++) open(x + d, y);
  }
}
// Map symmetry for fair maps: the mirror images of a square (the first is the square itself), which
// player owns the home each image falls in, how many parts the map splits into, and the section to place in.
function symmetry(st) {
  const { W, H } = st, n = st.players.length;
  if (n === 4) return {
    parts: 4, players: [0, 1, 2, 3], section: { x0: 0, y0: 0, x1: Math.floor(W / 2) - 1, y1: Math.floor(H / 2) - 1 },
    images: (x, y) => [[x, y], [W - 1 - x, y], [W - 1 - x, H - 1 - y], [x, H - 1 - y]],
  };
  return { parts: 2, players: [0, 1], section: { x0: 0, y0: 0, x1: Math.floor(W / 2) - 1, y1: H - 1 }, images: (x, y) => [[x, y], [W - 1 - x, y]] };
}
function addDeposit(st, type, x, y, reserves) {
  const dep = { id: 'd' + st.nextId++, x, y, type, reserves, max: reserves };
  st.deposits.push(dep);
  return dep;
}

// RTS · a new match. The map comes from the game's map generator (sizes, map types, mirrored homes,
// oil deposits: js/engine/mapgen.js), so every map type works; then each player gets an Admiralty on
// their home deposit, two workers and two warships.
import { newMap } from '../engine/mapgen.js';
import { clearance } from './map.js';
import { addUnit, addBase, TEAM_COLORS } from './sim.js';
import { START_MONEY, START_OIL, MARKET, RESERVES_K, AI_BONUS } from './data.js';
import { newResearch } from './tech.js';
import { eventsSetup } from './events.js';

// cfg: { size, mapType, seed, mirror, fog, victory, players: [{ name, seat: 'human'|'ai', faction, difficulty, personality, commander }] }
// cfg.scenario (a campaign mission): { W, H, land, deposits: [{ id, x, y, type, reserves }], build(G) } instead of a
// generated map; nobody gets anything to start with (build() places it all), and each player's commander is
// cfg.players[i].cmd = { id, level }.
export function newMatch(cfg) {
  if (cfg.scenario) return scenarioMatch(cfg);
  const n = Math.max(2, Math.min(4, cfg.players?.length || 2));
  const seed = Number.isInteger(cfg.seed) ? cfg.seed : Math.floor(Math.random() * 1e9);
  const st = newMap({ size: cfg.size || 'small', mapType: cfg.mapType || 'classic', players: n, seed, mirror: cfg.mirror !== false,
    seats: (cfg.players || []).map(p => ({ seat: p.seat === 'ai' ? 'ai' : 'human', faction: p.faction || 'navy', commander: p.commander, level: p.level, mastery: p.mastery, difficulty: p.difficulty, personality: p.personality })),
    commanderLevel1: !!cfg.commanderLevel1 });
  const m = { W: st.W, H: st.H, land: Uint8Array.from(st.land), seed, mapType: st.mapType || cfg.mapType,
    deposits: st.deposits.map(d => ({ id: d.id, x: d.x + 0.5, y: d.y + 0.5, type: d.type, reserves: d.reserves * RESERVES_K, max: d.max * RESERVES_K })) };
  m.clr = clearance(m);
  const G = {
    cfg: { ...cfg, seed }, gameId: `${seed}-${Date.now().toString(36)}`, m, t: 0, paused: false, speed: 1, nextId: 1, over: false, winner: null,
    market: { price: MARKET.basePrice },
    players: Array.from({ length: n }, (_, i) => {
      const c = cfg.players?.[i] || {}, side = c.faction || 'navy';
      return { id: i, name: c.name || `Player ${i + 1}`, side, color: TEAM_COLORS[i], ai: c.seat === 'ai', human: c.seat !== 'ai', difficulty: c.difficulty || 'normal',
        personality: c.personality || 'balanced', cmd: st.players[i].commander || null, profile: c.profile || null, research: newResearch(), money: START_MONEY + (c.seat === 'ai' ? AI_BONUS[c.difficulty]?.money || 0 : 0), oil: START_OIL, home: st.players[i].home, allies: [] };
    }),
    units: [], structs: [], shots: [], fx: [], msgs: [], reveals: [], slicks: [], storms: [], fog: [], fields: [], ev: eventsSetup(cfg.events),
    vis: Array.from({ length: n }, () => new Uint8Array(m.W * m.H)), explored: Array.from({ length: n }, () => new Uint8Array(m.W * m.H)), visT: 0,
  };
  // teams (an online lobby, or the New game page): seats with the same team number are allies, share sight and win together
  if (Array.isArray(cfg.teams)) for (const P of G.players) { const t = cfg.teams[P.id]; if (t) P.allies = G.players.filter(Q => Q.id !== P.id && cfg.teams[Q.id] === t).map(Q => Q.id); }
  for (const P of G.players) {
    const dep = m.deposits.find(d => d.id === st.capitals[P.id]);
    const hq = addBase(G, P.id, dep, { capital: true });
    // (the rally point and the first ships go out toward the middle of the map)
    const ang = Math.atan2(m.H / 2 - hq.y, m.W / 2 - hq.x), at = (r, da) => [hq.x + Math.cos(ang + da) * r, hq.y + Math.sin(ang + da) * r];
    hq.rally = { x: at(3.5, 0)[0], y: at(3.5, 0)[1] };
    const side = P.side, worker = side === 'navy' ? 'survey' : 'prospector', light = side === 'navy' ? 'patrol' : 'skiff', mid = side === 'navy' ? 'corvette' : 'gunboat';
    for (const [type, r, da] of [[worker, 2.2, -0.6], [worker, 2.2, 0.6], [light, 3.6, -0.4], [mid, 3.6, 0.4]]) {
      const [x, y] = at(r, da), u = addUnit(G, P.id, type, x, y, ang);
      if (m.clr[(y | 0) * m.W + (x | 0)] < 1) { u.x = hq.x + Math.cos(ang) * 1.5; u.y = hq.y + Math.sin(ang) * 1.5; }
    }
  }
  return G;
}

function scenarioMatch(cfg) {
  const S = cfg.scenario, n = cfg.players.length, seed = cfg.seed || 1;
  const m = { W: S.W, H: S.H, land: Uint8Array.from(S.land), seed, mapType: S.mapType || 'classic',
    deposits: (S.deposits || []).map(d => ({ ...d, reserves: d.reserves * RESERVES_K, max: d.reserves * RESERVES_K })) };
  m.clr = clearance(m);
  const G = {
    cfg: { ...cfg, seed }, gameId: `${seed}-${Date.now().toString(36)}`, m, t: 0, paused: false, speed: 1, nextId: 1, over: false, winner: null,
    market: { price: MARKET.basePrice },
    players: cfg.players.map((c, i) => ({ id: i, name: c.name || `Player ${i + 1}`, side: c.faction || 'navy', color: c.color || TEAM_COLORS[i], ai: c.seat === 'ai', human: c.seat === 'human',
      difficulty: c.difficulty || 'normal', personality: c.personality || 'balanced', cmd: c.cmd || null, research: newResearch(), money: c.money ?? START_MONEY, oil: c.oil ?? START_OIL, home: null, allies: c.allies || [] })),
    units: [], structs: [], shots: [], fx: [], msgs: [], reveals: [], slicks: [], storms: [], fog: [], fields: [], ev: eventsSetup(cfg.events),
    vis: Array.from({ length: n }, () => new Uint8Array(m.W * m.H)), explored: Array.from({ length: n }, () => new Uint8Array(m.W * m.H)), visT: 0,
  };
  S.build?.(G);
  return G;
}

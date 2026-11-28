// One computer-vs-computer real-time match for the Balance lab (worker.js) and tools/simulate.mjs.
// Seat k plays at map position (k + game) % players, so no seat's position skews the results.
// onMinute(minute) is called as the game clock passes each minute.
import { newMatch } from '../rts/world.js';
import { step } from '../rts/sim.js';
import { aiStep } from '../rts/ai.js';
import { UNITS } from '../rts/data.js';
import { MAP_TYPE_ORDER } from '../data/maps.js';

const DT = 1 / 20; // (a little coarser than the screen's 1/30: the games run faster, the results barely change)
export function playOne(o, g, onMinute) {
  const n = o.seats.length, shift = g % n; // (seat k plays at map position (k + shift) % n)
  const seats = o.seats.map((s, k) => {
    const faction = s.faction === 'random' ? (Math.random() < 0.5 ? 'navy' : 'tide') : s.faction || 'navy';
    return { seat: 'ai', faction, difficulty: s.difficulty || 'normal', personality: s.personality === 'random' ? undefined : s.personality, commander: s.commander === 'none' ? null : s.commander || 'auto', level: s.level ?? undefined, labSeat: k };
  });
  const players = Array.from({ length: n }, (_, pos) => seats[(pos - shift + n) % n]);
  const mapType = o.mapType === 'random' ? MAP_TYPE_ORDER[Math.floor(Math.random() * MAP_TYPE_ORDER.length)] : o.mapType;
  const seed = (o.seed + g * 7919) % 1e9;
  const G = newMatch({ size: o.size, mapType, seed, mirror: true, fog: o.fog, events: o.events, victory: { postoil: true }, players });
  const cap = o.maxMinutes * 60, steps = Math.round(1 / DT);
  let minute = 0, peak = G.players.map(() => 0);
  while (!G.over && G.t < cap) {
    for (let i = 0; i < steps && !G.over; i++) { step(G, DT); for (const P of G.players) if (P.ai) aiStep(G, P.id, DT); }
    G.players.forEach((P, i) => { peak[i] = Math.max(peak[i], G.units.filter(u => u.team === i && !UNITS[u.type].worker).length); });
    if (Math.floor(G.t / 60) !== minute) { minute = Math.floor(G.t / 60); onMinute?.(minute); }
  }
  const winners = G.over ? new Set([G.winner, ...(G.players[G.winner]?.allies || [])]) : new Set();
  return {
    settings: { size: o.size, mapType, events: o.events, fog: o.fog, players: n, seed },
    minutes: Math.round(G.t / 6) / 10, how: G.over ? (/Post-Oil/.test(G.how) ? 'postoil' : 'conquest') : 'time',
    players: G.players.filter(P => !P.neutral).map((P, pos) => {
      const t = G.tally?.[pos] || { built: {}, lost: {} };
      return { seat: players[pos].labSeat, pos, faction: P.side, commander: P.cmd?.id || null, level: P.cmd?.level || 0, difficulty: P.difficulty,
        won: winners.has(pos), out: !!P.out, bases: G.structs.filter(s => s.team === pos && s.type === 'base').length, peakFleet: peak[pos], built: t.built, lost: t.lost };
    }),
  };
}

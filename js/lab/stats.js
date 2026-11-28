// The Balance lab's numbers: from a list of game records (worker.js) to win rates by faction, commander
// and seat, how games end and how long they take, and what each ship type did (built, lost, and how often
// the side building it won).
export function aggregate(recs) {
  const A = { games: recs.length, minutes: 0, how: { conquest: 0, postoil: 0, time: 0 }, faction: {}, commander: {}, seat: {}, pos: {}, ships: {} };
  const bump = (obj, k, won) => { const o = (obj[k] ??= { games: 0, wins: 0 }); o.games++; if (won) o.wins++; };
  for (const r of recs) {
    A.minutes += r.minutes; A.how[r.how] = (A.how[r.how] || 0) + 1;
    for (const p of r.players) {
      bump(A.faction, p.faction, p.won); bump(A.commander, p.commander || 'none', p.won); bump(A.seat, 'Seat ' + (p.seat + 1), p.won); bump(A.pos, 'Position ' + (p.pos + 1), p.won);
      for (const [t, n] of Object.entries(p.built || {})) { const s = (A.ships[t] ??= { built: 0, lost: 0, games: 0, wins: 0 }); s.built += n; s.games++; if (p.won) s.wins++; }
      for (const [t, n] of Object.entries(p.lost || {})) { const s = (A.ships[t] ??= { built: 0, lost: 0, games: 0, wins: 0 }); s.lost += n; }
    }
  }
  A.avgMinutes = recs.length ? A.minutes / recs.length : 0;
  return A;
}

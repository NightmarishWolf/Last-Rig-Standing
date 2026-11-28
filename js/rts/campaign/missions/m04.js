// ============================================================
// NAVY · MISSION 4 · DRIFTWOOD (real time)
// The Fenwick Isles, June 2061. Vance traces the convoy raiders to Driftwood, a Tide raft town, and
// orders it burned. Ortiz's marines could take it instead. Teaches: scouting, Navy supply (and the
// Supply Ship), the Tide, attacking a base's platforms and central rig, commander powers.
// The choice: burn Driftwood (destroy its rig) or take it (Beach Landing). Both win.
// Secondary: On the Clock (par), Well Supplied (no ship ever low on supplies), No Losses.
// Hidden: Taken, Not Burned (capture Driftwood).
// Supply: an armed ship that's out of your bases' claims and more than SUPPLY_R squares from the Supply Ship
// for LOW_AFTER seconds runs low: it hits for 60% until it's back in reach.
// ============================================================
import { coords, ortiz, sato, vance, lio, foundAt, baseOf, plat, sailTo, ROUND_S, mins } from '../kit.js';
import { inClaim, platsOf, basesOf } from '../../sim.js';
import { UNITS } from '../../data.js';

const K = 4, { at, box } = coords(K);
const PAR = 240, DEADLINE = 480, SUPPLY_R = 9, HOME_R = 16, LOW_AFTER = 18, DOCK_EVERY = 3 * ROUND_S;
const ISLES = box(16, 0, 32, 11);

const dw = G => baseOf(G, 'D');
const working = G => { const b = dw(G); return b ? platsOf(G, b).filter(p => p.built >= 1) : []; };
const burned = G => !dw(G);
const taken = G => dw(G)?.team === 0;
const warships = (G, H) => H.mine(G).filter(u => u.type !== 'supply');

export default {
  id: 'navy-4', arc: 'navy', n: 4, rts: true,
  title: 'Driftwood', place: 'The Fenwick Isles', date: 'June 2061',
  faction: 'navy', commander: { id: 'ortiz', level: 1 },
  enemy: { faction: 'tide', name: 'Driftwood' },
  par: PAR, scale: K,
  start: { money: 500, oil: 40 },
  hide: ['world'],
  summary: "Vance has found the raiders' home: Driftwood, a raft town in the Fenwick Isles. His orders: burn it.",
  teaches: ['Scouting', 'Supply lines', 'The Tide', 'Attacking bases', 'Commander powers'],

  map: `
    ####...................####.......
    ###.................#########.....
    ###...............#####....###....
    ###..............###.........##...
    ##...............##...........#...
    ##......###.....###......D....##..
    ##.....####......##...........##..
    ###....###........................
    ###...............................
    ###..................##...###.....
    ###..................########.....
    ###...................#####.......
    ##................................
    ##.........##.....................
    ##........####.............##.....
    ##.......####.....##.....#####....
    ##...P....#......####....####.....
    ##.....C.........##.......#.......
    ##...A.C..........................
    ##................................
    ###S...C..........................
    ####..............................
    ########...........########.......
    ##################################`,
  props: G => { const p = at(25, 5); return [{ kind: 'rafttown', x: p.x, y: p.y, size: 7, burnt: burned(G), n: 12 }]; },

  setup(G, M, H, marks) {
    G.players[1].sees = true; // (Driftwood's lookouts know these waters)
    foundAt(G, M, H, 'A', marks.A[0], 0, { capital: true, type: 'medium', reserves: 90 });
    marks.C.forEach(([x, y], i) => H.unit(G, 0, 'corvette', x, y, { tag: 'cv' + (i + 1) }));
    H.unit(G, 0, 'patrol', ...marks.P[0], { tag: 'pk1' });
    H.unit(G, 0, 'supply', ...marks.S[0], { tag: 'supply' });
    // Driftwood: a Tide base (not their Admiralty, so marines can take it), its Tide grown out
    const b = foundAt(G, M, H, 'D', marks.D[0], 1, { level: 2, tideAge: 27, reserves: 120, hpK: 2 });
    b.noncombatant = true; // (nothing of yours shoots the town itself unless you order it: you might want to take it)
    plat(G, b, 'radar', -2, 0); plat(G, b, 'storage', 2, 2);
    H.unit(G, 1, 'skiff', b.x - 4, b.y + 4, { tag: 'sk1' });
    H.unit(G, 1, 'skiff', b.x + 3, b.y - 4, { tag: 'sk2' });
    H.unit(G, 1, 'gunboat', b.x + 5, b.y + 2, { tag: 'gb1' });
    M.track.push('sk1', 'sk2', 'gb1');
  },

  briefing: c => [
    vance("The convoy raiders have a home. A raft town called Driftwood, anchored somewhere in the Fenwick Isles. Three hundred of them, give or take."),
    vance("Every tanker we've lost this year was hit by boats out of Driftwood. It ends this week."),
    ortiz("Orders, Commodore?"),
    vance("Burn it.", 'stern'),
    ...(c.drilledBracken === false ? [vance("And Captain: Bracken was sentiment. This is a direct order.", 'stern')] : []),
  ],

  goals: {
    main: 'Stop the raids: burn Driftwood, or take it',
    lose: `Every warship lost, or Driftwood still stands after ${mins(DEADLINE)}`,
    deadline: DEADLINE,
    progress: (G, M) => { const b = dw(G); return b && !taken(G) && M.flags.found ? `rig ${Math.ceil(b.hp)}/${Math.round(b.max)} · ${working(G).length} platform${working(G).length === 1 ? '' : 's'}` : ''; },
  },
  secondary: [
    { id: 'clock', name: 'On the Clock', desc: 'Finish within {par}', done: (G, M, c) => c.time <= c.par, live: (G, M) => (M.wonAt ?? G.t) <= PAR },
    { id: 'supplied', name: 'Well Supplied', desc: 'No warship ever runs low on supplies', done: (G, M) => !M.flags.wentLow, live: (G, M) => !M.flags.wentLow },
    { id: 'nolosses', name: 'No Losses', desc: 'Lose no ships', done: (G, M, c) => c.shipsLost === 0, live: (G, M) => !M.flags.lostShip },
  ],
  clearAchievement: 'driftwood',

  steps: [
    {
      id: 'supply',
      say: [
        sato("The Fenwick Isles are a long way from any base of ours, Captain. That matters."),
        sato("Our ships draw supplies from our bases. Too long out of reach and they run low: they hit softer."),
        sato(`The Supply Ship carries the base with her: every ship within ${SUPPLY_R} squares of her stays supplied. Keep her with the squadron, and keep her alive. Tip: right-click her with the warships selected and they'll escort her.`),
      ],
      do: 'Take the squadron and the <b>Supply Ship</b> north-east toward the Fenwick Isles.',
      markers: [{ ...ISLES, label: 'The Fenwick Isles' }],
      check: (G, M, H) => warships(G, H).some(u => u.x >= 14 * K || u.y <= 12 * K),
    },
    {
      id: 'find',
      say: [sato("Driftwood's somewhere in the isles. The Picket Boat's Radar Ping (F) shows a patch of sea a long way out; or sail in and look.")],
      do: 'Find <b>Driftwood</b> in the Fenwick Isles. A Picket Boat\'s <b>Radar Ping (F)</b> scouts ahead.',
      spot: '[data-ability="ping"]',
      markers: [{ ...ISLES, label: 'Driftwood is in here' }],
      check: (G, M) => !!M.flags.found,
    },
    {
      id: 'platforms',
      say: [
        sato("There she is. Driftwood. Look at the size of it.", 'worried'),
        sato("That wash of colour around it is the Tide: their raft network. Their boats sail faster on it and patch themselves up. It's grown far enough that the town has a Raft Dock: it'll keep launching boats while it stands."),
        sato("She's got a Radar Mast up, so her boats will see us coming. Take the platforms down first."),
      ],
      do: 'Destroy Driftwood\'s <b>platforms</b>: right-click them to attack.',
      markers: G => working(G).map(p => ({ x: p.x, y: p.y, r: 1.4, label: p.type === 'radar' ? 'Radar Mast' : 'Storage Tank' })),
      check: G => working(G).length === 0 || burned(G) || taken(G),
    },
    {
      id: 'choice',
      say: [
        vance("Ortiz. Report.", 'stern'),
        ortiz("Driftwood's defences are down, Commodore. There are people on those rafts. Families."),
        vance("I know who's on those rafts. Burn it.", 'stern'),
        sato("...Captain. Our marines could take her instead. With her boats driven off, a Beach Landing would put the whole town in custody. Nobody burns.", 'worried'),
        sato("It's on the commander panel, bottom left: Beach Landing (N). Your call, sir."),
      ],
      do: 'Burn Driftwood (<b>right-click its rig</b> to shoot it down: nothing fires on the town by itself), or take it: drive its boats off, bring a ship within 3 squares, and use <b>🏖️ Beach Landing (N)</b> on it.',
      spot: '[data-power="beachlanding"]',
      markers: G => { const b = dw(G); return b && b.team === 1 ? [{ x: b.x, y: b.y, r: 2.2, label: 'Driftwood' }] : []; },
      check: G => burned(G) || taken(G),
    },
  ],

  triggers: [
    {
      id: 'found',
      when: (G, M, H) => { const b = dw(G); return !!b && (G.vis[0][(b.y | 0) * G.m.W + (b.x | 0)] || platsOf(G, b).some(p => G.vis[0][(p.y | 0) * G.m.W + (p.x | 0)])); },
      then: (G, M) => { M.flags.found = true; },
    },
    {
      id: 'low', when: (G, M) => !!M.flags.wentLow,
      say: [sato(`We've got ships running low on supplies: they're hitting softer. Get them back within ${SUPPLY_R} squares of the Supply Ship.`, 'worried')],
    },
    {
      id: 'supplyHit', when: (G, M, H) => { const s = H.get(G, 'supply'); return !s || s.hp < s.max * 0.5; },
      say: [sato("They're going for the Supply Ship! Without her, we're on our own out here.", 'worried')],
    },
  ],

  // supply, and who you've lost
  watch(G, M, H) {
    const sp = H.get(G, 'supply'), now = G.t, dt = now - (M.flags.lastWatch ?? now); M.flags.lastWatch = now;
    for (const u of warships(G, H)) {
      if (!UNITS[u.type].weapons.length) continue;
      const ok = inClaim(G, 0, u.x, u.y) || basesOf(G, 0).some(b => H.dist(u, b) <= HOME_R) || (sp && H.dist(u, sp) <= SUPPLY_R);
      u.away = ok ? 0 : (u.away || 0) + dt;
      u.dmgK = u.away >= LOW_AFTER ? 0.6 : 1;
      u.label = u.dmgK < 1 ? `${UNITS[u.type].name} (low on supplies)` : undefined;
      if (u.dmgK < 1) M.flags.wentLow = true;
    }
    const ids = new Set(H.mine(G).map(u => u.id)); for (const id of M.flags.had || []) if (!ids.has(id)) M.flags.lostShip = true; M.flags.had = [...ids];
  },

  // Driftwood's boats guard their town: anything of yours within 20 squares gets chased; otherwise they sit on
  // their Tide and heal. The Raft Dock launches a skiff every 3 rounds while fewer than 3 boats are left.
  tick(G, M, H, dt) {
    const b = dw(G);
    if (!b || b.team !== 1) return;
    M.flags.thinkT = (M.flags.thinkT || 0) - dt;
    if (M.flags.thinkT > 0) return;
    M.flags.thinkT = 0.5;
    const mine = H.mine(G).filter(u => H.dist(u, b) <= 20);
    const boats = G.units.filter(u => u.team === 1);
    for (const k of boats) {
      const foe = mine.sort((a, c) => H.dist(k, a) - H.dist(k, c))[0];
      if (foe) { if (k.order.type !== 'attack' || k.order.target !== foe.id) k.order = { type: 'attack', target: foe.id }; }
      else if (H.dist(k, b) > 6) sailTo(G, k, b.x + (k.id % 3) - 1, b.y + 3);
    }
    M.flags.dockT = (M.flags.dockT || 0) + 0.5;
    if (M.flags.found && M.flags.dockT >= DOCK_EVERY && boats.length < 3) {
      M.flags.dockT = 0;
      const p = H.fogSpot(G, b, 3, { x0: b.x - 6, y0: b.y - 6, x1: b.x + 6, y1: b.y + 6 }) || { x: b.x + 2, y: b.y + 2 };
      const s = H.unit(G, 1, 'skiff', p.x, p.y, { tag: 'dock' + G.nextId });
      M.track.push(s.tag);
      H.say(G, [sato("The Raft Dock's launched another boat.", 'worried')]);
    }
  },

  won: G => burned(G) || taken(G),
  onWin: (G, M, H) => {
    M.flags.outcome = taken(G) ? 'taken' : 'burned';
    H.say(G, M.flags.outcome === 'burned' ? [
      sato("Driftwood's burning, Captain. The whole town. People are going into the water.", 'worried'),
      ortiz("Get every boat we have in there. Pull out everyone we can reach.", 'stern'),
      vance("Good work, Ortiz. That's one.", 'pleased'),
      sato("...Aye, sir. Boats away.", 'worried'),
    ] : [
      sato("Marines report Driftwood secure. Three hundred and twelve people in custody. Nobody hurt.", 'pleased'),
      vance("I gave you an order, Captain.", 'stern'),
      ortiz("You'll have my report, Commodore. The raids are over. Nobody had to burn for it."),
      vance("Do it again and I'll have your command.", 'stern'),
      lio("You're the one who didn't burn us.", 'stern'),
      lio("Mother Ruiz will hear about that. Whether you want her to or not."),
    ]);
  },
  achievementsOnWin: G => (taken(G) ? ['taken-not-burned'] : []),
  choices: G => ({ driftwood: taken(G) ? 'taken' : 'burned' }),
  lost: (G, M, H) => warships(G, H).length === 0 || G.t > DEADLINE,
  onLose: (G, M, H) => H.say(G, [vance(warships(G, H).length ? "Driftwood is still there and so are the raiders. I'll send someone who can finish a job." : "Your squadron's gone, Captain. Driftwood's still there.", 'stern')]),
};

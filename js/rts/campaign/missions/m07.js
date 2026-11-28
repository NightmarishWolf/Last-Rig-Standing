// ============================================================
// NAVY · MISSION 7 · BRACKEN (real time)
// Bracken Bank, November 2061. The Council raises the quotas and orders Bracken Bank drilled at last: its
// richest deposit lies under Bracken Point's fishing grounds. Ortiz has to pump the quota while Mother Ruiz
// (the skirmish AI: Hard, tycoon) races him for the bank's oil.
// The choice: clear the village now (the deposit opens at once; Maren's people join Ruiz), or give them time
// (escort their fishing boats out west; the deposit opens when they're gone). Mission 2's choice decides how
// Maren greets him. Hidden: Four Generations (every boat gets out).
// Win: pump the quota from the bank. Lose: your Admiralty lost, or the deadline.
// ============================================================
import { coords, ortiz, sato, vance, ruiz, maren, council, foundAt, baseOf, lost, plat, freeDeposit, spawn, sailTo, trickle, ROUND_S, mins } from '../kit.js';
import { pumpOf } from '../../sim.js';

const K = 3, { at, box } = coords(K), R = ROUND_S;
const PAR = 25 * R, DEADLINE = 30 * R, QUOTA = 900, EARLY = 18 * R, BUDGET = 150, CHOICE_AT = 2 * R, WAIT = 6 * R;
const BANK = box(14, 6, 46, 30), EXIT = box(0, 28, 1, 35), VILLAGE = at(20, 35);

const pumped = M => Math.floor(M.flags.pumped || 0);
const inBank = e => e.x >= BANK.x0 && e.x <= BANK.x1 && e.y >= BANK.y0 && e.y <= BANK.y1;
const bankRigs = G => G.structs.filter(s => s.team === 0 && s.built >= 1 && (s.type === 'base' || s.type === 'wellhead') && inBank(s));
const waiting = M => M.picked?.bracken === 'time';
const greedy = M => !!M.choices.drilledBracken;

export default {
  id: 'navy-7', arc: 'navy', n: 7, rts: true,
  title: 'Bracken', place: 'Bracken Bank', date: 'November 2061',
  faction: 'navy', commander: { id: 'ortiz', level: 4 },
  enemy: { faction: 'tide', name: '"Mother" Ruiz', ai: { difficulty: 'normal', personality: 'tycoon', holdUntil: 240, maxUnits: 18 }, cmd: { id: 'ruiz', level: 3 }, money: 1000, oil: 60 },
  par: PAR, scale: K,
  parBonus: (G, M) => (waiting(M) ? 6 * R : 0), // (giving the village time costs time the clearing path doesn't)
  start: { money: 1300, oil: 50 },
  hide: [],
  summary: 'The Council wants Bracken Bank drilled, village or no village. Ruiz wants its oil too.',
  teaches: ['Quotas', 'Racing for oil', 'Escorting the defenceless'],

  map: `
    ..............................................................
    ..............................................................
    ............................##.......................##.......
    ...........................###.....................####.......
    ..........................###......................###........
    .........##.................#.......................#.........
    .......####...................................................
    ......#####...................................................
    .....#####........................d.....................B.....
    .....####..................................##.................
    .......#..............d...................#####...............
    ........................................#######...............
    ......................................#######.................
    ........S................#...........#######..................
    ........................#####.........#####...................
    ......c....X............#####.........###.....................
    ......................#..###..................................
    .....................###......................................
    ........A.............###.....................................
    ..............................................................
    ...........D..................................................
    ......c.......................................................
    ...........D....................d...........d.................
    ..............................................................
    ....###..S....................................................
    ...####.......................................................
    ..#####.......................................................
    .#####........................................................
    ................d.............##........................C.....
    .............................###..............................
    .............................#................................
    ..............................................................
    ....................R.........................................
    ...................f............................###...........
    ................f.......f......................####...........
    ..................#####........................####...........
    ..........#################...................###.............
    ...##############################.............................
    ######################################........................
    ###########################################...................
    ##########################################################....
    ##############################################################`,
  props: (G, M) => [{ kind: 'village', x: VILLAGE.x, y: VILLAGE.y, size: 5, label: M.flags.burned ? 'Bracken Point (burnt)' : 'Bracken Point', burnt: !!M.flags.burned },
    ...(!M.flags.boatsSpawned && !M.flags.burned ? [{ kind: 'boats', x: VILLAGE.x, y: VILLAGE.y - 5, size: 5 }] : [])],

  setup(G, M, H, marks) {
    const F = M.flags;
    const A = foundAt(G, M, H, 'A', marks.A[0], 0, { capital: true, level: 2, type: 'rich', reserves: 260, hpK: 1.5 }); plat(G, A, 'gun', 2, -2); // (the Admiralty's forward base: built to take a raid)
    const B = foundAt(G, M, H, 'B', marks.B[0], 1, { capital: true, level: 2, tideAge: 27, type: 'rich', reserves: 220, hpK: 2 }); plat(G, B, 'gun', -2, 2);
    const C = foundAt(G, M, H, 'C', marks.C[0], 1, { level: 2, tideAge: 27 });
    if (greedy(M)) foundAt(G, M, H, 'Kr', at(27, 33), 1, { tideAge: 18 }); // (Bracken's friends: a raft-town at the village's door)
    marks.d.forEach((p, i) => freeDeposit(G, H, M, 'bank' + i, p, i % 2 ? 'medium' : 'small', 120));
    F.richAt = marks.R[0];
    H.unit(G, 0, 'cruiser', ...marks.X[0], { tag: 'ca1', name: 'Resolute' });
    marks.D.forEach(([x, y], i) => H.unit(G, 0, 'destroyer', x, y, { tag: 'dd' + (i + 1) }));
    marks.c.forEach(([x, y], i) => H.unit(G, 0, 'corvette', x, y, { tag: 'cv' + (i + 1) }));
    marks.S.forEach(([x, y], i) => H.unit(G, 0, 'survey', x, y, { tag: 'sv' + (i + 1) }));
    for (const t of ['destroyer_program', 'modular_platforms', 'crew_quarters']) G.players[0].research.done[t] = true;
    F.boatSpots = marks.f;
    const t = (type, b, dx, dy) => { const u = H.unit(G, 1, type, b.x + dx * K, b.y + dy * K, { locked: type !== 'prospector' }); if (u.locked) u.order = { type: 'hold' }; return u; }; // (guards stay home)
    t('gunboat', B, -3, 1); t('skiff', B, -2, 3); t('prospector', B, 1, 2); t('gunboat', C, -3, 0); t('skiff', C, 2, -2);
  },

  briefing: c => [
    council("Captain Ortiz. The Allocation Council has revised the northern quotas upward by eleven percent."),
    council("Bracken Bank will be surveyed, drilled and brought into production. You will deliver the first quota from it."),
    ortiz("The bank's richest deposit lies under Bracken Point's fishing grounds. There's a village there.", 'worried'),
    council("We are aware of the village, Captain."),
    vance("You heard them. The bank's yours. Ruiz will be racing you for every barrel, so don't stand about.", 'stern'),
    ...(c.drilledBracken ? [sato("Sir... after last spring, Maren Holt won't be pleased to see our flag again.", 'worried')] : [sato("Maren Holt remembers we left her grounds alone last spring, sir. That might count for something.")]),
  ],

  goals: {
    main: `Pump ${QUOTA} oil from Bracken Bank`,
    lose: `Your Admiralty is lost, or the quota isn't met within ${mins(DEADLINE)}`,
    deadline: DEADLINE,
    progress: (G, M) => `quota ${Math.min(QUOTA, pumped(M))}/${QUOTA} · ${bankRigs(G).length} rig${bankRigs(G).length === 1 ? '' : 's'} on the bank`,
  },
  secondary: [
    { id: 'early', name: 'Ahead of Quota', desc: `Meet the quota within ${mins(EARLY)}`, done: (G, M) => (M.wonAt ?? G.t) <= EARLY, live: G => G.t <= EARLY },
    { id: 'market', name: 'Brine Market', desc: "Clear Ruiz's base, Brine Market", done: G => lost(G, 'B', 1), live: () => true },
    { id: 'rigs', name: 'Held', desc: 'Lose no rig you found on the bank', done: (G, M) => !M.flags.rigLost, live: (G, M) => !M.flags.rigLost },
  ],
  clearAchievement: 'bracken',

  steps: [
    {
      id: 'survey',
      say: [sato("Survey Ships first, sir. Found rigs on the bank's deposits: every barrel they pump counts toward the quota. A Wellhead on a deposit inside a rig's claim counts too.")],
      do: 'Send your <b>Survey Ships</b> onto Bracken Bank and <b>found rigs</b> on its deposits (right-click a deposit).',
      markers: [{ ...BANK, label: 'Bracken Bank' }],
      check: G => bankRigs(G).length >= 1 || G.t >= 6 * R,
    },
    {
      id: 'quota',
      do: (G, M) => `Pump the quota: <b>${pumped(M)}/${QUOTA}</b> oil from the bank so far, from ${bankRigs(G).length} rig${bankRigs(G).length === 1 ? '' : 's'}.`
        + (waiting(M) && (M.flags.boats || []).some(t => G.units.some(u => u.tag === t)) ? ' Escort Bracken Point\'s fishing boats out to the <b>west edge</b>.' : ''),
      markers: (G, M) => [{ ...BANK, label: 'Bracken Bank' }, ...(waiting(M) && !M.flags.boatsDone ? [{ ...EXIT, label: 'Out' }] : [])],
      check: () => false,
    },
  ],

  triggers: [
    { id: 'race', when: G => G.structs.some(s => s.team === 1 && s.type === 'base' && inBank(s)), say: [sato("Ruiz has a raft-town on the bank now, sir. Every rig she founds is oil we don't get.", 'worried')] },
    { id: 'half', when: (G, M) => pumped(M) >= QUOTA / 2, say: [sato("Halfway to quota, sir.", 'pleased')] },
    { id: 'rigLost', when: (G, M) => !!M.flags.rigLost, say: [sato("We've lost a rig on the bank!", 'worried')] },
    { id: 'boatLost', when: (G, M) => (M.flags.boatsLost || 0) >= 1, say: [maren("One of my boats is gone, Captain. You said you'd see us out.", 'stern')] },
    {
      id: 'asked', when: G => G.t >= CHOICE_AT,
      say: (G, M) => [
        council("Captain. Bracken Point stands on the bank's richest deposit. Clear it."),
        ...(greedy(M)
          ? [maren("So that's how it ends. You took our grounds last spring, and now you've come for our houses.", 'stern'), maren("Give us a few days to get the boats out. Or don't. I can't stop you.", 'stern')]
          : [maren("Captain Ortiz. You left our grounds alone once. I'm asking you to remember that.", 'worried'), maren("Give us a few days. We'll take the boats and go. Nobody has to burn.", 'worried')]),
        sato("Sir, if we wait, the deposit sits idle and Ruiz gets a head start on the rest of the bank.", 'worried'),
        { ...ortiz("...", 'worried'), choice: { id: 'bracken', options: [{ id: 'clear', label: 'Clear the village now' }, { id: 'time', label: 'Give them time to leave' }] } },
      ],
    },
  ],

  onChoice(G, M, H, id, opt) {
    if (id !== 'bracken') return;
    if (opt === 'clear') {
      M.flags.burned = true; openRich(G, M, H);
      spawn(G, M, H, 1, ['skiff', 'skiff', 'gunboat'], box(12, 28, 30, 33));
      H.say(G, [sato("Bracken Point is... it's burning, sir.", 'worried'), maren("Remember this, Captain. Every one of us will.", 'stern'), ruiz("Maren's people are mine now, Ortiz. You sent them to me.", 'stern')]);
    } else {
      M.flags.waitFrom = G.t;
      H.say(G, [ortiz("Maren. Get your boats ready. We'll see you out to the west.", 'stern'), council("This delay is noted, Captain."), maren("...Thank you.", 'worried')]);
    }
  },

  watch(G, M) {
    const n = bankRigs(G).length; if (n < (M.flags.rigsHad || 0)) M.flags.rigLost = true; M.flags.rigsHad = n;
  },

  tick(G, M, H, dt) {
    const F = M.flags;
    trickle(G, 0, BUDGET, dt);
    F.pumped = (F.pumped || 0) + bankRigs(G).reduce((t, s) => t + pumpOf(G, s), 0) * dt;
    if (!waiting(M) || F.boatsDone) return;
    // the village's boats sail for the west edge, and are gone there
    if (!F.boatsSpawned) {
      F.boatsSpawned = true;
      F.boats = F.boatSpots.map(([x, y], i) => { const b = H.unit(G, 0, 'refugee', x, y, { tag: 'boat' + i, locked: true, speedK: 0.7, name: ['The Kittiwake', 'The Fourth Gen', 'The Holt'][i] }); b.free = true; b.noncombatant = true; return b.tag; });
    }
    for (const tag of F.boats) {
      const b = H.get(G, tag);
      if (!b) { if (!(F.gone || []).includes(tag) && !(F.dead || []).includes(tag)) { (F.dead ||= []).push(tag); F.boatsLost = (F.boatsLost || 0) + 1; } continue; }
      sailTo(G, b, 0.8, (EXIT.y0 + EXIT.y1) / 2);
      if (b.x <= EXIT.x1) { H.remove(G, b); (F.gone ||= []).push(tag); }
    }
    if (F.boats.every(t => !H.get(G, t))) {
      F.boatsDone = G.t; openRich(G, M, H);
      H.say(G, F.boatsLost ? [maren("That's what's left of us out, Captain. Drill your bank.", 'stern')]
        : [maren("All three boats out, every soul aboard. Four generations on this water, Captain. We'll find another.", 'worried'), ortiz("I'm sorry, Maren.", 'worried'), maren("I know you are. That's why I'm still talking to you.")]);
    } else if (G.t >= F.waitFrom + WAIT && !F.richOpen) {
      openRich(G, M, H); H.say(G, [council("The Council's patience is exhausted, Captain. The deposit is open. Proceed.")]);
    }
  },

  won: (G, M) => pumped(M) >= QUOTA,
  onWin: (G, M, H) => H.say(G, [
    sato("That's the quota, sir. Tankers are loading at the bank.", 'pleased'),
    council("The quota is met. The Council is satisfied."),
    ...(M.flags.burned
      ? [ortiz("Satisfied.", 'stern'), vance("Don't look like that, Captain. The lights stay on in eleven cities because of this bank.", 'stern')]
      : [vance("You lost the Council days of oil being sentimental, Captain. They noticed.", 'stern'), ortiz("Then they can notice that nobody died for it.", 'stern')]),
  ]),
  achievementsOnWin: (G, M) => (waiting(M) && (M.flags.gone || []).length === 3 ? ['four-generations'] : []),
  choices: (G, M) => ({ bracken: M.flags.burned ? 'cleared' : 'evacuated', boatsOut: (M.flags.gone || []).length }),
  lost: G => lost(G, 'A', 0) || G.t > DEADLINE,
  onLose: (G, M, H) => H.say(G, [council("The quota has not been met. Captain Ortiz is relieved of command.")]),
};

// the rich deposit under the fishing grounds opens
function openRich(G, M, H) {
  if (M.flags.richOpen) return;
  M.flags.richOpen = G.t;
  freeDeposit(G, H, M, 'rich', M.flags.richAt, 'rich', 200);
}

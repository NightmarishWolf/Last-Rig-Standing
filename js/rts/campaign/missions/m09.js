// ============================================================
// NAVY · MISSION 9 · OPEN WATER (real time)
// The Long Reach, March 2062. The Navy's battle line meets Mother Ruiz's armada in open water. Vance holds
// the line with his carriers (they fight on their own: you can't command them); Ortiz's squadron has to
// break through and sink Ruiz's three Brood Rafts, her moving shipyards (each launches a boat now and then).
// Ruiz is the skirmish AI at its strongest so far (Hard, conqueror), with her Leviathan.
// Partway in, Nyx calls Ortiz with the truth: Vance has been buying from him for a year, and last week he
// bought the location of Ruiz's home raft. A choice: tell Vance you know, or keep it to yourself.
// Hidden: Line Breaker (every Brood Raft sunk, no capital ship lost).
// Win: sink the three Brood Rafts. Lose: the Indomitable sunk, or the deadline.
// ============================================================
import { coords, ortiz, sato, vance, ruiz, nyx, foundAt, plat, trickle, ROUND_S, mins } from '../kit.js';
import { UNITS } from '../../data.js';

const K = 3, { at } = coords(K), R = ROUND_S;
const PAR = 24 * R, DEADLINE = 32 * R, SWIFT = 20 * R, NYX_AT = 10 * R, BUDGET = 200, BROOD_EVERY = 40;
const broods = G => G.units.filter(u => u.brood);
const vanceTags = ['indomitable', 'vd1', 'vd2'];

export default {
  id: 'navy-9', arc: 'navy', n: 9, rts: true,
  title: 'Open Water', place: 'The Long Reach', date: 'March 2062',
  faction: 'navy', commander: { id: 'ortiz', level: 5 },
  enemy: { faction: 'tide', name: '"Mother" Ruiz', ai: { difficulty: 'normal', personality: 'conqueror', holdUntil: 60, maxUnits: 30 }, cmd: { id: 'ruiz', level: 7 }, money: 1000, oil: 100 },
  par: PAR, scale: K,
  start: { money: 1400, oil: 60 },
  hide: [],
  summary: "The battle line meets Ruiz's armada in open water. Break it.",
  teaches: ['Fleet battles', 'Fighting beside allies you don\'t command', 'Choosing what you know'],

  map: `
    ................................................
    ................................................
    ................................................
    ................................................
    ............................................T...
    ................................................
    ............c.....................B.............
    ................................................
    ................................................
    .........C......................................
    ....v...........................................
    ................................................
    ............D...................................
    ...V............................................
    ..........................................M.....
    ........L.............................B.........
    ................................................
    ................................................
    ....v...........................................
    .........D......................................
    ................................................
    ................................................
    ............c...................................
    ................................................
    ..................................B.............
    ................................................
    ............................................T...
    ................................................
    ................................................
    ................................................`,

  setup(G, M, H, marks) {
    foundAt(G, M, H, 'A', at(2, 4), 0, { capital: true, level: 2, type: 'rich', reserves: 240 });
    const Rb = foundAt(G, M, H, 'R', marks.T[0], 1, { capital: true, level: 3, tideAge: 36, type: 'rich', reserves: 240 }); plat(G, Rb, 'gun', -2, 2);
    foundAt(G, M, H, 'R2', marks.T[1], 1, { level: 2, tideAge: 27 });
    // Vance's line: they fight on their own from where they stand
    H.unit(G, 0, 'carrier', ...marks.V[0], { tag: 'indomitable', name: 'Indomitable', locked: true }).free = true;
    marks.v.forEach(([x, y], i) => { const d = H.unit(G, 0, 'destroyer', x, y, { tag: 'vd' + (i + 1), locked: true, name: "Vance's destroyer" }); d.free = true; });
    for (const t of vanceTags) { const u = H.get(G, t); if (u) u.order = { type: 'hold' }; }
    // Ortiz's squadron
    H.unit(G, 0, 'cruiser', ...marks.C[0], { tag: 'resolute', name: 'Resolute' });
    marks.D.forEach(([x, y], i) => H.unit(G, 0, 'destroyer', x, y, { tag: 'dd' + (i + 1) }));
    marks.c.forEach(([x, y], i) => H.unit(G, 0, 'corvette', x, y, { tag: 'cv' + (i + 1) }));
    H.unit(G, 0, 'landingcraft', ...marks.L[0], { tag: 'lc1' });
    H.unit(G, 0, 'cruiser', at(9, 25).x, at(9, 25).y, { tag: 'ca2', name: 'Steadfast' });
    H.unit(G, 0, 'destroyer', at(12, 16).x, at(12, 16).y, { tag: 'dd3' });
    for (const t of ['destroyer_program', 'guided_missiles', 'modular_platforms', 'crew_quarters', 'cruiser_program']) G.players[0].research.done[t] = true;
    M.flags.caps = H.mine(G).filter(u => !u.locked && UNITS[u.type].cls === 'capital').map(u => u.tag);
    // Ruiz's armada: three Brood Rafts, her Leviathan, and boats
    marks.B.forEach(([x, y], i) => { const b = H.unit(G, 1, 'broodraft', x, y, { tag: 'brood' + (i + 1), locked: true, name: ['The Nest', 'The Cradle', 'The Hive'][i], a: Math.PI }); b.brood = true; b.noDock = true; b.order = { type: 'hold' }; b.hpK = 4; b.hp = b.max = b.max * 4; ['gunboat', 'skiff', 'fireship'].forEach((type, k) => { const g = H.unit(G, 1, type, x + 3 + (k % 2) * 2, y + (k < 2 ? 3 : -3), { locked: true, a: Math.PI }); g.order = { type: 'hold' }; }); }); // (huge, and each with three guard boats)
    const lv = at(42, 13); H.unit(G, 1, 'leviathan', lv.x, lv.y, { tag: 'mother', name: "Mother's Leviathan", a: Math.PI });
    for (const [type, x, y] of [['gunboat', 32, 8], ['gunboat', 32, 22], ['skiff', 36, 4], ['skiff', 36, 26], ['fireship', 33, 12], ['fireship', 33, 18]]) { const p = at(x, y); H.unit(G, 1, type, p.x, p.y, { a: Math.PI }); }
  },

  briefing: c => [
    vance("There she is, Captain. Every raft-town that answers to Ruiz, in one place. We will not get a better chance.", 'stern'),
    vance("My carriers hold the line here. Your squadron goes through it. Her Brood Rafts are her shipyards: sink all three and the armada can't replace a single boat.", 'stern'),
    sato("Three Brood Rafts, sir. Slow, but she'll keep everything she has between us and them.", 'worried'),
    sato(`The Admiralty's war chest is open, sir: $${BUDGET} every ${R} seconds for reinforcements. Build what we need.`),
    ...(c.hesper === 'saved' ? [vance("You got forty-one sailors back last time by disobeying me in spirit, Captain. Today, obey me in letter.", 'stern')] : []),
    ortiz("Understood, Commodore.", 'stern'),
  ],

  goals: {
    main: "Sink Ruiz's three Brood Rafts",
    lose: `The Indomitable is sunk, or the armada still stands after ${mins(DEADLINE)}`,
    deadline: DEADLINE,
    progress: G => `Brood Rafts left: ${broods(G).length}/3`,
  },
  secondary: [
    { id: 'swift', name: 'Swift', desc: `Sink the Brood Rafts within ${mins(SWIFT)}`, done: (G, M) => (M.wonAt ?? G.t) <= SWIFT, live: G => G.t <= SWIFT },
    { id: 'leviathan', name: 'The Leviathan', desc: "Sink Ruiz's Leviathan", done: (G, M) => !!M.flags.leviathanSunk, live: () => true },
    { id: 'carrier', name: 'Hold the Line', desc: 'The Indomitable never falls below half HP', done: (G, M) => !M.flags.carrierHurt, live: (G, M) => !M.flags.carrierHurt },
  ],
  clearAchievement: 'open-water',

  steps: [{
    id: 'break',
    say: [sato("Vance's carrier group will fight on its own from the line, sir. It hits whatever comes into range, but it won't move. The rest is up to us.")],
    do: G => `Break the line and sink Ruiz's <b>Brood Rafts</b> (${broods(G).length} left). Vance's carrier group holds the west on its own.`,
    markers: G => broods(G).map(b => ({ x: b.x, y: b.y, r: 2.6, label: b.label })),
    check: () => false,
  }],

  triggers: [
    { id: 'brood1', when: G => broods(G).length <= 2, say: [sato("One Brood Raft down!", 'pleased'), ruiz("You're sinking homes, Ortiz. There were families living on that raft.", 'stern')] },
    { id: 'brood2', when: G => broods(G).length <= 1, say: [sato("Two down, one to go!", 'pleased')] },
    { id: 'lev', when: (G, M, H) => !H.get(G, 'mother'), then: (G, M) => { M.flags.leviathanSunk = G.t; }, say: [sato("The Leviathan's going down!", 'pleased'), ruiz("...You'll pay for every one of them.", 'stern')] },
    { id: 'cvHurt', when: (G, M, H) => { const c = H.get(G, 'indomitable'); return !!c && c.hp <= c.max / 2; }, then: (G, M) => { M.flags.carrierHurt = true; }, say: [vance("I'm taking hits here, Captain. Hurry.", 'stern')] },
    {
      id: 'nyx', when: G => G.t >= NYX_AT,
      say: (G, M) => [
        nyx("Captain Ortiz. Private line. Your Commodore doesn't know I'm calling, and I'd like to keep it that way.", 'neutral'),
        nyx("He's been buying from me for a year. Positions, charts, who's sheltering where. Where do you think the Saltpan raids came from?", 'neutral'),
        ...(M.choices.nyxCharts ? [nyx("And you bought my charts too, Captain. Funny how Kade always found you after that. I sell to everyone.", 'pleased')] : []),
        nyx("Last week he bought one more thing: where Mother Ruiz's home raft anchors. Four thousand people on it. Thought you should know what you're clearing the way for.", 'stern'),
        ortiz("Why tell me?", 'worried'),
        nyx("Because a sea with no Tide on it has no black market on it either. Good luck, Captain.", 'neutral'),
        { ...ortiz("...", 'worried'), choice: { id: 'nyx', options: [{ id: 'confront', label: 'Tell Vance you know' }, { id: 'silent', label: 'Keep it to yourself' }] } },
      ],
    },
  ],

  onChoice(G, M, H, id, opt) {
    if (id !== 'nyx') return;
    H.say(G, opt === 'confront'
      ? [ortiz("Commodore. Nyx just called me. I know about the home raft.", 'stern'), vance("Then you know more than a captain needs to, Ortiz. Win this battle. We'll talk about the next one after.", 'stern')]
      : [sato("Sir? Who was that?", 'worried'), ortiz("Nobody, Sato. Eyes on the Brood Rafts.", 'stern')]);
  },

  // the war chest pays in; the Brood Rafts launch a boat each now and then
  tick(G, M, H, dt) {
    trickle(G, 0, BUDGET, dt);
    M.flags.broodT = (M.flags.broodT || 0) + dt;
    if (M.flags.broodT >= BROOD_EVERY) {
      M.flags.broodT = 0;
      if (G.units.filter(u => u.team === 1).length < 24) for (const b of broods(G)) { const u = H.unit(G, 1, Math.random() < 0.5 ? 'skiff' : 'gunboat', b.x - 2.5, b.y + (Math.random() - 0.5) * 2, { a: Math.PI }); u.order = { type: 'amove', x: b.x - 25, y: b.y }; u.path = []; }
    }
  },

  won: G => broods(G).length === 0,
  onWin: (G, M, H) => H.say(G, [
    sato("That's the last Brood Raft, sir! The armada's breaking up, running east!", 'pleased'),
    ruiz("Go home, Ortiz. While you still have one to go to.", 'stern'),
    vance("Well fought, Captain. The Tide can't replace a single hull now. One more push and this war is over.", 'pleased'),
    ortiz("One more push. Where, Commodore?", 'stern'),
    vance("You'll have your orders tomorrow.", 'neutral'),
  ]),
  achievementsOnWin: (G, M, H) => ((M.flags.caps || []).every(t => G.units.some(u => u.tag === t)) ? ['line-breaker'] : []),
  choices: (G, M) => ({ nyxTold: M.picked?.nyx === 'confront' ? 'confronted' : M.picked?.nyx === 'silent' ? 'silent' : null }),
  lost: (G, M, H) => !H.get(G, 'indomitable') || G.t > DEADLINE,
  onLose: (G, M, H) => H.say(G, [vance("Pull back, Captain. All ships, pull back. We've lost the Reach.", 'stern')]),
};

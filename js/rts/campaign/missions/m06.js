// ============================================================
// NAVY · MISSION 6 · CLEAN SWEEP (real time)
// The Saltpan Channel, September 2061. The Council gives the shelf to Commodore Vance, and Vance gives
// Ortiz his orders: sweep the Saltpan Channel and clear every raft-town in its coves, so tankers never need
// an escort again. The first long mission, against a real computer player: Kade the Burner (the skirmish
// AI: Hard, raider) builds, expands and hunts your tankers.
// Teaches: carriers (recon flights, airstrikes), the full economy at scale, assaulting raft-towns.
// Nyx offers charts of the raft-towns (a choice): a head start, but Nyx sells to everyone, and Kade starts
// turning up wherever your fleet is. Mercy, a hospital raft, is on Vance's list too; sparing it is a quiet
// hidden achievement. Win: clear Gullhaven, Lantern and Tarry Reach (wreck their rigs, or take them).
// Lose: 3 tankers lost, the carrier sunk, or the deadline.
// Secondary: Clean Lane (no tanker lost), The Kiln (clear Kade's own base), Taken Whole (capture a town).
// ============================================================
import { coords, ortiz, sato, vance, kade, nyx, foundAt, baseOf, plat, freeDeposit, spawn, sailTo, trickle, ROUND_S } from '../kit.js';

const K = 3, { at, box } = coords(K), R = ROUND_S;
const PAR = 26 * R, DEADLINE = 34 * R, FIRST_TANKER = 2 * R, TANKER_EVERY = 4 * R, LAST_TANKER = 26 * R, TANKERS_LOST = 3, TANKER_PAY = 250;
const BUDGET = 150, FUEL = 5, NYX_PRICE = 300, AMBUSHES = [9 * R, 15 * R, 21 * R];
const TOWNS = { G: 'Gullhaven', L: 'Lantern', T: 'Tarry Reach' };
const NAMES = { ...TOWNS, M: 'Mercy', K: 'the Kiln' };
const TERMINAL = box(52, 13, 53, 20), LANE_START = box(0, 17, 4, 20);

const cleared = (M, k) => !!M.flags.cleared?.[k];
const found = (M, k) => !!M.flags.found?.[k];
const townsLeft = M => Object.keys(TOWNS).filter(k => !cleared(M, k));
const carrier = (G, H) => H.get(G, 'indomitable');
const tankersLost = M => M.flags.tankersLost || 0;
const mercyGone = G => { const b = baseOf(G, 'M'); return !b || b.team !== 1; };
const townMarkers = (G, M) => [
  ...Object.keys(NAMES).filter(k => found(M, k) && !cleared(M, k)).map(k => { const b = baseOf(G, k); return b && { x: b.x, y: b.y, r: 3, label: k === 'M' ? 'Mercy ✚' : NAMES[k][0].toUpperCase() + NAMES[k].slice(1) }; }).filter(Boolean),
  { ...TERMINAL, label: 'To the Terminal' },
];

export default {
  id: 'navy-6', arc: 'navy', n: 6, rts: true,
  title: 'Clean Sweep', place: 'The Saltpan Channel', date: 'September 2061',
  faction: 'navy', commander: { id: 'ortiz', level: 3 },
  enemy: { faction: 'tide', name: 'Kade the Burner', ai: { difficulty: 'normal', personality: 'raider', holdUntil: 120, maxUnits: 20 }, cmd: { id: 'kade', level: 3 }, money: 900, oil: 60 },
  par: PAR, scale: K,
  start: { money: 1500, oil: 50 },
  hide: [],
  summary: 'Vance has the shelf now. His orders: clear every raft-town out of the Saltpan Channel.',
  teaches: ['Carriers', 'A full campaign economy', 'Assaulting raft-towns', 'A thinking enemy'],

  map: `
    ......................................................
    ......................................................
    ......................................................
    ................................#.#...................
    .........................####..#####..........###.....
    ...................####.######.####..........#####....
    ..................#####..#####.##.......####..#####...
    ......###..........#####.#####.......L.######..###....
    ......####.....G....####..###...........######.#......
    ...##.####.................................##.........
    ..###..###............................................
    ..####..#.............................................
    ...#.##...............................................
    ..S..c..P.............................................
    ........D.....................d.......................
    ..............................................d.......
    ...A....D.....d.......................................
    ............c.........................d...............
    .....C................d...............................
    ......................................................
    ......................................................
    .........................#............................
    ......................######..........................
    ..........##.........######..###......................
    ..........###.........####..#####.....................
    ......###.###.....T......#.#####.........####.........
    .....####.###...............##.....M....####..#.......
    ...#..###..#.............................###.###......
    ..###..###...................................####.....
    ...##.........................................##......
    ......................................................
    ....................................................K.
    ......................................................
    ......................................................`,
  props: (G, M) => Object.keys(NAMES).filter(k => found(M, k) || cleared(M, k)).map(k => { const b = baseOf(G, k); const p = b || M.flags.townAt?.[k]; return p && { kind: 'rafttown', x: p.x, y: p.y, size: 6, burnt: !b, hospital: k === 'M' }; }).filter(Boolean),

  setup(G, M, H, marks) {
    const F = M.flags; F.found = {}; F.cleared = {}; F.townAt = {};
    foundAt(G, M, H, 'A', marks.A[0], 0, { capital: true, level: 2, type: 'rich', reserves: 300 });
    const town = (k, lvl, o = {}) => { const b = foundAt(G, M, H, k, marks[k][0], 1, { level: lvl, tideAge: 27, hpK: 3, ...o }); F.townAt[k] = { x: b.x, y: b.y }; return b; };
    const Gb = town('G', 2), L = town('L', 2), T = town('T', 2), Mb = town('M', 1, { type: 'small', reserves: 60 }), Kb = town('K', 3, { capital: true, type: 'rich', reserves: 220 });
    plat(G, Gb, 'gun', 2, 0); plat(G, L, 'gun', 0, 2); plat(G, L, 'gun', -2, 0); plat(G, T, 'gun', 0, -2); plat(G, T, 'gun', 2, 0); plat(G, Kb, 'gun', -2, 0); plat(G, Kb, 'gun', 0, -2);
    marks.d.forEach((p, i) => freeDeposit(G, H, M, 'free' + i, p, i % 2 ? 'medium' : 'small', 120));
    const cv = H.unit(G, 0, 'carrier', ...marks.C[0], { tag: 'indomitable', name: 'Indomitable' }); cv.free = true; cv.hpK = 1.5; cv.hp = cv.max = cv.max * 1.5; // (Vance's command pays for her; his best carrier, the toughest afloat)
    marks.D.forEach(([x, y], i) => H.unit(G, 0, 'destroyer', x, y, { tag: 'dd' + (i + 1) }));
    marks.c.forEach(([x, y], i) => H.unit(G, 0, 'corvette', x, y, { tag: 'cv' + (i + 1) }));
    H.unit(G, 0, 'survey', ...marks.S[0], { tag: 'sv1' });
    H.unit(G, 0, 'landingcraft', ...marks.P[0], { tag: 'lc1' });
    const P = G.players[0];
    for (const t of ['destroyer_program', 'modular_platforms', 'crew_quarters']) P.research.done[t] = true;
    // (the towns' own boats guard their towns: they stay put and fire on what comes in range)
    const t = (type, b, dx, dy, guard = b !== Kb) => { const u = H.unit(G, 1, type, b.x + dx * K, b.y + dy * K, { locked: guard }); if (guard) u.order = { type: 'hold' }; return u; };
    t('gunboat', Gb, 2, 1); t('skiff', Gb, -2, 1); t('gunboat', L, -3, 1); t('skiff', L, 2, 2); t('gunboat', T, -3, -1); t('skiff', T, 2, 1);
    t('fireship', Kb, -4, 1); t('fireship', Kb, -4, -2); t('gunboat', Kb, -2, 2); t('prospector', Kb, 1, 1);
  },

  briefing: c => [
    ...(c.ruizOffer === 'released'
      ? [vance("The Council has relieved Admiral Hale pending inquiry. She handed three hundred prisoners back to Ruiz. I'd call that something stronger than a lapse.", 'stern')]
      : [vance("Admiral Hale has been called back to headquarters. Rested, with honours, after Corrigan Point. The northern shelves are mine now.", 'pleased')]),
    vance("Captain, I've spent two years watching this Navy guard rigs while the Tide picks the lanes clean. That stops today."),
    vance("The Saltpan Channel. Every raft-town in its coves is a base for the boats that hit our tankers. You'll clear them. All of them.", 'stern'),
    ortiz("All of them, Commodore? Some of those towns are just people living on the water."),
    vance("People living on stolen oil, Captain. I'm lending you the Indomitable. Use her aircraft. Bring the channel back clean.", 'stern'),
    sato(`The Council's funding the operation, sir: $${BUDGET} and ${FUEL} oil every ${R} seconds on top of our own rigs, and $${TANKER_PAY} for every tanker that reaches the Terminal. There's free oil in the channel too.`),
    sato("Tankers will keep sailing the lane while we work, sir. The Terminal won't wait. If Kade's boats get loose among them..."),
    ortiz("Then we don't let them.", 'stern'),
  ],

  goals: {
    main: 'Clear the three raft-towns of the Saltpan Channel (wreck their rigs, or take them)',
    lose: `Three tankers lost, the Indomitable sunk, or still sweeping after ${Math.round(DEADLINE / 60)} minutes`,
    deadline: DEADLINE,
    progress: (G, M) => `towns ${3 - townsLeft(M).length}/3 · tankers in ${M.flags.delivered || 0}, lost ${tankersLost(M)}/${TANKERS_LOST}`,
  },
  secondary: [
    { id: 'lane', name: 'Clean Lane', desc: 'Lose no tankers', done: (G, M) => tankersLost(M) === 0, live: (G, M) => tankersLost(M) === 0 },
    { id: 'kiln', name: 'The Kiln', desc: "Clear Kade's own base, the Kiln", done: (G, M) => cleared(M, 'K'), live: () => true },
    { id: 'taken', name: 'Taken Whole', desc: 'Capture a raft-town with marines (Beach Landing)', done: (G, M) => !!M.flags.captured, live: () => true },
  ],
  clearAchievement: 'clean-sweep',

  steps: [
    {
      id: 'recon',
      say: [
        sato("The Indomitable's aircraft are yours, sir. Her Recon Flight (F) looks over a patch of sea a long way out."),
        sato("And her Airstrike hits anything we can see, from further than any gun Kade has. She fires it on her own at what comes in range."),
      ],
      do: 'Select the <b>Indomitable</b> and fly a <b>Recon Flight (F)</b> over the coves to look for raft-towns.',
      spot: '[data-ability="recon"]',
      markers: townMarkers,
      check: (G, M, H) => !!M.flags.reconFlown || G.t >= 4 * R,
    },
    {
      id: 'sweep',
      do: (G, M) => `Find and clear the raft-towns: ${Object.entries(TOWNS).map(([k, n]) => (cleared(M, k) ? `<s>${n}</s>` : found(M, k) ? `<b>${n}</b>` : 'unknown')).join(', ')}. Keep the tankers alive: ${tankersLost(M)}/${TANKERS_LOST} lost.`,
      markers: townMarkers,
      check: () => false,
    },
  ],

  triggers: [
    {
      id: 'nyx', when: G => G.t >= 2 * R,
      say: [
        nyx("Captain Ortiz. Don't bother tracing this, the radio's on a raft that won't be there in an hour."),
        nyx("They call me Old Salt Nyx. I sell things. Right now I'm selling charts: every raft-town in the Saltpan Channel, where it is, what it's got."),
        sato("Sir, that's the black market. If anyone finds out we bought from Nyx...", 'worried'),
        { ...nyx('Three hundred dollars, Captain. Cheaper than a week of looking.'), choice: { id: 'charts', options: [{ id: 'buy', label: `Buy the charts ($${NYX_PRICE})` }, { id: 'refuse', label: 'Refuse: we find them ourselves' }] } },
      ],
    },
    {
      id: 'mercy', when: (G, M) => found(M, 'M'),
      say: [
        sato("Sir, the raft-town in the southern cove. White tarps, red crosses painted on every roof. That's a hospital.", 'worried'),
        sato("The charts call it Mercy. Wounded from every raft in the sea end up there."),
        vance("I know what it is, Captain. It's a raft-town in the channel. It's on the list.", 'stern'),
        ortiz("...Understood, Commodore.", 'worried'),
      ],
    },
    { id: 'kiln', when: (G, M) => found(M, 'K'), say: [sato("Southeast cove: gun platforms, fireships moored up, a lot of smoke. That's the Kiln, sir. Kade's own base."), kade("Come and visit, Corrigan. I'll keep the fires lit.", 'pleased')] },
    { id: 'tankerIn', when: (G, M) => (M.flags.delivered || 0) >= 1, say: [sato(`First tanker's in at the Terminal, sir. The Council pays $${TANKER_PAY} a load delivered.`, 'pleased')] },
    { id: 'tankerLost1', when: (G, M) => tankersLost(M) >= 1, say: [sato("We've lost a tanker! Lose three and Vance pulls the whole operation.", 'worried')] },
    { id: 'tankerLost2', when: (G, M) => tankersLost(M) >= 2, say: [vance("Two tankers, Captain. One more and I relieve you.", 'stern')] },
    { id: 'town1b', when: (G, M) => townsLeft(M).length <= 2, say: [sato("That's one raft-town down, sir.", 'pleased'), vance("One. Keep going.")] },
    { id: 'town2', when: (G, M) => townsLeft(M).length <= 1, say: [sato("Two down. One left.", 'pleased')] },
    { id: 'taken', when: (G, M) => !!M.flags.captured, say: [ortiz("We hold it, and nobody's in the water. Get the people ashore at Saltpan and feed them.", 'pleased'), vance("I said clear them, Captain, not collect them. ...It counts.", 'stern')] },
    { id: 'mercyHit', when: (G, M) => !!M.flags.mercyHit, say: [sato("Hits on Mercy, sir.", 'worried')] },
    { id: 'kilnDown', when: (G, M) => cleared(M, 'K'), say: [sato("The Kiln's finished, sir! Kade's lost his home.", 'pleased'), kade("You think I need a home to burn things, Corrigan?", 'stern')] },
  ],

  onChoice(G, M, H, id, opt) {
    if (id !== 'charts') return;
    const me = G.players[0];
    if (opt === 'buy' && me.money >= NYX_PRICE) {
      me.money -= NYX_PRICE; M.flags.charts = true;
      for (const k of ['G', 'L', 'T', 'M']) { M.flags.found[k] = true; const b = baseOf(G, k); if (b) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const i = ((b.y + y) | 0) * G.m.W + ((b.x + x) | 0); if (i >= 0 && i < G.explored[0].length) G.explored[0][i] = 1; } }
      H.say(G, [nyx("Pleasure doing business. You'll find them marked. The Kiln's not on there; Kade pays me too."), ortiz("Kade pays you?", 'worried'), nyx("Everybody pays me, Captain.")]);
    } else if (opt === 'buy') { M.picked.charts = 'refuse'; H.say(G, [nyx("Come back when you've got the money, Captain.")]); }
    else H.say(G, [nyx("Your loss. Good hunting.")]);
  },

  watch(G, M, H) {
    const F = M.flags;
    for (const k of Object.keys(NAMES)) {
      const b = baseOf(G, k), p = F.townAt[k];
      if (!F.found[k] && p && G.vis[0][(p.y | 0) * G.m.W + (p.x | 0)]) F.found[k] = true;
      if (!F.cleared[k] && (!b || b.team !== 1)) { F.cleared[k] = G.t; F.found[k] = true; if (b && b.team === 0) F.captured = true; }
    }
    const mercy = baseOf(G, 'M'); if (mercy && mercy.hitBy === 0 && mercy.hp < mercy.max) F.mercyHit = true;
    const cv = carrier(G, H); if (cv && cv.cds.recon > 0) F.reconFlown = true;
  },

  tick(G, M, H, dt) {
    trickle(G, 0, BUDGET, dt, FUEL);
    const F = M.flags;
    // tankers set out every few rounds and sail the lane to the Terminal (they're yours, but they steer themselves)
    const due = G.t >= FIRST_TANKER && G.t <= LAST_TANKER ? Math.floor((G.t - FIRST_TANKER) / TANKER_EVERY) + 1 : F.tankersOut || 0;
    if (due > (F.tankersOut || 0)) {
      F.tankersOut = due;
      const p = H.fogSpot(G, { x: 2, y: (LANE_START.y0 + LANE_START.y1) / 2 }, 0, LANE_START, 1.5) || { x: LANE_START.x1 - 2, y: (LANE_START.y0 + LANE_START.y1) / 2 };
      const t = H.unit(G, 0, 'tanker', p.x, p.y, { tag: 'tk' + due, locked: true, speedK: 0.6, name: 'Tanker ' + due });
      t.free = true; (F.tankers ||= []).push(t.tag);
      H.log(G, `${t.label} sets out for the Terminal.`);
    }
    for (const tag of F.tankers || []) {
      const t = H.get(G, tag);
      if (!t) { if (!(F.arrived || []).includes(tag) && !(F.counted || []).includes(tag)) { (F.counted ||= []).push(tag); F.tankersLost = tankersLost(M) + 1; } continue; }
      sailTo(G, t, TERMINAL.x1 - 0.5, (TERMINAL.y0 + TERMINAL.y1) / 2);
      if (t.x >= TERMINAL.x0) { H.remove(G, t); (F.arrived ||= []).push(tag); F.delivered = (F.delivered || 0) + 1; G.players[0].money += TANKER_PAY; H.log(G, `A tanker reached the Terminal: +$${TANKER_PAY}.`); }
    }
    // Nyx sold you out: Kade turns up where your fleet is
    for (const a of AMBUSHES) if (F.charts && G.t >= a && !F['ambush' + a]) { F['ambush' + a] = true; ambush(G, M, H); }
  },

  won: (G, M) => townsLeft(M).length === 0,
  onWin: (G, M, H) => H.say(G, [
    sato("That's the last of them, sir. The lane's clear from Saltpan to the Terminal.", 'pleased'),
    ...(mercyGone(G)
      ? [sato("...Mercy's gone too, sir.", 'worried'), vance("The channel is clean, Captain. Well done. That's how a war ends: completely.", 'pleased'), ortiz("Yes, Commodore.", 'worried')]
      : [vance("Mercy is still afloat, Captain. I'll make a note of that.", 'stern'),
        ortiz("There were four hundred wounded on that raft, Commodore.", 'stern'),
        vance("Four hundred mouths Ruiz has to feed and patch up and send back out against us. That was the point.", 'stern'),
        ortiz("Then she'll have to feed them. We're not that Navy, sir.", 'stern')]),
    ...(M.flags.charts ? [sato("Sir... Kade turned up on top of us three times. Like someone told him where we'd be.", 'worried')] : []),
  ]),
  achievementsOnWin: (G, M) => (!M.flags.mercyHit && !mercyGone(G) ? ['mercy'] : []),
  choices: (G, M) => ({ nyxCharts: !!M.flags.charts, mercy: mercyGone(G) ? 'sunk' : M.flags.mercyHit ? 'damaged' : 'spared' }),
  lost: (G, M, H) => tankersLost(M) >= TANKERS_LOST || !carrier(G, H) || G.t > DEADLINE,
  onLose: (G, M, H) => H.say(G, [vance("I'm relieving you, Captain. The channel will be cleared by someone who can finish a job.", 'stern')]),
};

function ambush(G, M, H) {
  const cv = carrier(G, H), mine = H.mine(G).filter(u => !u.locked && (!cv || H.dist(u, cv) > 15));
  const crowd = u => mine.filter(o => H.dist(o, u) <= 12).length;
  const target = mine.sort((a, b) => crowd(b) - crowd(a))[0];
  if (!target) return;
  const got = spawn(G, M, H, 1, ['fireship', 'skiff', 'gunboat'], { x0: target.x - 18, y0: target.y - 18, x1: target.x + 18, y1: target.y + 18 }, { near: target });
  for (const u of got) u.order = { type: 'attack', target: target.id };
  H.say(G, M.flags.ambushes ? [kade("There you are again, Corrigan.", 'pleased')] : [
    sato("Contacts on the scope, sir, closing on the fleet out of nowhere! Fireships, by the look of them!", 'worried'),
    kade("Funny thing, Corrigan. Wherever you go, I seem to know about it first.", 'pleased'),
  ]);
  M.flags.ambushes = (M.flags.ambushes || 0) + 1;
}

// ============================================================
// NAVY · MISSION 5 · REPRISAL (real time)
// The Corrigan Shelf, July 2061. Driftwood has brought Mother Ruiz down on the shelf: boats from every
// raft-town, coming for Corrigan Point. Admiral Hale takes command of the defence herself.
// Teaches: defending bases (Gun Platforms, Radar Masts), repairs (the Dry Dock, Damage Control), weather
// (a scripted storm and fog bank), and telling contacts apart before you shoot: Ruiz brings refugee boats,
// and nothing of yours fires on them unless you order it.
// If Driftwood was taken (Mission 4), Ruiz offers to turn around for her people: a choice.
// Win: hold until dawn, or hurt Ruiz's Mothership badly (she pulls everyone out).
// Secondary: Unbroken (no rig lost), Driven Off (Ruiz driven off early), No Losses.
// Hidden: Eyes Before Guns (never fire on a refugee boat). Unlocks the Corrigan Pennant.
// ============================================================
import { coords, hale, sato, ortiz, ruiz, kade, vance, foundAt, baseOf, plat, sailTo, ROUND_S, mins } from '../kit.js';
import { basesOf } from '../../sim.js';

const K = 4, { at, box } = coords(K), R = ROUND_S;
const PAR = 12 * R, DAWN = 14 * R, DRIVE_BY = 11 * R, STORM_AT = 6 * R, STORM_END = 10 * R, RUIZ_OUT = 0.35;
const RIGS = { W: 'the West Rig', N: 'the North Rig', E: 'the East Rig' };
const WAVES = [
  { id: 'west', t: 3 * R, goal: 'W', box: box(0, 0, 6, 2), ships: ['skiff', 'skiff', 'gunboat'] },
  { id: 'narrows', t: 5 * R, goal: 'N', box: box(14, 0, 22, 2), ships: ['gunboat', 'skiff', 'gunboat'], refugees: 2 },
  { id: 'east', t: 6 * R, goal: 'E', box: box(29, 0, 33, 3), ships: ['skiff', 'skiff'], kade: ['fireship', 'fireship'] },
  { id: 'ruiz', t: 9 * R, goal: 'A', box: box(17, 0, 23, 2), ships: ['mothership', 'gunboat', 'gunboat'], refugees: 2 },
];
const SHELTER = box(19, 6, 24, 10);

const rigLost = (G, k) => { const b = baseOf(G, k); return !b || b.team !== 0; };
const rigsLost = G => Object.keys(RIGS).filter(k => rigLost(G, k));
const tide = G => G.units.filter(u => u.team === 1);
const refugees = G => tide(G).filter(u => u.noncombatant);
const mothership = (G, H) => H.get(G, 'ruiz');
const burnedPath = M => M.choices.driftwood !== 'taken';
const released = M => M.picked?.offer === 'release';

export default {
  id: 'navy-5', arc: 'navy', n: 5, rts: true,
  title: 'Reprisal', place: 'The Corrigan Shelf', date: 'July 2061',
  faction: 'navy', commander: { id: 'hale', level: 1 },
  enemy: { faction: 'tide', name: 'The Free Tide' },
  par: PAR, scale: K,
  start: { money: 900, oil: 40 },
  hide: [],
  cosmetics: ['corrigan-pennant'],
  summary: 'Mother Ruiz is coming for Corrigan Point with boats from every raft-town. Admiral Hale holds the shelf.',
  teaches: ['Base defences', 'Repairs', 'Weather', 'Identifying contacts'],

  map: `
    ..................................
    ..................................
    ..................................
    .......................##.........
    ...##..##..............#..#####...
    ..####.#....#.###........######...
    .#####........#####......#####....
    ...#.........######.......##......
    ...............##...##............
    ...................##.............
    ..................................
    ...............N..................
    ....W....................c........
    ..................................
    .......c.......P............E.....
    ...........C.......d..............
    ..................................
    ...............A.D................
    ..................................
    ..................###.............
    ##.......######################...
    ####.#############################
    ##################################
    ##################################`,

  setup(G, M, H, marks) {
    G.players[1].sees = true;
    const A = foundAt(G, M, H, 'A', marks.A[0], 0, { capital: true, level: 2, reserves: 120 });
    for (const k of Object.keys(RIGS)) foundAt(G, M, H, k, marks[k][0], 0, { level: 2, reserves: 120 });
    const [dx, dy] = marks.D[0]; plat(G, A, 'drydock', dx - A.x, dy - A.y);
    const P = G.players[0];
    for (const t of ['platform_construction', 'artillery', 'radar', 'gun_platforms', 'radar_masts', 'crew_quarters', 'dry_docks', 'modular_platforms']) P.research.done[t] = true;
    H.unit(G, 0, 'cruiser', ...marks.C[0], { tag: 'resolute', name: 'Resolute' });
    H.unit(G, 0, 'destroyer', ...marks.d[0], { tag: 'dd1' });
    marks.c.forEach(([x, y], i) => H.unit(G, 0, 'corvette', x, y, { tag: 'cv' + (i + 1) }));
    H.unit(G, 0, 'patrol', ...marks.P[0], { tag: 'pk1' });
    H.unit(G, 0, 'survey', A.x + 3, A.y - 2, { tag: 'sv1' }); // (the rig engineers: they build the platforms)
  },

  briefing: c => [
    ...(c.driftwood === 'taken' ? [
      hale("Three hundred and twelve people from Driftwood in the Corrigan Point stockade, Captain. Commodore Vance wants you court-martialled.", 'stern'),
      hale("Mother Ruiz wants them back. She's emptied every raft-town on the sea to come and get them."),
    ] : [
      hale("Driftwood burned, Captain. Every raft-town on the sea knows whose squadron lit it, and whose shelf that squadron sails from.", 'stern'),
      ortiz("Admiral, I...", 'worried'),
      hale("It isn't a reproach. It's the situation. Mother Ruiz is coming for Corrigan Point."),
    ]),
    sato("Long-range radar has contacts massing north of the Spit, ma'am. Forty at least. More every hour."),
    hale("This is my shelf. I'm taking command of its defence myself. Ortiz, you're with me on the Resolute."),
    hale("We hold the Point and the three rigs until dawn. Nobody gets through the Narrows that I haven't seen first.", 'stern'),
  ],

  goals: {
    main: `Hold Corrigan Point until dawn (${mins(DAWN)}), or drive Ruiz off`,
    lose: 'Corrigan Point is lost, or two of the three rigs are lost',
    deadline: DAWN,
    progress: (G, M) => { const m = G.units.find(u => u.tag === 'ruiz'); return [`rigs ${3 - rigsLost(G).length}/3`, m ? `Mothership ${Math.ceil(m.hp)}/${m.max} HP` : ''].filter(Boolean).join(' · '); },
  },
  secondary: [
    { id: 'unbroken', name: 'Unbroken', desc: 'Lose none of the three rigs', done: G => rigsLost(G).length === 0, live: G => rigsLost(G).length === 0 },
    { id: 'driven', name: 'Driven Off', desc: `Drive Ruiz off within ${mins(DRIVE_BY)}`, done: (G, M) => !!M.flags.ruizOut && M.flags.ruizOut <= DRIVE_BY, live: (G, M) => (M.flags.ruizOut ?? G.t) <= DRIVE_BY && !released(M) },
    { id: 'nolosses', name: 'No Losses', desc: 'Lose no ships', done: (G, M, c) => c.shipsLost === 0, live: (G, M) => !M.flags.lostShip },
  ],
  clearAchievement: 'reprisal',

  steps: [
    {
      id: 'guns',
      say: [
        sato("The rigs are Stations now, ma'am: room for platforms. A Gun Platform shoots anything hostile it can see in range."),
        hale("Mark this, both of you. On my shelf, nothing fires on a contact nobody has seen with their own eyes. Our guns shoot what we can see, nothing else.", 'stern'),
        sato("Aye, ma'am. And they won't fire on anything that isn't a warship. If you want a boat sunk, you'll have to order it yourself."),
      ],
      do: 'Select the <b>Survey Ship</b>, press <b>B</b>, then <b>G</b> (Gun Platform), and click inside a rig\'s dashed square.',
      spot: '[data-place="gun"]',
      markers: G => Object.keys(RIGS).map(k => { const b = baseOf(G, k); return b ? { x: b.x, y: b.y, r: 2, label: RIGS[k].replace('the ', '') } : null; }).filter(Boolean),
      check: G => G.structs.some(s => s.team === 0 && s.type === 'gun') || G.t >= 4 * R,
    },
    {
      id: 'radar',
      say: [sato("A Radar Mast sees a long way around its rig. One on the North Rig would watch the Narrows.")],
      do: 'Build a <b>Radar Mast</b> (B, then R) at one of your rigs: the North Rig watches the Narrows.',
      spot: '[data-place="radar"]',
      check: G => G.structs.some(s => s.team === 0 && s.type === 'radar') || G.t >= 5 * R,
    },
    {
      id: 'hold',
      do: (G, M, H) => (G.units.some(u => u.tag === 'ruiz')
        ? `Hold the shelf. Badly damage <b>Ruiz's Mothership</b> and she'll pull her whole fleet out; or hold until dawn.`
        : 'Hold Corrigan Point and the three rigs until dawn. Look before you shoot.'),
      markers: G => Object.keys(RIGS).filter(k => !rigLost(G, k)).map(k => { const b = baseOf(G, k); return { x: b.x, y: b.y, r: 2, label: RIGS[k].replace('the ', '') }; }),
      check: () => false,
    },
  ],

  triggers: [
    {
      id: 'damaged', when: (G, M, H) => H.mine(G).some(u => u.hp < u.max - 1),
      say: [
        sato("We've taken damage. Two ways to patch it, ma'am."),
        sato("Ships close to the Dry Dock at Corrigan Point repair quickly. Or your Damage Control (N): every ship we have repairs at once, the Resolute double."),
      ],
    },
    {
      id: 'refugeeSeen', when: (G, M, H) => refugees(G).some(u => G.vis[0][(u.y | 0) * G.m.W + (u.x | 0)]),
      say: [
        ortiz("Admiral... those slow contacts aren't warships. They're fishing boats. There are children on the decks.", 'worried'),
        hale("She brought them with her. Of course she did.", 'stern'),
        hale("Nobody fires on a contact they haven't seen with their own eyes. Not tonight."),
      ],
    },
    { id: 'refugeeHit', when: (G, M) => !!M.flags.refugeeHit, say: [ortiz("Cease fire! Cease fire! That was a boat full of people!", 'worried'), hale("...Noted.", 'stern')] },
    { id: 'storm', when: G => G.t >= STORM_AT, say: [sato("Storm's on top of us, ma'am. Nothing sees far in this, and ships in it make half speed. Nothing flies, either."), hale("Then they can't see us either. Hold your positions.")] },
    { id: 'rigLost', when: G => rigsLost(G).length >= 1, say: [sato("We've lost a rig! Lose another and the shelf's gone.", 'worried')] },
    { id: 'ruizHit', when: (G, M, H) => { const m = mothership(G, H); return !!m && m.hp <= m.max * 0.7; }, say: [sato("The Mothership's hit! She's listing. Keep at her.", 'pleased')] },
    // (Ruiz speaks as the storm comes in: an offer if Driftwood was taken, a promise if it burned)
    {
      id: 'ruizSpeaks', when: G => G.t >= STORM_AT,
      say: (G, M) => (burnedPath(M) ? [
        ruiz("Corrigan Point. You don't know my voice. That's all right. I knew every name in Driftwood.", 'stern'),
        ruiz("I'm not calling to talk. I'm calling so you know who it was."),
      ] : [
        ruiz("Corrigan Point. I'm told the one who took Driftwood didn't burn it. Then you have three hundred and twelve of my people."),
        ruiz("Give them back and I turn around. All of us, tonight. Nobody else goes in the water."),
        ortiz("Admiral... they're fishermen and kids. Let them go and this ends.", 'worried'),
        sato("Ma'am, the Council's standing order: no prisoner exchanges with the Unallocated. Ever.", 'worried'),
        { ...hale("Ruiz is waiting for an answer.", 'stern'), choice: { id: 'offer', options: [{ id: 'refuse', label: 'Refuse: "The Accords don\'t trade."' }, { id: 'release', label: 'Release the detainees' }] } },
      ]),
    },
  ],

  onChoice(G, M, H, id, opt) {
    if (id !== 'offer') return;
    H.say(G, opt === 'release' ? [
      hale("Open the stockade. Put them in boats and point them north.", 'stern'),
      ruiz("...Thank you, Admiral. I won't forget whose voice that was."),
      hale("Make sure you never have reason to find out.", 'stern'),
    ] : [
      hale("The Accords don't trade, Ruiz. Turn your boats around or I'll sink them.", 'stern'),
      ruiz("Then I'll come and get them.", 'stern'),
    ]);
  },

  watch(G, M, H) {
    if (refugees(G).some(u => u.hitByYou)) M.flags.refugeeHit = true;
    const ids = new Set(H.mine(G).map(u => u.id)); for (const id of M.flags.had || []) if (!ids.has(id)) M.flags.lostShip = true; M.flags.had = [...ids];
    // Ruiz badly hurt (or sunk): she breaks off into the storm and takes the swarm with her
    const m = mothership(G, H);
    if (M.flags.wave_ruiz && !M.flags.ruizOut && (!m || m.hp <= m.max * RUIZ_OUT)) {
      M.flags.ruizOut = G.t; M.flags.ruizSunk = !m;
      if (m) H.remove(G, m);
    }
  },

  // the Tide: new boats out of the fog; every boat goes for its rig (or the nearest one left); fireships
  // ram what gets in the way; Ruiz hangs back with her drones; refugee boats trail behind and run when shot at
  tick(G, M, H, dt) {
    const pull = released(M) || !!M.flags.ruizOut;
    for (const w of WAVES) if (G.t >= w.t && !M.flags['wave_' + w.id] && !pull) { M.flags['wave_' + w.id] = true; spawnWave(G, M, H, w); }
    // the weather
    if (G.t >= STORM_AT && !M.flags.stormOn) {
      M.flags.stormOn = true; const c = at(18, 7);
      G.storms.push({ x: c.x, y: c.y, r: 6 * K, vx: 0, vy: 0, until: STORM_END });
      G.fog.push({ x: c.x, y: c.y, r: 6 * K, until: STORM_END });
    }
    M.flags.thinkT = (M.flags.thinkT || 0) - dt;
    if (M.flags.thinkT > 0) return;
    M.flags.thinkT = 0.5;
    for (const k of tide(G)) {
      if (k.noncombatant || pull) { refugee(G, M, H, k, pull); continue; }
      if (k.type === 'mothership') { ruizMove(G, M, H, k); continue; }
      const rig = goalOf(G, k);
      if (!rig) continue;
      const block = k.type === 'fireship' && H.mine(G).filter(u => H.dist(u, k) <= 4).sort((a, b) => H.dist(a, k) - H.dist(b, k))[0];
      const t = block || rig;
      if (k.order.type !== 'attack' || k.order.target !== t.id) k.order = { type: 'attack', target: t.id };
    }
  },

  won: (G, M) => !!M.flags.ruizOut || released(M) || G.t >= DAWN,
  onWin: (G, M, H) => {
    M.flags.ending = released(M) ? 'released' : M.flags.ruizOut ? 'driven' : 'dawn';
    H.say(G, M.flags.ending === 'released' ? [
      sato("They're turning, ma'am. All of them. Heading north.", 'worried'),
      vance("Admiral. Tell me the reports are wrong. Tell me you didn't hand three hundred prisoners back to Ruiz.", 'stern'),
      hale("Nobody died on my shelf tonight, Commodore. Put that in your report next to mine.", 'stern'),
      ortiz("Thank you, Admiral.", 'pleased'),
      hale("Don't thank me, Captain. The Council will want someone's head for this, and it won't be Ruiz's.", 'stern'),
    ] : [
      ...(M.flags.ending === 'driven'
        ? [M.flags.ruizSunk ? sato("The Mothership's going down! There's a fast boat pulling away from her stern... that's Ruiz. They're all turning north!", 'pleased')
          : sato("The Mothership's breaking off into the storm! They're all turning north. They're running, ma'am!", 'pleased'),
        ruiz("This isn't finished, Hale.", 'stern')]
        : [sato("Dawn, ma'am. They're pulling back through the Narrows. All of them.", 'pleased')]),
      hale("Corrigan Point stands. Damage reports from every rig in the hour.", 'pleased'),
      ortiz("Admiral. Those boats with the families in them. They'll be back, won't they? Every time we come for the rafts.", 'worried'),
      hale("Yes, Captain. That's the war we're in now. Get some sleep.", 'stern'),
    ]);
  },
  rankUp: (G, M, r) => (released(M) && r.rank === 'S' ? { rank: 'S+', note: 'Mercy: an S on the release ending rounds up to S+.' } : null),
  achievementsOnWin: (G, M) => (M.flags.refugeeHit ? [] : ['eyes-before-guns']),
  choices: (G, M) => ({ ruizOffer: M.picked?.offer === 'release' ? 'released' : M.picked?.offer === 'refuse' ? 'refused' : null }),
  lost: G => rigLost(G, 'A') || rigsLost(G).length >= 2,
  onLose: (G, M, H) => H.say(G, [hale("The shelf is lost. Every rig we abandon tonight, the Council will count against the Accords.", 'stern')]),
};

// ---------- the Tide's boats ----------
function spawnWave(G, M, H, w) {
  const types = [...w.ships, ...(burnedPath(M) && w.kade ? w.kade : [])];
  let lead = null;
  for (const type of types) {
    const p = H.fogSpot(G, { x: (w.box.x0 + w.box.x1) / 2, y: 2 }, 0, w.box, type === 'mothership' ? 2 : 1.5);
    if (!p) continue;
    const u = H.unit(G, 1, type, p.x, p.y, { tag: type === 'mothership' ? 'ruiz' : w.id + (M.flags.n = (M.flags.n || 0) + 1), a: Math.PI / 2, name: type === 'mothership' ? "Ruiz's Mothership" : undefined });
    u.goal = w.goal; lead ||= u; M.track.push(u.tag);
  }
  for (let i = 0; i < (w.refugees || 0) && lead; i++) {
    const p = H.fogSpot(G, { x: (w.box.x0 + w.box.x1) / 2, y: 1 }, 0, w.box, 1.5); if (!p) continue;
    const u = H.unit(G, 1, 'refugee', p.x, p.y, { tag: 'ref' + (M.flags.n = (M.flags.n || 0) + 1), a: Math.PI / 2 });
    u.noncombatant = true; u.follow = lead.id; M.track.push(u.tag);
  }
  const say = {
    west: [sato("Contacts on the western reef! Three of them, threading the rocks toward the West Rig.", 'worried')],
    narrows: [sato("Contacts in the Narrows, heading for the North Rig. Five. Three fast... and two slow, low in the water. Could be anything.", 'worried')],
    east: burnedPath(M)
      ? [sato("Contacts east, coming round the end of the Spit for the East Rig!", 'worried'), kade("Morning, Corrigan. Remember me? I brought matches.", 'stern'), sato("Fireships with them! Keep them off the rigs!", 'worried')]
      : [sato("Contacts east, coming round the end of the Spit for the East Rig!", 'worried')],
    ruiz: [
      sato("Big contact in the Narrows, ma'am. Bigger than anything they've sent. It's a Drone Mothership.", 'worried'),
      hale("That'll be Ruiz. She doesn't send what she can't replace: hurt her ship badly enough and she'll take the whole swarm home."),
    ],
  }[w.id];
  if (say) H.say(G, say);
}
// its goal (or, once that rig is gone, the nearest one still standing; Corrigan Point last)
function goalOf(G, k) {
  const mine = baseOf(G, k.goal);
  if (mine && mine.team === 0) return mine;
  return basesOf(G, 0).sort((a, b) => (a.capital - b.capital) || (Math.hypot(a.x - k.x, a.y - k.y) - Math.hypot(b.x - k.x, b.y - k.y)))[0] || null;
}
// Ruiz keeps 9 squares or more from your nearest ship, and within drone range of what she's after
function ruizMove(G, M, H, k) {
  const rig = goalOf(G, k); if (!rig) return;
  const mine = H.mine(G), close = mine.sort((a, b) => H.dist(a, k) - H.dist(b, k))[0];
  let tx = rig.x, ty = rig.y - 6;
  if (close && H.dist(close, k) < 9) { const a = Math.atan2(k.y - close.y, k.x - close.x); tx = k.x + Math.cos(a) * 5; ty = k.y + Math.sin(a) * 5; }
  if (Math.hypot(tx - k.x, ty - k.y) > 1.5) sailTo(G, k, tx, ty); else k.order = { type: 'hold' };
}
// refugee boats wait in the lee of the Spit, in among the fighting; shot at, or with the swarm leaving, they run north and are gone
function refugee(G, M, H, k, pull) {
  if (k.hp < k.max || pull) {
    sailTo(G, k, k.x, 0.8);
    if (k.y < 1.8) { H.remove(G, k); (M.flags.gone ||= []).push(k.tag); }
    return;
  }
  sailTo(G, k, (SHELTER.x0 + SHELTER.x1) / 2 + (k.id % 3) * 2 - 2, (SHELTER.y0 + SHELTER.y1) / 2);
}

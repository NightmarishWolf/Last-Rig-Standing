// ============================================================
// NAVY · MISSION 8 · THE TERMINAL (real time)
// The Allocation Terminal, January 2062. Kade throws everything he has at the Terminal, where every barrel
// on the northern shelves is loaded. You command Commodore Vance in the biggest defence yet: Kade is the
// skirmish AI (Hard, raider), with fresh boats out of the fog every few rounds. Then Kade sends the Hesper
// (the tanker from Mission 3), captured, crew lashed to the rails, rigged to burn, straight at the Terminal.
// Ortiz begs to go after her. A choice: let him (his two ships leave your command and go to board her) or
// hold the line (and sink her yourself before she gets there). Hidden: Not That Navy (let him go, and the
// crew get home). Win: hold until the Home Fleet arrives, or sink Kade's flagship, the Pyre. Lose: the Terminal.
// ============================================================
import { coords, ortiz, sato, vance, kade, hale, foundAt, baseOf, lost, plat, spawn, sailTo, trickle, ROUND_S, mins } from '../kit.js';

const K = 3, { at, box } = coords(K), R = ROUND_S;
const PAR = 22 * R, RELIEF = 24 * R, BUDGET = 150, HESPER_AT = 7 * R, PYRE_AT = 12 * R, WAVES_EVERY = 3 * R;
const NORTH = box(16, 0, 45, 1), SOUTH = box(20, 40, 48, 41);

const terminal = G => baseOf(G, 'A');
const letOrtiz = M => M.picked?.hesper === 'ortiz';

export default {
  id: 'navy-8', arc: 'navy', n: 8, rts: true,
  title: 'The Terminal', place: 'The Allocation Terminal', date: 'January 2062',
  faction: 'navy', commander: { id: 'vance', level: 4 },
  enemy: { faction: 'tide', name: 'Kade the Burner', ai: { difficulty: 'normal', personality: 'raider', holdUntil: 60, maxUnits: 28 }, cmd: { id: 'kade', level: 5 }, money: 1400, oil: 100 },
  par: PAR, scale: K,
  start: { money: 1500, oil: 60 },
  hide: [],
  summary: 'Kade is coming for the Allocation Terminal with everything he has. You are Commodore Vance.',
  teaches: ['A big defence', 'Escort carriers', 'Hard choices from the other chair'],

  map: `
    ..............................................................
    ..............................................................
    ..............................................................
    ..................................####........................
    .................................#####........................
    .................................####..T......................
    ................................####..........................
    ..................................................##..........
    ................................................###...........
    ...............................................####...........
    .............................................######...........
    ............................................####..............
    ..............................................#...............
    ....................###.......................................
    #..................####.......................................
    ####..............###.........................................
    ######......P...............................................##
    ########...................................................###
    ########.....c.............................................###
    ########..........D.......................................####
    ########..................................................####
    #########.....C...........................................####
    #########................................................#####
    #########................................................#####
    ##########...............................................#####
    ##########A.........O....................................#####
    #########........L........................................####
    ########...............................................K..####
    #######.......E...........................................####
    ######....................................................####
    ######......................................####...........###
    #####.............D........................#####............##
    ####.......................................####.............##
    ##...........c............................####...............#
    ..........................................##.................#
    ..............................................................
    ............P.....##..........................................
    ..................####........................................
    .................####.................................###.....
    ................##.................................######.....
    ..................................................T######.....
    ......................................................#.......`,
  props: () => { const p = at(4, 24); return [{ kind: 'terminal', x: p.x, y: p.y, size: 9, label: 'Allocation Terminal' }]; },

  setup(G, M, H, marks) {
    const A = foundAt(G, M, H, 'A', marks.A[0], 0, { capital: true, level: 3, type: 'rich', reserves: 300, hpK: 3 });
    plat(G, A, 'gun', 3, -2); plat(G, A, 'gun', 3, 2); plat(G, A, 'storage', 0, -2); plat(G, A, 'storage', 0, 2);
    marks.P.forEach((p, i) => { const b = foundAt(G, M, H, 'P' + i, p, 0, { level: 2 }); plat(G, b, 'gun', 2, 0); });
    const Kb = foundAt(G, M, H, 'K', marks.K[0], 1, { capital: true, level: 3, tideAge: 36, type: 'rich', reserves: 240, hpK: 2 }); plat(G, Kb, 'gun', -2, 0);
    marks.T.forEach((p, i) => foundAt(G, M, H, 'T' + i, p, 1, { level: 2, tideAge: 27 }));
    H.unit(G, 0, 'carrier', ...marks.C[0], { tag: 'indomitable', name: 'Indomitable' });
    H.unit(G, 0, 'escortcarrier', ...marks.E[0], { tag: 'ec1' });
    marks.D.forEach(([x, y], i) => H.unit(G, 0, 'destroyer', x, y, { tag: 'dd' + (i + 1) }));
    marks.c.forEach(([x, y], i) => H.unit(G, 0, 'corvette', x, y, { tag: 'cv' + (i + 1) }));
    H.unit(G, 0, 'destroyer', ...marks.O[0], { tag: 'or1', name: "Ortiz's destroyer" });
    H.unit(G, 0, 'landingcraft', ...marks.L[0], { tag: 'or2', name: "Ortiz's landing craft" });
    for (const t of ['destroyer_program', 'platform_construction', 'modular_platforms', 'gun_platforms', 'artillery', 'dry_docks', 'crew_quarters']) G.players[0].research.done[t] = true;
    H.unit(G, 0, 'survey', A.x + 4, A.y + 3, { tag: 'sv1' });
    const t = (type, b, dx, dy) => H.unit(G, 1, type, b.x + dx * K, b.y + dy * K);
    t('fireship', Kb, -3, -2); t('fireship', Kb, -3, 2); t('gunboat', Kb, -3, 0); t('incendiary', Kb, -1, 3); t('skiff', Kb, 1, -3); t('prospector', Kb, 1, 2);
  },

  briefing: () => [
    sato("Commodore, every radar on the coast has Kade's boats massing east of the Terminal. Fireships, junks, the lot."),
    vance("Of course he is. We cleared his channel, so he goes for the one place every tanker on the shelves has to come to.", 'stern'),
    vance("Let him come. The Terminal has guns, I have aircraft, and the Home Fleet is days out. We hold until it arrives.", 'stern'),
    ortiz("My detachment's on your left, Commodore. One destroyer and a landing craft."),
    vance("Then keep them where I put them, Captain. No heroics today.", 'stern'),
  ],

  goals: {
    main: `Hold the Terminal until the Home Fleet arrives (${mins(RELIEF)}), or sink Kade's flagship`,
    lose: 'The Terminal is lost',
    deadline: RELIEF,
    progress: (G, M, H) => { const b = terminal(G); return `Terminal ${b ? Math.ceil(b.hp) : 0}/${b ? Math.round(b.max) : 0} HP${G.units.some(u => u.tag === 'pyre') ? ' · the Pyre is out' : ''}`; },
  },
  secondary: [
    { id: 'intact', name: 'Untouched', desc: 'The Terminal never falls below half HP', done: (G, M) => !M.flags.halfDown, live: (G, M) => !M.flags.halfDown },
    { id: 'pyre', name: 'The Pyre', desc: "Sink Kade's flagship", done: (G, M) => !!M.flags.pyreSunk, live: () => true },
    { id: 'rigs', name: 'Every Rig', desc: 'Lose none of your three bases', done: G => !['A', 'P0', 'P1'].some(k => lost(G, k, 0)), live: G => !['A', 'P0', 'P1'].some(k => lost(G, k, 0)) },
  ],
  clearAchievement: 'the-terminal',

  steps: [{
    id: 'hold',
    say: [sato("Your Escort Carrier's Air Wing hits from further than any gun Kade has, Commodore. Cheap to build, too: your doctrine. And your Carrier Strike (N) hits anything we can see.")],
    do: 'Hold the Terminal. Your carriers\' aircraft reach further than any gun Kade has: <b>strike his boats before they close</b>. Build more at the Admiralty.',
    markers: G => { const b = terminal(G); return b ? [{ x: b.x, y: b.y, r: 3, label: 'The Terminal' }] : []; },
    check: () => false,
  }],

  triggers: [
    { id: 'half', when: G => { const b = terminal(G); return !!b && b.hp <= b.max / 2; }, then: (G, M) => { M.flags.halfDown = true; }, say: [sato("The Terminal's down to half, Commodore!", 'worried')] },
    { id: 'pyreSunk', when: (G, M, H) => !!M.flags.pyreOut && !H.get(G, 'pyre'), then: (G, M) => { M.flags.pyreSunk = G.t; } },
  ],

  onChoice(G, M, H, id, opt) {
    if (id !== 'hesper') return;
    if (opt === 'ortiz') {
      for (const t of ['or1', 'or2']) { const u = H.get(G, t); if (u) u.locked = true; }
      H.say(G, [vance("...Go, Captain. You have until she reaches the Terminal. Then she's mine.", 'stern'), ortiz("Aye, Commodore!", 'pleased')]);
    } else H.say(G, [vance("Negative, Captain. Hold your position. Every gun on the Hesper before she reaches the Terminal.", 'stern'), ortiz("...Aye, Commodore.", 'worried'), sato("Nothing fires on her by itself, Commodore: she's ours, with our people aboard. You'll have to give the order. Right-click her.", 'worried')]);
  },

  tick(G, M, H, dt) {
    const F = M.flags;
    trickle(G, 0, BUDGET, dt);
    // fresh boats out of the fog, north and south in turn
    const wave = G.t >= 3 * R ? Math.floor(G.t / WAVES_EVERY) : 0;
    if (wave > (F.waves || 0)) {
      F.waves = wave; const north = wave % 2 === 1;
      const got = spawn(G, M, H, 1, G.t >= PYRE_AT ? ['fireship', 'incendiary', 'gunboat', 'skiff'] : ['fireship', 'gunboat', 'skiff'], north ? NORTH : SOUTH);
      const A = terminal(G); if (A) for (const u of got) u.order = { type: 'attack', target: A.id };
      H.say(G, [sato(north ? 'More of them coming in from the north, Commodore!' : 'Contacts to the south, closing!', 'worried')]);
    }
    if (G.t >= HESPER_AT && !F.hesperOut) launchHesper(G, M, H);
    if (F.hesperOut && !F.rescueDone) sailHesper(G, M, H);
    if (G.t >= PYRE_AT && !F.pyreOut) {
      F.pyreOut = true;
      const [s] = spawn(G, M, H, 1, ['incendiary'], box(42, 20, 50, 30), { hidden: false, track: false });
      if (s) { s.tag = 'pyre'; s.label = 'The Pyre'; s.hpK = 2; s.hp = s.max = s.max * 2; M.track.push('pyre'); }
      H.say(G, [kade("Vance! Come out where I can see you. I'm on the Pyre. Come and sink me.", 'stern'), sato("That's his flagship, Commodore: the junk with the black sails. Sink her and his boats lose heart.")]);
    }
  },

  won: (G, M) => G.t >= RELIEF || !!M.flags.pyreSunk,
  onWin: (G, M, H) => H.say(G, [
    ...(M.flags.pyreSunk
      ? [sato("The Pyre's going down! Their boats are scattering, Commodore!", 'pleased'), kade("You haven't seen the last of me, Vance! I'll burn you yet!", 'stern'), sato("He's off her in a skiff, sir. Gone into the smoke.")]
      : [sato("Ships on the horizon, Commodore. Ours. The Home Fleet!", 'pleased'), ...(M.choices.ruizOffer === 'refused' ? [hale("Hello, Elias. Sorry we're late.", 'pleased')] : [])]),
    vance("The Terminal stands. Good work, all of you.", 'pleased'),
    ...(M.flags.crewSaved ? [ortiz("Commodore. Forty-one crew off the Hesper, all alive.", 'pleased'), vance("...So I'm told. Don't make a habit of it, Captain.", 'neutral')]
      : M.flags.hesperFate ? [ortiz("The Hesper's crew, Commodore. Forty-one of them.", 'stern'), vance("Forty-one lives against the Terminal, Captain. I'd make the same call again tomorrow.", 'stern')] : []),
  ]),
  achievementsOnWin: (G, M) => (letOrtiz(M) && M.flags.crewSaved ? ['not-that-navy'] : []),
  choices: (G, M) => ({ hesper: letOrtiz(M) ? (M.flags.crewSaved ? 'saved' : 'lost') : 'sunk' }),
  lost: G => lost(G, 'A', 0),
  onLose: (G, M, H) => H.say(G, [sato("The Terminal's gone, Commodore. It's burning end to end.", 'worried'), vance("...", 'stern')]),
};

// ---------- the Hesper ----------
function launchHesper(G, M, H) {
  M.flags.hesperOut = G.t;
  // (Kade's crew jumped off once she was pointed at the Terminal: she steers herself, and no gun fires on her by itself)
  const p = at(16, 0), h = H.unit(G, 1, 'tanker', p.x, p.y + 1, { tag: 'hesper', locked: true, speedK: 0.45, name: 'The Hesper', a: Math.PI / 2 });
  h.noncombatant = true; M.track.push('hesper');
  H.say(G, [
    sato("Commodore, a tanker coming down from the north. She's... that's the Hesper. She's ours.", 'worried'),
    kade("Recognise her, Vance? Forty-one of your crew are still aboard, tied to the rails. She's full to the brim and she's lit.", 'pleased'),
    ortiz("Commodore, give me the detachment! I can get alongside her and get them off!", 'worried'),
    vance("If she reaches the Terminal she takes half of it with her, Captain.", 'stern'),
    { ...vance("...", 'stern'), choice: { id: 'hesper', options: [{ id: 'ortiz', label: 'Let Ortiz go after her' }, { id: 'sink', label: 'Hold the line: sink her' }] } },
  ]);
}
function sailHesper(G, M, H) {
  const h = H.get(G, 'hesper'), A = terminal(G), F = M.flags;
  const unlock = () => { for (const t of ['or1', 'or2']) { const u = H.get(G, t); if (u) { u.locked = false; u.order = { type: 'idle' }; u.path = []; } } };
  if (!h) { F.rescueDone = true; F.hesperFate ||= 'sunk'; unlock(); return; }
  if (!A) return;
  sailTo(G, h, A.x + 3, A.y);
  if (H.dist(h, A) <= 6) {
    // she blows up at the Terminal
    H.remove(G, h);
    A.hp = Math.max(1, A.hp - 160);
    for (const u of H.mine(G)) if (H.dist(u, A) <= 9) u.hp = Math.max(1, u.hp - 80);
    G.fx.push({ kind: 'boom', x: h.x, y: h.y, r: 4, t: 0, life: 1.4 }); G.slicks.push({ x: h.x, y: h.y, r: 3, until: G.t + 120, burnUntil: G.t + 40, burnTeam: 1 });
    F.hesperFate = 'blew'; F.rescueDone = true; unlock();
    H.say(G, [sato("The Hesper's gone up against the Terminal! Fire on the jetties!", 'worried'), ...(letOrtiz(M) ? [ortiz("No... no, we were nearly there.", 'worried')] : [])]);
    return;
  }
  // Ortiz's two ships go after her on their own; whoever gets alongside first brings the crew off
  if (letOrtiz(M)) {
    const chasers = ['or2', 'or1'].map(t => H.get(G, t)).filter(Boolean);
    for (const u of chasers) sailTo(G, u, h.x + 1.5, h.y);
    if (chasers.some(u => H.dist(u, h) <= 2.6)) {
      H.remove(G, h);
      F.crewSaved = G.t; F.rescueDone = true; F.hesperFate = 'saved'; unlock();
      H.say(G, [ortiz("We're aboard! Cutting them loose now... All forty-one, Commodore! We're scuttling her clear of the Terminal.", 'pleased'), vance("Get back in my line, Captain.", 'stern')]);
    }
  }
}

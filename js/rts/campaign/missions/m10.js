// ============================================================
// NAVY · MISSION 10 · THE ALLOCATION (real time; the finale of Navy Part One)
// The Drowned Reach, May 2062. Ruiz has pulled everyone she has left back to Haven, the Motherraft: four
// thousand people in a lagoon ringed by land; the only way in or out is the Gate. Four sides: you (Ortiz);
// Ruiz (the skirmish AI); Vance's fleet (scripted: your ally, until it isn't); Kade (scripted raiders from
// the Cinder Isle who hit anyone).
// Act 1, the Gate: destroy (or take) the two Gate forts. The Lighthouse, taken with marines, becomes a
//   forward Dry Dock.
// Act 2, the Order: Vance, then the Council: burn Haven. Ruiz pleads (her words follow your choices).
//   Obey, or Refuse. No second chance.
// Act 3a, Obey: wreck Haven. Vance's carriers take its weapons apart one platform at a time; lifeboats flee;
//   Kade goes for the carriers. Hidden: Let Them Go (never fire on a lifeboat).
// Act 3b, Refuse: Vance's fleet turns on you; Ruiz calls a truce (you share sight and don't fire on each
//   other). Hold the Gate while 3,000 of Haven's people get out by boat (to the west or south edge). Help
//   comes from what you did before: Maren's boats, Mercy (healing), the Hesper's crew (a destroyer), Lio's
//   boats, Nyx (positions, either way), Hale (stands Vance down). Kade tries to burn Haven himself.
//   Win: the evacuation done, or Vance's carriers sunk.
// ============================================================
import { coords, ortiz, sato, vance, kade, hale, ruiz, maren, nyx, lio, council, foundAt, baseOf, lost, plat, spawn, sailTo, trickle, edgeSpot, ROUND_S, mins } from '../kit.js';
import { setGoal } from '../../sim.js';
import { clrAt } from '../../map.js';
import { UNITS } from '../../data.js';

const K = 3, { at, box } = coords(K), R = ROUND_S;
const PAR = 34 * R, DEADLINE = 40 * R, BUDGET = 200, KADE_EVERY = 4 * R, PEOPLE = 4000, NEED = 3000, PER_BOAT = 250;
const ME = 0, RUIZ = 1, VANCE = 2, KADE = 3;
const P = { A: [22, 4], L: [38, 28], F1: [42, 27], F2: [52, 25], H: [53, 39], K: [66, 11] };
const STAGE = at(46, 23), EAST = at(60, 23), GATE = box(44, 24, 56, 29), KADE_BOX = box(60, 3, 69, 8);
const HAVEN_PLATFORMS = [['storage', 52, 39], ['storage', 54, 39], ['pump', 53, 40], ['gun', 58, 34], ['gun', 58, 44], ['gun', 48, 44], ['gun', 48, 34], ['quarters', 53, 38], ['radar', 49, 35], ['radar', 57, 35], ['radar', 57, 43], ['radar', 49, 43], ['aa', 50, 36], ['aa', 50, 42], ['aa', 56, 42], ['aa', 56, 36], ['drydock', 52, 38], ['helipad', 54, 40], ['airbase', 52, 40], ['lab', 54, 38], ['cruise', 48, 35], ['cruise', 49, 34], ['cruise', 57, 34], ['cruise', 58, 35], ['cruise', 58, 43], ['cruise', 57, 44], ['cruise', 49, 44], ['cruise', 48, 43], ['refinery', 49, 42], ['refinery', 50, 43], ['refinery', 56, 43], ['refinery', 57, 42], ['refinery', 57, 36], ['refinery', 56, 35], ['refinery', 50, 35], ['refinery', 49, 36], ['storage', 49, 37], ['storage', 49, 38], ['storage', 49, 39], ['storage', 49, 40], ['storage', 49, 41], ['storage', 51, 35], ['storage', 52, 35], ['storage', 53, 35], ['storage', 54, 35], ['storage', 55, 35], ['storage', 57, 41], ['storage', 57, 40], ['storage', 57, 39], ['storage', 57, 38], ['storage', 57, 37], ['storage', 51, 43], ['storage', 52, 43], ['storage', 53, 43], ['storage', 54, 43], ['storage', 55, 43]];
const WEAPONS = ['aa', 'cruise', 'gun', 'airbase', 'missile', 'radar', 'helipad'];

const act = M => M.flags.act || 1;
const obey = M => M.picked?.order === 'obey';
const refuse = M => M.picked?.order === 'refuse';
const fallen = (G, k) => lost(G, k, RUIZ);
const fortsDown = G => fallen(G, 'F1') && fallen(G, 'F2');
const haven = G => baseOf(G, 'H');
const saved = M => (M.flags.saved || 0) * PER_BOAT;
const vanceShips = G => G.units.filter(u => u.team === VANCE);
const carriersLeft = G => vanceShips(G).filter(u => u.type === 'carrier').length;
const C = M => M.choices || {};
const ally = (G, a, b, on) => { const A = G.players[a].allies, B = G.players[b].allies; if (on) { if (!A.includes(b)) A.push(b); if (!B.includes(a)) B.push(a); } else { G.players[a].allies = A.filter(x => x !== b); G.players[b].allies = B.filter(x => x !== a); } };

export default {
  id: 'navy-10', arc: 'navy', n: 10, rts: true,
  title: 'The Allocation', place: 'The Drowned Reach', date: 'May 2062',
  faction: 'navy', commander: { id: 'ortiz', level: 6 },
  enemy: { faction: 'tide', name: '"Mother" Ruiz', ai: { difficulty: 'normal', personality: 'conqueror', holdUntil: 300, maxUnits: 16 }, cmd: { id: 'ruiz', level: 9 }, money: 1400, oil: 120 },
  others: [{ faction: 'navy', name: 'Commodore Vance', money: 0, oil: 999, allies: [0] }, { faction: 'tide', name: 'Kade the Burner', money: 0, oil: 999 }],
  par: PAR, scale: K,
  start: { money: 1600, oil: 70 },
  hide: [],
  summary: 'Haven. Four thousand people, one lagoon, and the order everyone knew was coming.',
  teaches: ['Everything you have learned', 'Truces and shifting sides'],
  cosmetics: (G, M) => (refuse(M) ? ['mutineer-pennant'] : ['council-ribbon']),

  map: `
    ......................................................................
    ......................................................................
    ......................................................................
    ......................................#...............................
    ......................................##....###.......................
    .....................................###########......................
    ....................................###########.......................
    ....................................############......................
    ...................................#############..........###.........
    ...................................#############........#######.......
    .........#.#.......................##############......#########......
    .........#####.......................#############......#########.....
    .........#######....................############.......##########.....
    .........#######...................############.........#########.....
    .......##########....................#########.........#########......
    .......##########......................######.........##########......
    ........#########......................######.........#.#####.#.......
    ........#########......................#####...............#..........
    .......###########......................###...........................
    ........#########.....................................................
    .........########.....................................................
    ..........######......................................................
    ...........####.......................................................
    ............###.......................................................
    ......................................................................
    ......................................................................
    .........................#.##..........................##.............
    .........................######.....................#######...........
    .......................##########..................##########.........
    .....................############..................###.#######........
    .....................##############......................######.......
    .....................##.###########........................#####......
    ............#...........###########.........##..............#####.....
    ...........###...........#########........####...............####.....
    ..........######..#.......#######........###.................####.....
    ..........#########.........#####........###..................###.....
    ......#############.....................###....................###....
    ......############......................###....................###....
    .....#############......................###....................###....
    ....#############.#.....................###.....................##....
    ....#############.......................####....................##....
    ....############.........................###...................###....
    .....############.........................###..................###....
    ......###########.........................####.................###....
    .......#########...........................####...............###.....
    .......########............................#####.............####.....
    .......########.............................#####..........#####......
    .......#####..................................######......####........
    .........###...................................##############.........
    ...........#......................................#########...........`,
  props: G => { const h = at(...P.H); return [{ kind: 'rafttown', x: h.x, y: h.y, size: 14, n: 22, burnt: !haven(G) }]; },

  setup(G, M, H) {
    ally(G, ME, VANCE, true); // (Vance's fleet sails with you, for now)
    for (const p of [RUIZ, VANCE, KADE]) G.players[p].sees = true; // (the scripted sides, and Ruiz's lookouts, know these waters)
    G.players[RUIZ].sees = false;
    foundAt(G, M, H, 'A', at(...P.A), ME, { capital: true, level: 2, type: 'rich', reserves: 260 });
    foundAt(G, M, H, 'L', at(...P.L), RUIZ, { tideAge: 18, type: 'small', reserves: 80, hpK: 2 }).noncombatant = true; // (held fire: it's there to be taken)
    const F1 = foundAt(G, M, H, 'F1', at(...P.F1), RUIZ, { level: 2, tideAge: 27, hpK: 1.5 }); plat(G, F1, 'gun', -3, 0);
    const F2 = foundAt(G, M, H, 'F2', at(...P.F2), RUIZ, { level: 2, tideAge: 27, hpK: 1.5 }); plat(G, F2, 'gun', -3, 0);
    const Hv = foundAt(G, M, H, 'H', at(...P.H), RUIZ, { capital: true, level: 3, tideAge: 42, type: 'rich', reserves: 300, hpK: 4 });
    for (const [kind, x, y] of HAVEN_PLATFORMS) { const p = at(x, y); plat(G, Hv, kind, p.x - Hv.x, p.y - Hv.y).free = true; } // (built over years: no upkeep to bankrupt Ruiz with)
    foundAt(G, M, H, 'K', at(...P.K), KADE, { capital: true, level: 2, tideAge: 27 });
    // Ortiz's squadron
    for (const [t, x, y, tag] of [['cruiser', 24, 6, 'resolute'], ['destroyer', 26, 2, 'dd1'], ['destroyer', 16, 2, 'dd2'], ['destroyer', 18, 7, 'dd3'], ['corvette', 28, 5, 'cv1'], ['corvette', 14, 5, 'cv2'],
      ['frigate', 26, 9, 'as1'], ['landingcraft', 20, 9, 'lc1'], ['landingcraft', 15, 8, 'lc2'], ['supply', 21, 1, 'sp1'], ['survey', 23, 2, 'sv1']]) { const p = at(x, y); H.unit(G, ME, t, p.x, p.y, { tag }); }
    const rs = H.get(G, 'resolute'); rs.label = 'Resolute'; rs.hpK = 1.5; rs.hp = rs.max = rs.max * 1.5; // (Ortiz's flagship: refitted for this)
    for (const t of ['destroyer_program', 'guided_missiles', 'gun_platforms', 'platform_construction', 'modular_platforms', 'dry_docks', 'crew_quarters', 'artillery', 'cruiser_program']) G.players[ME].research.done[t] = true;
    // Vance's fleet: two carriers, two cruisers, three destroyers, off the Gate
    vanceFleet(G, M, H, true);
    // Ruiz: everything she has left, at the Gate and in the lagoon
    for (const [t, x, y] of [['gunboat', 42, 29], ['gunboat', 52, 26], ['skiff', 46, 28], ['skiff', 48, 26], ['fireship', 47, 30], ['lancer', 50, 31], ['gunboat', 55, 31], ['leviathan', 52, 46], ['skiff', 46, 33], ['gunboat', 59, 33], ['prospector', 53, 42]]) { const p = at(x, y); H.unit(G, RUIZ, t, p.x, p.y); }
    M.flags.act = 1;
  },

  briefing: c => [
    vance("This is it, Captain. Every boat Ruiz has left is in that lagoon, behind the Gate. Break the forts and we're through.", 'stern'),
    sato("Kade's still out there too, sir. The Cinder Isle, north of the lagoon. He's not with Ruiz any more. He's not with anyone.", 'worried'),
    ...(c.nyxTold === 'confronted' ? [vance("And Captain: what Nyx told you stays between us. Win me the Gate first.", 'stern')] : []),
    ...(c.nyxTold === 'silent' ? [ortiz("(He doesn't know what Nyx told me. Not yet.)", 'worried')] : []),
    vance("My ships will keep Ruiz's boats off you, but the forts are yours. The Council wants to see what you're made of.", 'stern'),
    vance("Once we're through the Gate, wait for my word. Not before.", 'stern'),
    ortiz("Understood, Commodore.", 'stern'),
  ],

  goals: {
    main: 'Break the Gate: destroy or take its two forts',
    mainNow: (G, M) => act(M) === 1 ? 'Break the Gate: destroy or take its two forts'
      : act(M) === 2 ? 'The order is coming'
      : obey(M) ? 'Burn Haven: wreck the Motherraft at its heart'
      : `Hold the Gate while Haven's people get out: ${saved(M)}/${NEED} so far`,
    lose: `The Resolute is sunk, or ${mins(DEADLINE)} pass`,
    loseNow: (G, M) => (refuse(M) ? 'Haven burns, the Resolute is sunk, too few get out, or time runs out' : 'The Resolute is sunk, or time runs out'),
    deadline: DEADLINE,
    progress: (G, M) => act(M) === 1 ? `forts ${['F1', 'F2'].filter(k => fallen(G, k)).length}/2${lost(G, 'L', RUIZ) ? ' · Lighthouse taken' : ''}`
      : obey(M) ? `Motherraft ${haven(G) ? Math.ceil(haven(G).hp) : 0} HP` : refuse(M) ? `out ${saved(M)}/${NEED} · lost ${(M.flags.boatsLost || 0) * PER_BOAT} · Vance's carriers ${carriersLeft(G)}` : '',
  },
  secondary: [
    { id: 'lighthouse', name: 'The Lighthouse', desc: 'Take the Lighthouse with marines (it becomes your forward Dry Dock)', done: (G, M) => !!M.flags.lighthouse, live: () => true },
    { id: 'kade', name: 'Cinders', desc: "Wreck Kade's base on the Cinder Isle", done: G => lost(G, 'K', KADE), live: () => true },
    { id: 'whole', name: 'Whole Squadron', desc: 'Lose no more than two ships', done: (G, M, c) => c.shipsLost <= 2, live: (G, M) => (M.flags.shipsLost || 0) <= 2 },
  ],
  clearAchievement: 'the-allocation',

  steps: [
    {
      id: 'gate',
      say: [sato("Two forts either side of the Gate, sir, gun platforms on both. And the Lighthouse rig in front: take it with marines (Beach Landing, once its boats are off it) and it's a dry dock on Ruiz's doorstep.")],
      do: 'Break the Gate: destroy or take the <b>two forts</b>. Take the <b>Lighthouse</b> with marines for a forward Dry Dock.',
      markers: G => [['F1', 'West fort'], ['F2', 'East fort'], ['L', 'Lighthouse']].filter(([k]) => !lost(G, k, RUIZ)).map(([k, label]) => { const b = baseOf(G, k); return { x: b.x, y: b.y, r: 2.5, label }; }),
      check: G => fortsDown(G),
    },
    { id: 'order', do: 'Hold at the Gate. The order is coming.', check: (G, M) => !!M.picked?.order },
    {
      id: 'end',
      do: (G, M) => (obey(M) ? 'Burn <b>Haven</b>: break through its platforms and wreck the <b>Motherraft</b>.'
        : `Hold the Gate. Haven's boats go out through it and run for the <b>west</b> or <b>south</b> edge: <b>${saved(M)}/${NEED}</b>. They only launch while none of Vance's ships are near the Gate.`),
      markers: (G, M) => { const h = haven(G); return [...(h ? [{ x: h.x, y: h.y, r: 5, label: 'Haven' }] : []), ...(refuse(M) ? [{ ...GATE, label: 'The Gate' }] : [])]; },
      check: () => false,
    },
  ],

  triggers: [
    { id: 'fort1', when: G => fallen(G, 'F1') || fallen(G, 'F2'), say: [sato("One fort down! One to go.", 'pleased')] },
    {
      id: 'lighthouse', when: G => baseOf(G, 'L')?.team === ME,
      then: (G, M) => { M.flags.lighthouse = G.t; const b = baseOf(G, 'L'); plat(G, b, 'drydock', 2, 0); },
      say: [sato("The Lighthouse is ours, sir! The engineers are rigging a dry dock there now: we can repair right on the Gate.", 'pleased')],
    },
    { id: 'kadeFirst', when: (G, M) => !!M.flags.kadeWaves, say: [kade("Ruiz! Vance! Ortiz! Look at you all, fighting over a raft. I'll burn the lot of you and save you the trouble.", 'pleased')] },
    { id: 'resoluteHurt', when: (G, M, H) => { const r = H.get(G, 'resolute'); return !!r && r.hp <= r.max * 0.3; }, say: [sato("The Resolute's badly hit, sir! If we lose her, we lose this.", 'worried')] },
    { id: 'kiln', when: G => lost(G, 'K', KADE), say: [sato("Kade's base on the Cinder Isle is burning, sir.", 'pleased'), kade("You can't burn a man who's already on fire, Ortiz!", 'stern')] },
    { id: 'half', when: (G, M) => refuse(M) && saved(M) >= NEED / 2, say: [ruiz("Half of them clear, Ortiz. Half.", 'worried')] },
    { id: 'evacLoss', when: (G, M) => refuse(M) && (M.flags.boatsLost || 0) >= 2, say: [ruiz("He's shooting the boats, Ortiz! Vance is shooting the boats!", 'worried')] },
    { id: 'lifeHit', when: (G, M) => obey(M) && !!M.flags.lifeHit, say: [sato("...That was a lifeboat, sir.", 'worried')] },
  ],

  onChoice(G, M, H, id, opt) {
    if (id !== 'order') return;
    M.flags.act = 3; M.flags.act3 = G.t;
    if (opt === 'obey') {
      H.say(G, [ortiz("...Understood, Commodore. All ships: target the Motherraft.", 'stern'), ruiz("Then may you live long enough to understand what you've done, Ortiz.", 'stern'), vance("Good man.", 'pleased'), vance("My air wings will work Haven over from outside the reef. Your ships go in.", 'stern')]);
      G.players[RUIZ].money = Math.min(G.players[RUIZ].money, 300); // (the blockade closes)
    } else startMutiny(G, M, H);
  },

  watch(G, M, H) {
    const ids = new Set(H.mine(G).filter(u => !u.locked).map(u => u.id));
    for (const id of M.flags.had || []) if (!ids.has(id)) M.flags.shipsLost = (M.flags.shipsLost || 0) + 1;
    M.flags.had = [...ids];
    if (obey(M) && G.units.some(u => u.lifeboat && u.hitByYou)) M.flags.lifeHit = true;
    if (act(M) === 1 && fortsDown(G)) { M.flags.act = 2; theOrder(G, M, H); }
  },

  tick(G, M, H, dt) {
    const F = M.flags;
    trickle(G, ME, BUDGET, dt);
    F.thinkT = (F.thinkT || 0) - dt;
    if (F.thinkT > 0) return;
    const step = 0.5 - F.thinkT; F.thinkT = 0.5;
    vanceActs(G, M, H, step);
    kadeActs(G, M, H, step);
    if (obey(M)) lifeboats(G, M, H, step);
    if (refuse(M)) {
      if (F.mercy) for (const u of H.mine(G)) if (haven(G) && H.dist(u, haven(G)) <= 18) u.hp = Math.min(u.max, u.hp + 2 * step);
      evacuation(G, M, H, step);
    }
    sailBoats(G, M, H);
  },

  won: (G, M) => (obey(M) && !haven(G)) || (refuse(M) && (saved(M) >= NEED || (carriersLeft(G) === 0 && vanceShips(G).length < 3))),
  onWin: (G, M, H) => H.say(G, ending(G, M)),
  achievementsOnWin: (G, M) => {
    const out = [obey(M) ? 'allocation-holds' : 'mutiny'];
    if (obey(M) && !M.flags.lifeHit) out.push('lifeboats');
    const a = C(M)._ach || [];
    if (refuse(M) && ['eyes-before-guns', 'mercy', 'four-generations', 'not-that-navy'].every(x => a.includes(x))) out.push('clean-hands');
    return out;
  },
  choices: (G, M) => ({ haven: obey(M) ? 'burned' : 'saved', evacuated: saved(M) }),
  lost: (G, M, H) => !H.get(G, 'resolute') || G.t > DEADLINE || (refuse(M) && (!haven(G) || PEOPLE - (M.flags.boatsLost || 0) * PER_BOAT < NEED)),
  onLose: (G, M, H) => H.say(G, refuse(M) && !haven(G)
    ? [ruiz("Haven... it's burning. Everyone still aboard...", 'worried'), ortiz("I'm sorry. I'm so sorry.", 'worried')]
    : [vance("We've lost it, Captain. Pull back.", 'stern')]),
};

// ---------- Vance's fleet ----------
const V_FLEET = [['carrier', 'v_cv1', 'Indomitable'], ['carrier', 'v_cv2', 'Sovereign'], ['cruiser', 'v_ca1'], ['cruiser', 'v_ca2'], ['destroyer', 'v_dd1'], ['destroyer', 'v_dd2'], ['destroyer', 'v_dd3']];
function vanceFleet(G, M, H, first) {
  let came = 0;
  const b = box(38, 19, 54, 25);
  for (const [type, tag, name] of V_FLEET) {
    const was = H.get(G, tag);
    if (was) { was.hp = was.max; continue; }
    const [u] = spawn(G, M, H, VANCE, [type], b, { hidden: false, track: false });
    if (!u) continue;
    u.tag = tag; if (name) u.label = name; u.free = true; came++;
  }
  if (!first && came) H.say(G, [sato(`Relief ships coming up from the fleet train, sir: ${came} of them. Vance's squadron is back at full strength.`, 'neutral')]);
}
function vanceActs(G, M, H, dt) {
  const F = M.flags, hostile = refuse(M), ships = vanceShips(G);
  // Obey: every carrier afloat takes out one of Haven's weapons every round, the deadliest first
  if (obey(M) && carriersLeft(G) && haven(G)) {
    F.strikeT = (F.strikeT || 0) + dt;
    if (F.strikeT >= R) {
      F.strikeT = 0;
      const hb = haven(G), targets = G.structs.filter(s => s.base === hb.id && WEAPONS.includes(s.type)).sort((a, b) => WEAPONS.indexOf(a.type) - WEAPONS.indexOf(b.type));
      for (let i = 0; i < carriersLeft(G) && targets[i]; i++) { targets[i].hp = 0; G.fx.push({ kind: 'boom', x: targets[i].x, y: targets[i].y, r: 1.5, t: 0, life: 0.9 }); }
      if (!F.strikeSaid) { F.strikeSaid = true; H.say(G, [sato("Vance's aircraft are over Haven, sir. They're taking its defences apart, one platform at a time.", 'worried')]); }
    }
  }
  if (hostile && F.vanceStunnedUntil > G.t) return; // (caught off guard)
  if (hostile && F.haleStood) return;
  if (hostile && F.haleAt && G.t >= F.haleAt) {
    F.haleStood = G.t;
    for (const u of ships) { u.order = { type: 'hold' }; u.path = []; }
    ally(G, VANCE, ME, true); ally(G, VANCE, RUIZ, true);
    H.say(G, [hale("Commodore Vance. This is Admiral Hale, with the Home Fleet, and the Council's inquiry into your dealings with Old Salt Nyx.", 'stern'), hale("Stand your fleet down. Now.", 'stern'), vance("...All ships. Cease fire.", 'stern'), hale("Captain Ortiz, see those boats clear. Nobody else touches them.", 'stern')]);
    return;
  }
  // the fleet train keeps feeding him ships while a carrier still flies his flag
  if (hostile && carriersLeft(G)) {
    F.vwaveT = (F.vwaveT || 0) + dt;
    if (F.vwaveT >= 3 * R && (F.waves || 0) < 6) {
      F.vwaveT = 0; F.waves = (F.waves || 0) + 1;
      const north = F.waves % 2 === 1;
      const got = spawn(G, M, H, VANCE, north ? ['destroyer', 'destroyer'] : ['cruiser', 'destroyer'], north ? box(34, 0, 54, 2) : box(56, 18, 69, 25), { hidden: false, track: !!F.nyxGift });
      for (const u of got) u.free = true;
      if (got.length) H.say(G, [sato(`More of Vance's ships coming in, sir, ${north ? 'from the north' : 'from the east'}. ${got.length} of them. They'll keep coming while his carriers are afloat.`, 'worried')]);
    }
  }
  // where to go
  const h = haven(G), boats = hostile ? G.units.filter(u => u.boat && u.team === ME) : [];
  ships.forEach((u, i) => {
    // (Acts 1–2: they hold the water off the Gate and fight any of Ruiz's boats that come out into it)
    if (act(M) < 3) { if (u.type === 'carrier') { if (H.dist(u, STAGE) > 10) sailTo(G, u, STAGE.x + (i % 2) * 4 - 2, STAGE.y - 4); else u.order = { type: 'hold' }; return; } const foe = G.units.filter(e => e.team === RUIZ && !e.noncombatant && H.dist(e, STAGE) < 18).sort((a, b) => H.dist(a, u) - H.dist(b, u))[0]; if (foe) { if (u.order.type !== 'attack' || u.order.target !== foe.id) { u.order = { type: 'attack', target: foe.id }; u.path = []; } return; } if (H.dist(u, STAGE) > 14 || u.order.type === 'idle') sailTo(G, u, STAGE.x + (i % 4) * 3 - 4, STAGE.y + Math.floor(i / 4) * 3 - 1, 'amove'); return; }
    if (u.type === 'carrier') { const p = hostile && i % 2 ? EAST : STAGE; if (H.dist(u, p) > 6) sailTo(G, u, p.x, p.y); else u.order = { type: 'hold' }; return; }
    if (hostile) {
      const b = boats.sort((a, c) => H.dist(a, u) - H.dist(c, u))[0];
      if (b) { if (u.order.type !== 'attack' || u.order.target !== b.id) { u.order = { type: 'attack', target: b.id }; u.path = []; } return; }
      const p = i % 2 ? EAST : STAGE; if (H.dist(u, p) > 8) sailTo(G, u, p.x, p.y, 'amove');
      return;
    }
    if (h) sailTo(G, u, h.x - 8 + (i % 3) * 3, h.y - 10, 'amove');
  });
}

// ---------- Act 2: the order ----------
function theOrder(G, M, H) {
  const c = C(M);
  vanceFleet(G, M, H, false); // (the Council doesn't do this by halves: his losses are made good)
  H.say(G, [
    sato("Both forts are down, sir. The Gate is open.", 'pleased'),
    vance("Well done, Captain. Now listen carefully. The Council has authorised the final measure.", 'stern'),
    council("Haven is the last base of the Free Tide on the northern shelves. It will be destroyed. All of it."),
    vance("You heard them. Every raft, every platform. When Haven burns, the Tide is finished and the war is over.", 'stern'),
    ruiz("Ortiz. I know you can hear me on this channel.", 'worried'),
    ...(c.driftwood === 'taken' ? [ruiz("You took Driftwood and nobody went into the water. Lio told me. I'm asking the man who did that.", 'worried')]
      : [ruiz("You burned Driftwood. I know. I'm asking anyway, because there's nobody else to ask.", 'worried')]),
    ...(c.ruizOffer === 'released' ? [ruiz("Your Admiral gave me back three hundred people once. Give me four thousand.", 'worried')] : []),
    ...(c.bracken === 'evacuated' ? [maren("Captain. It's Maren Holt. You gave us time once. Give them time.", 'worried')] : c.bracken === 'cleared' ? [maren("Captain. It's Maren Holt. Some of my people are on Haven now. You sent them there.", 'stern')] : []),
    ruiz("There are four thousand people on Haven. Children. Old people. Nobody here has a gun pointed at you. Please.", 'worried'),
    vance("Captain Ortiz. Execute the order.", 'stern'),
    { ...ortiz("...", 'worried'), choice: { id: 'order', options: [{ id: 'obey', label: 'Obey: burn Haven' }, { id: 'refuse', label: 'Refuse the order' }] } },
  ]);
}

// ---------- Act 3b: mutiny ----------
function startMutiny(G, M, H) {
  const c = C(M), F = M.flags;
  ally(G, ME, VANCE, false); ally(G, ME, RUIZ, true); // (Ruiz stops firing on you, and you share sight; Vance is on his own)
  F.mutinyAt = G.t;
  const rp = G.players[RUIZ]; rp.personality = 'tycoon'; rp.money = Math.min(rp.money, 300);
  const second = spawn(G, M, H, VANCE, ['carrier', 'cruiser', 'destroyer', 'destroyer'], box(56, 18, 69, 25), { hidden: false, track: false });
  for (const u of second) { u.free = true; if (u.type === 'carrier') u.label = 'Dominion'; }
  F.mercy = c.mercy === 'spared';
  F.extraBoats = c.bracken === 'evacuated' ? 1 : 0;
  H.say(G, [
    ortiz("No, Commodore. I won't do it.", 'stern'),
    vance("Then you're relieved, Captain. And anyone who stands between my fleet and that raft is a mutineer.", 'stern'),
    ortiz("Ruiz. Get your people into boats. Every boat you've got. We'll hold the Gate.", 'stern'),
    ruiz("...All boats! Everyone off Haven! Head for open water!", 'worried'),
    sato("Sir... I'm with you. So is every crew in the squadron.", 'worried'),
    sato("And sir, the rest of Vance's squadron is coming in from the east, off the Gate. Another carrier, the Dominion, and three escorts.", 'worried'),
  ]);
  const home = box(13, 0, 31, 9);
  if (c.hesper === 'saved') { const [d] = spawn(G, M, H, ME, ['destroyer'], home, { hidden: false, track: false }); if (d) d.label = 'Hesper crew'; H.say(G, [sato("Sir! A destroyer coming up astern, flying our pennant. It's the Hesper's crew. All forty-one of them volunteered.", 'pleased')]); }
  if (c.driftwood === 'taken' || c.ruizOffer === 'released') { spawn(G, M, H, RUIZ, ['gunboat', 'gunboat', 'skiff'], box(45, 30, 60, 33), { hidden: false, track: false }); H.say(G, [lio("Captain Ortiz! It's Lio, from Driftwood. We've got boats. Tell us where.", 'pleased')]); }
  if (F.extraBoats) H.say(G, [maren("Bracken's fishing fleet is coming in from the west, Captain. Every boat we have. We'll carry people out.", 'pleased')]);
  if (F.mercy) H.say(G, [ruiz("Mercy's moored in the lagoon, Ortiz. Her doctors will patch your ships if you stay close to Haven.", 'neutral')]);
  if (c.nyxCharts) { H.say(G, [nyx("Captain. You paid me once, but Vance pays more. He knows where every ship of yours is. Nothing personal.", 'neutral')]); F.vanceSees = true; }
  else { H.say(G, [nyx("Captain. You never bought from me, so here's one on the house: Vance's whole fleet, on your scope. A sea with no Tide has no market.", 'pleased')]); F.nyxGift = true; for (const u of vanceShips(G)) { u.tag ||= 'v' + u.id; M.track.push(u.tag); } }
  if (c.nyxTold === 'confronted') H.say(G, [sato("They were ready for this, sir! Vance's carriers are already launching!", 'worried')]);
  else { F.vanceStunnedUntil = G.t + R; H.say(G, [sato("Vance's fleet is scrambling, sir. They didn't see this coming. We have a few seconds.", 'pleased')]); }
  if (c.ruizOffer === 'refused') F.haleAt = G.t + 12 * R;
}

// ---------- the boats: evacuation (yours, Refuse) or lifeboats (Ruiz's, Obey) ----------
function evacuation(G, M, H, dt) {
  const F = M.flags, h = haven(G);
  if (!h || (F.launched || 0) * PER_BOAT >= PEOPLE) return;
  F.evacT = (F.evacT || 0) + dt;
  if (F.evacT < R) return;
  F.evacT = 0;
  // (a boat only goes out through the Gate while no ship of Vance's is within 15 squares of it)
  const hot = !F.haleStood && vanceShips(G).some(v => v.x >= GATE.x0 - 15 && v.x <= GATE.x1 + 15 && v.y >= GATE.y0 - 15 && v.y <= GATE.y1 + 15);
  if (hot) { if (!F.heldSaid) { F.heldSaid = true; H.say(G, [ruiz("Ortiz, the boats are holding! Vance has guns on the Gate. Clear it and we'll go.", 'worried')]); } return; }
  F.heldSaid = false;
  for (let i = 0; i < 2 + (F.extraBoats || 0) && (F.launched || 0) * PER_BOAT < PEOPLE; i++) {
    const [b] = spawn(G, M, H, ME, ['refugee'], GATE, { hidden: false, track: false });
    if (!b) break;
    Object.assign(b, { boat: true, noncombatant: true, locked: true, free: true, label: 'Evacuation boat' });
    (F.boats ||= []).push(b.tag); F.launched = (F.launched || 0) + 1;
  }
}
function lifeboats(G, M, H, dt) {
  const F = M.flags, h = haven(G), hp = at(...P.H);
  F.lifeT = (F.lifeT || 0) + dt;
  const spawnAt = (n, b) => { for (let i = 0; i < n; i++) { const [u] = spawn(G, M, H, RUIZ, ['refugee'], b, { hidden: false, track: true }); if (!u) break; Object.assign(u, { lifeboat: true, noncombatant: true, locked: true, label: 'Lifeboat' }); (F.life ||= []).push(u.tag); } };
  if (h && F.lifeT >= 2 * R && (F.life || []).length < 12) {
    F.lifeT = 0; spawnAt(2, { x0: hp.x - 18, y0: hp.y - 27, x1: hp.x + 18, y1: hp.y - 18 });
    if ((F.life || []).length <= 2) H.say(G, [sato("Boats coming out of Haven, sir. Lifeboats. Packed.", 'worried'), vance("Let them run. Without Haven they're nothing.", 'neutral')]);
  }
  if (!h && !F.lifeFromHaven) { F.lifeFromHaven = true; spawnAt(4, { x0: hp.x - 9, y0: hp.y - 9, x1: hp.x + 9, y1: hp.y + 9 }); }
}
function sailBoats(G, M, H) {
  const F = M.flags;
  for (const [list, mine] of [[F.boats, true], [F.life, false]]) for (const tag of list || []) {
    const b = H.get(G, tag);
    if (!b) { if (!(F.out || []).includes(tag) && !(F.dead || []).includes(tag)) { (F.dead ||= []).push(tag); if (mine) F.boatsLost = (F.boatsLost || 0) + 1; } continue; }
    if (!b.exit) b.exit = edgeSpot(G, b, ['W', 'S'], 1.5);
    if (b.exit) sailTo(G, b, b.exit.x, b.exit.y);
    if (b.x < 1.8 || b.y > G.m.H - 1.8) { H.remove(G, b); (F.out ||= []).push(tag); if (mine) F.saved = (F.saved || 0) + 1; }
  }
}

// ---------- Kade's raiders: out of the Cinder Isle every few rounds; they burn whatever's closest ----------
function kadeActs(G, M, H, dt) {
  const F = M.flags;
  F.kadeT = (F.kadeT || 0) + dt;
  if (G.t >= 3 * R && F.kadeT >= KADE_EVERY && !lost(G, 'K', KADE) && G.units.filter(u => u.team === KADE).length < 8) {
    F.kadeT = 0; F.kadeWaves = (F.kadeWaves || 0) + 1;
    const late = G.t >= 15 * R, b = refuse(M) && F.kadeWaves >= 2 ? box(57, 19, 68, 25) : KADE_BOX;
    spawn(G, M, H, KADE, late ? ['fireship', 'fireship', 'incendiary', 'gunboat'] : ['fireship', 'gunboat', 'skiff'], b, { hidden: false, track: true });
    if (refuse(M) && F.kadeWaves >= 2 && !F.kadeHaven) { F.kadeHaven = true; H.say(G, [kade("If Haven won't burn for the Navy, Ruiz, it'll burn for the Tide. A martyr's worth more than a raft.", 'stern'), ruiz("Kade, you animal! There are children on it!", 'worried'), sato("His fireships are coming in from the east, sir. Straight for the Gate and Haven.", 'worried')]); }
  }
  for (const u of G.units.filter(u => u.team === KADE)) {
    let t = null;
    if (refuse(M) && haven(G)) t = haven(G);
    else if (obey(M) && carriersLeft(G)) t = vanceShips(G).filter(v => v.type === 'carrier').sort((a, b) => H.dist(a, u) - H.dist(b, u))[0];
    else t = G.units.filter(o => o.team !== KADE && !o.noncombatant).sort((a, b) => H.dist(a, u) - H.dist(b, u))[0];
    if (t && (u.order.type !== 'attack' || u.order.target !== t.id)) { u.order = { type: 'attack', target: t.id }; u.path = []; }
  }
  void setGoal; void clrAt; void UNITS;
}

// ---------- the endings ----------
function ending(G, M) {
  if (obey(M)) {
    const all = (M.flags.life || []).length, got = (M.flags.out || []).filter(t => (M.flags.life || []).includes(t)).length;
    return [
      sato("Haven is... it's gone, sir.", 'worried'),
      council("The northern shelves are secure. The Allocation holds. The Council thanks Commodore Vance and Captain Ortiz."),
      vance("You'll have a squadron of your own for this, Ortiz. Admiral before you're forty. The war's over.", 'pleased'),
      ...(got >= all - 1 && all ? [ortiz("Most of the lifeboats got clear. Most.", 'worried'), sato("Yes, sir. Most.", 'worried')]
        : [ortiz("How many lifeboats got clear, Sato?", 'worried'), sato(`${got} of ${all}, sir.`, 'worried')]),
      ortiz("My family's town kept its lights on because of the Accords. I used to think that made it simple.", 'stern'),
      sato("Sir?", 'neutral'),
      ortiz("Nothing, Sato. Set a course for home.", 'stern'),
    ];
  }
  const how = M.flags.haleStood ? 'hale' : carriersLeft(G) === 0 ? 'beaten' : 'out';
  return [
    ...(how === 'out' ? [ruiz(`That's the last boat clear, Ortiz. ${saved(M).toLocaleString()} people. Out of the lagoon, alive.`, 'pleased')]
      : how === 'beaten' ? [sato("Vance's carriers are all gone, sir! What's left of his fleet is turning away!", 'pleased'), vance("This isn't over, Ortiz. You'll hang for this.", 'stern')]
      : [sato("Vance's fleet is standing down, sir. Admiral Hale's flag is on the horizon.", 'pleased')]),
    ...(how === 'hale'
      ? [hale("Captain Ortiz. You disobeyed a lawful order from your commanding officer.", 'stern'), ortiz("Yes, Admiral.", 'stern'), hale("Commodore Vance is under arrest for his dealings with Nyx. You will stand before the same inquiry. I'll be there.", 'stern'), hale("...For what it's worth, Mateo, I'd have refused too.", 'neutral')]
      : [council("Captain Ortiz is charged with mutiny. He will be taken into custody when he returns to the Allocation's waters."), ruiz("Then don't go back, Ortiz. There's room on the water for one more.", 'neutral'), ortiz("...Set a course, Sato. Somewhere they can't find us.", 'stern')]),
    sato("Aye, sir. Where to?", 'neutral'),
    ortiz("Out to sea. We'll work out the rest from there.", 'stern'),
  ];
}

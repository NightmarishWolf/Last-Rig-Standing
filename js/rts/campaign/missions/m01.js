// ============================================================
// NAVY · MISSION 1 · FIRST WATCH (real time)
// Corrigan Shelf, March 2061. Captain Mateo Ortiz's first command: two Picket Boats, sent to find out
// why Rig 7 went silent. Teaches: selecting and moving ships, gunnery, pausing, fog of war, contacts.
// Secondary: On the Clock (par), Clean Hull (no damage). Hidden: No Quarter (sink the fleeing skiff).
// The map is the turn-based one scaled ×4: (x, y) on the old map is at(x, y) here.
// ============================================================
import { line } from '../line.js';
import { setGoal } from '../../sim.js';

const K = 4, at = (x, y) => ({ x: x * K + K / 2, y: y * K + K / 2 });
const RIG7 = at(19, 3), PAR = 150;
const sato = (t, m) => line('sato', t, m), hale = (t, m) => line('hale', t, m), ortiz = (t, m) => line('ortiz', t, m);

export default {
  id: 'navy-1', arc: 'navy', n: 1, rts: true,
  title: 'First Watch', place: 'Corrigan Shelf', date: 'March 2061',
  faction: 'navy', commander: { id: 'ortiz', level: 1 },
  enemy: { faction: 'tide', name: 'Free Tide' },
  par: PAR, scale: K, talkPauses: true,
  start: { money: 300, oil: 20 },
  hide: ['shipyard', 'research', 'market', 'world', 'commander', 'build'],
  summary: 'Rig 7 has gone silent. Take two Picket Boats up the Narrows and find out why.',
  teaches: ['Selecting and moving', 'Gunnery', 'Pausing', 'Fog of war', 'Contacts'],

  map: `
    ....................######
    .....................#####
    .......................###
    ...................R....##
    .....................K....
    ..........................
    ..######.........####.....
    ###########....########...
    #########........#########
    ###...................####
    ........................##
    ....P....................#
    ..A......................#
    ....P....................#
    #........T.....###......##
    ###..#################.###
    ##########################
    ##########################`,
  props: (G, M) => [{ kind: 'derelictRig', x: RIG7.x, y: RIG7.y, size: 3, label: 'Rig 7', flag: M.wonAt !== null }],

  setup(G, M, H, marks) {
    const [ax, ay] = marks.A[0];
    H.base(G, 0, ax, ay, { capital: true, type: 'small', reserves: 60, id: 'd_corrigan' });
    marks.P.forEach(([x, y], i) => H.unit(G, 0, 'patrol', x, y, { tag: 'pk' + (i + 1) }));
    const [tx, ty] = marks.T[0];
    H.unit(G, 1, 'target', tx, ty, { tag: 'target', locked: true, speedK: 0.001, name: 'Target barge' });
    const [kx, ky] = marks.K[0];
    H.unit(G, 1, 'skiff', kx, ky, { tag: 'skiff', locked: true, a: -Math.PI / 2 });
  },

  briefing: [
    hale("Rig 7 on the Corrigan Shelf has been silent for forty hours. No distress call. Nothing on the weather charts."),
    hale("You have two Picket Boats at Corrigan Point. Take them through the Narrows, find the rig, and tell me what you see."),
    ortiz("And if someone's out there, Admiral?", 'worried'),
    hale("Then you do what the Accords require of you, Captain. Hale out.", 'stern'),
  ],

  goals: { main: 'Reach Rig 7', lose: 'Both Picket Boats are sunk' },
  secondary: [
    { id: 'clock', name: 'On the Clock', desc: 'Reach Rig 7 within {par}', done: (G, M, c) => c.time <= c.par, live: (G, M) => (M.wonAt ?? G.t) <= PAR },
    { id: 'clean', name: 'Clean Hull', desc: 'Finish without losing any HP', done: (G, M, c) => c.keptShare >= 1,
      live: (G, M) => Object.entries(M.units0).every(([id, hp]) => (G.units.find(u => u.id === +id)?.hp ?? 0) >= hp) },
  ],
  clearAchievement: 'first-watch',

  steps: [
    {
      id: 'select',
      say: [
        sato("Captain on the bridge. Both pickets are fuelled and crewed, sir."),
        sato("Your orders. Pick a boat and we'll get her moving."),
      ],
      do: '<b>Click</b> one of your Picket Boats to select it, or drag a box round both.',
      markers: (G, M, H) => H.mine(G).map(u => ({ x: u.x, y: u.y, r: 1.4 })),
      check: (G, M, H, ui) => (ui.sel || []).some(u => u.team === 0),
    },
    {
      id: 'move',
      say: [
        sato("Right-click the water and she'll sail there. Right-click with both selected and they go together."),
        sato("Before we go hunting, the gun crews want a live run. The target barge is anchored off the Point."),
      ],
      do: '<b>Right-click</b> the sea to sail. Take a boat close to the <b>target barge</b>.',
      markers: (G, M, H) => { const t = H.get(G, 'target'); return t ? [{ x: t.x, y: t.y, r: 2, label: 'Target barge' }] : []; },
      check: (G, M, H) => { const t = H.get(G, 'target'); return !t || H.mine(G).some(u => H.dist(u, t) <= 4.5); },
    },
    {
      id: 'gunnery',
      say: [sato("In range. Our guns fire on their own at anything hostile they can reach. To pick the target yourself, right-click it.")],
      do: '<b>Right-click the target barge</b> to attack it.',
      markers: (G, M, H) => { const t = H.get(G, 'target'); return t ? [{ x: t.x, y: t.y, r: 2, label: 'Fire!' }] : []; },
      check: (G, M, H) => !H.get(G, 'target'),
      done: (G, M, H) => H.say(G, [
        sato("Direct hit. She's going down.", 'pleased'),
        sato("The light gun reaches three and a half squares. Hover a ship's button to see its guns and range."),
      ]),
    },
    {
      id: 'pause',
      say: [sato("One more thing, Captain. When it gets busy, take a breath: the whole shelf waits for you.")],
      do: 'Press <b>Space</b> to pause. You can still give orders while paused. Press <b>Space</b> again to carry on.',
      spot: '#pause',
      check: (G, M, H, ui) => !!ui.pausedOnce && !G.paused,
      done: (G, M, H) => H.say(G, [sato("Good. Pause whenever you need to think. The Tide won't wait for you, but the clock will.")]),
    },
    {
      id: 'narrows',
      say: [
        sato("Rig 7 is north, past the Spit. The only way through is the Narrows."),
        sato("Past there the charts go dark. We see as far as our boats can see, and no further."),
      ],
      do: 'Sail <b>north through the Narrows</b>. The fog lifts wherever your ships can see.',
      markers: [{ x0: 11 * K, y0: 6 * K, x1: 15 * K, y1: 9 * K, label: 'The Narrows' }],
      check: (G, M, H) => H.mine(G).some(u => u.y <= 6 * K - 1),
      done: (G, M, H) => { if (H.get(G, 'skiff')) M.track.push('skiff'); },
    },
    {
      id: 'contact',
      say: [
        sato("Radar contact just past the rig. Small. Could be a fishing boat. Could be debris.", 'worried'),
        sato("It's the \"?\" on the map: we know something's there and roughly where, not what it is. We need eyes on it."),
      ],
      do: 'Close in until a ship can <b>see</b> the contact, to identify it.',
      markers: (G, M, H) => { const k = H.get(G, 'skiff'); return k ? [{ x: k.x, y: k.y, r: 3, label: 'Contact' }] : []; },
      check: (G, M, H) => M.fired.identified !== undefined || !H.get(G, 'skiff'),
    },
    {
      id: 'rig7',
      do: 'Reach <b>Rig 7</b>: bring a ship right up to it.',
      markers: [{ x: RIG7.x, y: RIG7.y, r: 3, label: 'Rig 7' }],
      check: (G, M, H) => H.near(G, 0, RIG7.x, RIG7.y, 4.5),
      done: (G, M) => { M.flags.arrived = true; },
    },
  ],

  triggers: [
    {
      id: 'identified',
      when: (G, M, H) => M.step >= 5 && H.get(G, 'skiff') && H.seen(G, 'skiff'),
      then: (G, M) => { M.flags.flee = true; },
      say: [
        sato("Visual! Free Tide skiff, riding low in the water. She's carrying something heavy.", 'stern'),
        ortiz("Our oil.", 'stern'),
        sato("She's turning north, Captain. Running. Your call.", 'worried'),
      ],
    },
    {
      id: 'sunk',
      when: (G, M, H) => M.step >= 4 && !H.get(G, 'skiff') && !M.flags.escaped,
      then: (G, M, H) => H.achieve(G, 'no-quarter'),
      say: [sato("She's gone under. Oil on the water. No one in it.", 'stern'), ortiz("Log it, Lieutenant. Then get us to that rig.", 'stern')],
    },
    { id: 'shot', when: (G, M) => !!M.flags.wasShot, say: [sato("We're hit! Their deck gun reaches two and a half squares. Ours reaches three and a half: keep her at arm's length.", 'worried')] },
  ],

  watch(G, M, H) { if (H.mine(G).some(u => u.hitBy === 1 && u.hp < u.max)) M.flags.wasShot = true; },

  // the skiff: sits quiet until it's seen, then runs north for the edge of the map, heavy with stolen oil
  // (half speed), its deck gun firing at anything that comes close
  tick(G, M, H) {
    const k = H.get(G, 'skiff');
    if (!k) return;
    if (!M.flags.flee) { k.order = { type: 'hold' }; return; }
    if (k.y < 1.6) { H.remove(G, k); M.flags.escaped = true; H.say(G, [sato("Contact lost. She's over the horizon.", 'worried'), ortiz("Then we'll see her again.", 'stern')]); return; }
    if (!k.running) { k.running = true; k.speedK = 0.5; setGoal(G, k, { type: 'move', x: 18 * K + 2, y: 0.8 }); }
  },

  won: (G, M) => !!M.flags.arrived,
  onWin: (G, M, H) => H.say(G, [
    sato("Rig 7. Lights out. Every hatch open."),
    sato("The tanks are empty. Someone cut the lines and drained her dry. No crew aboard. No bodies either.", 'worried'),
    ortiz("There's a flag on the derrick. Blue, with a white wave on it.", 'stern'),
    hale("That's not a storm, Captain. That's the Tide.", 'stern'),
    hale("Bring your boats home. We'll talk about what comes next."),
  ]),
  lost: (G, M, H) => !H.mine(G).some(u => u.type === 'patrol'),
  onLose: (G, M, H) => H.say(G, [hale("Corrigan Point has lost contact with both pickets. Send the next crew.", 'stern')]),
};

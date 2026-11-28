// ============================================================
// NAVY · MISSION 2 · THE QUOTA (real time)
// Bracken Bank, April 2061. Losing Rig 7 put Corrigan behind its Allocation quota; Ortiz has to find
// new oil, drill it and sell enough to make the shortfall up. The richest deposit lies under the
// fishing grounds of Bracken Point, an Unallocated village. Teaches: selling oil and the price,
// upkeep and debt, surveying, founding rigs, storage, guarding rigs from siphoning.
// Secondary: On the Clock (par), In the Black (never in the red), Nothing Taken (no oil siphoned).
// Hidden: Good Neighbours (meet the quota without drilling Bracken Point).
// ============================================================
import { line } from '../line.js';
import { mins } from '../kit.js';
import { setGoal, basesOf, oilCapOf } from '../../sim.js';

const K = 4, at = (x, y) => ({ x: x * K + K / 2, y: y * K + K / 2 });
const box = (x0, y0, x1, y1, extra) => ({ x0: x0 * K, y0: y0 * K, x1: (x1 + 1) * K, y1: (y1 + 1) * K, ...extra });
const PAR = 330, DEADLINE = 600, QUOTA = 8000, RAID_AT = 150, RAID_LATEST = 220;
const VILLAGE = at(25, 18);
const AREAS = {
  a: box(13, 0, 17, 4, { dep: 'd_north', label: 'Survey area: North Reach' }),
  b: box(18, 6, 22, 10, { dep: 'd_middle', label: 'Survey area: Middle Bank' }),
  c: box(21, 13, 25, 17, { dep: 'd_bracken', label: 'Survey area: Bracken Point' }),
};
const sato = (t, m) => line('sato', t, m), hale = (t, m) => line('hale', t, m), ortiz = (t, m) => line('ortiz', t, m), maren = (t, m) => line('maren', t, m);

const earned = G => G.players[0].sold || 0;
const myRigs = G => basesOf(G, 0).filter(b => b.built >= 1);
const found = (G, a) => !G.m.deposits.find(d => d.id === a.dep)?.hidden;
const unfound = G => Object.values(AREAS).filter(a => !found(G, a));
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default {
  id: 'navy-2', arc: 'navy', n: 2, rts: true,
  title: 'The Quota', place: 'Bracken Bank', date: 'April 2061',
  faction: 'navy', commander: { id: 'ortiz', level: 1 },
  enemy: { faction: 'tide', name: 'Free Tide' },
  par: PAR, scale: K, talkPauses: true,
  start: { money: 150, oil: 20 },
  hide: ['shipyard', 'research', 'world', 'commander'],
  summary: 'Corrigan is behind on its quota. Find new oil on Bracken Bank, drill it, and deliver.',
  teaches: ['Selling oil', 'Upkeep and debt', 'Surveying', 'Building rigs', 'Storage', 'Siphoning'],

  map: `
    #####.......................
    ###.........................
    ##........#....a....###.....
    ##.......###.......#####....
    ##........###.......#####...
    #....P....#..........####...
    #......................#....
    #...A.......................
    #...................b.......
    ##....S.....................
    ##..............#...........
    ###............###..........
    #####...........###.........
    #######.........##..........
    ##########.......#..........
    ###########............c....
    ###########...............##
    ############............####
    #############........#######
    ############################`,
  props: (G, M) => [
    { kind: 'village', x: VILLAGE.x, y: VILLAGE.y, size: 4, label: 'Bracken Point' },
    ...(M.flags.leftVillage ? [] : [{ kind: 'boats', x: at(24, 17).x, y: at(24, 17).y, size: 4 }]),
  ],

  setup(G, M, H, marks) {
    const [ax, ay] = marks.A[0];
    H.base(G, 0, ax, ay, { capital: true, type: 'medium', reserves: 80, id: 'd_bracken_outpost' });
    H.deposit(G, 'd_north', ...marks.a[0], 'medium', 60, { hidden: true });
    H.deposit(G, 'd_middle', ...marks.b[0], 'medium', 70, { hidden: true });
    H.deposit(G, 'd_bracken', ...marks.c[0], 'rich', 110, { hidden: true });
    H.unit(G, 0, 'patrol', ...marks.P[0], { tag: 'pk1' });
    H.unit(G, 0, 'survey', ...marks.S[0], { tag: 'sv1' });
  },

  briefing: [
    hale("Losing Rig 7 put Corrigan behind on its Allocation quota. The Council has noticed. They want the shortfall made up this quarter."),
    hale(`Bracken Bank has never been properly surveyed. You have a Survey Ship and the outpost rig. Find oil, drill it, sell it: $${QUOTA.toLocaleString()} within ${mins(DEADLINE)}.`),
    ortiz("There's a village on Bracken Point, Admiral. Unallocated. They fish the bank.", 'worried'),
    hale("The Accords hold every shelf in common, Captain. That includes the one under their boats. Deliver the quota.", 'stern'),
  ],

  goals: {
    main: `Deliver the quota: $${QUOTA.toLocaleString()} from oil sales`,
    lose: `The quota isn't met within ${mins(DEADLINE)}, or you lose every ship`,
    deadline: DEADLINE,
    progress: G => `$${Math.floor(earned(G)).toLocaleString()} / $${QUOTA.toLocaleString()}`,
  },
  secondary: [
    { id: 'clock', name: 'On the Clock', desc: 'Deliver the quota within {par}', done: (G, M, c) => c.time <= c.par, live: (G, M) => (M.wonAt ?? G.t) <= PAR },
    { id: 'black', name: 'In the Black', desc: 'Never go into the red', done: (G, M) => !M.flags.wentRed, live: (G, M) => !M.flags.wentRed },
    { id: 'untouched', name: 'Nothing Taken', desc: 'Lose no oil to the Tide', done: (G, M) => !M.flags.siphoned, live: (G, M) => !M.flags.siphoned },
  ],
  clearAchievement: 'the-quota',

  steps: [
    {
      id: 'sell',
      say: [
        sato("Bracken Bank, Captain. The outpost rig pumps a barrel a second into our tanks."),
        sato("Oil in the tanks is worth nothing to the Council. They count what we sell."),
      ],
      do: 'Sell some oil: use the <b>Sell</b> buttons at the top, next to the price.',
      spot: '[data-sell]',
      check: G => earned(G) > 0,
      done: (G, M, H) => H.say(G, [
        sato("Sold. Did you see the price drop? Every barrel we sell knocks it down. It climbs back on its own, so sell in batches, not all at once."),
        sato("Mind the money, too. Every ship costs upkeep. Go too deep into the red and the bank starts taking ships back. Most expensive first."),
      ]),
    },
    {
      id: 'survey-go',
      say: [sato("Nobody's charted the oil out here. The Survey Ship can find it. Three areas look promising.")],
      do: 'Sail the <b>Survey Ship</b> into one of the marked survey areas.',
      markers: G => unfound(G),
      check: (G, M, H) => { const s = H.get(G, 'sv1'); return !s || Object.values(AREAS).some(a => H.inBox(s, a)); },
    },
    {
      id: 'survey',
      do: 'Select the Survey Ship and press <b>F</b> (or its <b>Deep Survey</b> button): it searches the water around the ship.',
      spot: '[data-ability="deep"]',
      markers: G => unfound(G),
      check: G => Object.values(AREAS).some(a => found(G, a)),
      done: (G, M, H) => H.say(G, [sato("Oil! The amber circle, with S, M or R on it: small, medium or rich. A rich one pumps much faster.", 'pleased')]),
    },
    {
      id: 'rig',
      say: [sato("A new rig is a new base. It costs money, and the Survey Ship carries the rig crew: send her to the deposit and she'll build it.")],
      do: G => `Select the <b>Survey Ship</b> and <b>right-click the oil</b> you found. ${G.players[0].money < 230 ? '<span class="muted">Sell more oil first if you\'re short.</span>' : ''}`,
      markers: G => G.m.deposits.filter(d => !d.hidden && !G.structs.some(s => s.dep === d.id)).map(d => ({ x: d.x, y: d.y, r: 1.5, label: 'Build here' })),
      check: G => myRigs(G).length >= 2,
      done: (G, M, H) => H.say(G, [
        sato("New rig online. More rigs, more oil. More to guard, too."),
        sato("Keep pumping and selling until we've delivered the quota. There's more oil out there if you want it faster."),
      ]),
    },
    {
      id: 'quota',
      do: G => `Deliver the quota: <b>$${QUOTA.toLocaleString()}</b> from oil sales ($${Math.floor(earned(G)).toLocaleString()} so far). Survey the other areas for more oil.`,
      markers: G => unfound(G),
      check: G => earned(G) >= QUOTA,
      done: (G, M) => { M.flags.delivered = true; },
    },
  ],

  triggers: [
    {
      id: 'maren',
      when: (G, M, H) => H.near(G, 0, VILLAGE.x, VILLAGE.y, 16) || H.near(G, 0, at(23, 15).x, at(23, 15).y, 8),
      say: [
        maren("That's our water you're sounding, Captain. My grandmother fished this bank before anyone drew quota lines on it.", 'stern'),
        ortiz("The Accords hold all the shelves in common, ma'am.", 'worried'),
        maren("In common. Just not with us.", 'stern'),
      ],
    },
    {
      id: 'bracken',
      when: G => myRigs(G).some(b => b.dep === 'd_bracken'),
      then: (G, M) => { M.flags.drilledBracken = true; },
      say: [
        sato("Bracken rig is online. The richest well on the bank.", 'pleased'),
        sato("The village boats haven't gone out since the derrick went up.", 'worried'),
      ],
    },
    {
      id: 'tanks',
      when: G => G.players[0].oil >= oilCapOf(G, 0) - 30,
      say: [sato("Tanks nearly full, Captain. Anything we pump past the top spills into the sea. Sell, or lose it.", 'worried')],
    },
    {
      id: 'red',
      when: G => G.players[0].money < 0,
      then: (G, M) => { M.flags.wentRed = true; },
      say: [sato("We're in the red, Captain. Go past four hundred under and the bank starts repossessing. Sell oil.", 'worried')],
    },
    {
      // the raid: a Tide siphon skiff makes for whichever rig is furthest from your ships
      id: 'raid',
      when: G => (G.t >= RAID_AT && myRigs(G).length >= 2) || G.t >= RAID_LATEST,
      then: (G, M, H) => {
        const far = r => Math.min(...H.mine(G).map(u => H.dist(u, r)), 999);
        const target = [...myRigs(G)].sort((a, b) => far(b) - far(a))[0];
        if (!target) return;
        M.flags.raidTarget = target.id;
        const spot = H.fogSpot(G, target, 22) || { x: G.m.W - 3, y: 20 };
        H.unit(G, 1, 'skiff', spot.x, spot.y, { tag: 'raider', locked: true });
        M.track.push('raider');
      },
      say: [
        sato("Radar contact: small and fast, coming in out of the fog. It's making for one of our rigs.", 'worried'),
        sato("If it's what I think it is, it'll tie up alongside and siphon the rig. A rig with none of our ships near it is an open tap. Get a boat close and she'll run."),
      ],
    },
    { id: 'siphoned', when: (G, M) => (M.flags.siphoned || 0) > 0, say: [ortiz("They're draining us. Get a boat over there.", 'stern')] },
    { id: 'raidRun', when: (G, M) => !!M.flags.raidFlee && M.fired.raid !== undefined, say: [sato("She's cutting her lines and running.")] },
    {
      id: 'raidSunk',
      when: (G, M, H) => M.fired.raid !== undefined && !H.get(G, 'raider') && !M.flags.raidGone,
      say: [sato("Siphon boat's down. That'll be one less family on the rafts eating tonight.", 'stern'), ortiz("...Back to work, Lieutenant.", 'worried')],
    },
  ],

  watch(G, M) { if (G.players[0].money < 0) M.flags.wentRed = true; },

  // the siphon skiff: runs from anything within 7 squares; otherwise ties up beside its rig and drains it
  // (5 barrels a turn: out of your tanks if there's oil there, the rest straight from the well)
  tick(G, M, H, dt) {
    const k = H.get(G, 'raider');
    if (!k) return;
    const threat = H.mine(G).some(u => H.dist(u, k) <= 7);
    if (threat || M.flags.raidFlee || (M.flags.siphonT || 0) >= 30) {
      if (!M.flags.raidFlee) { M.flags.raidFlee = true; const e = H.edgeFrom(G, k); setGoal(G, k, { type: 'move', x: e.x, y: e.y }); }
      if (H.onEdge(G, k) || (!k.path.length && k.order.type === 'idle')) { H.remove(G, k); M.flags.raidGone = true; H.say(G, [sato("Contact gone over the horizon.")]); }
      return;
    }
    const rig = G.structs.find(s => s.id === M.flags.raidTarget && s.team === 0) || myRigs(G)[0];
    if (!rig) return;
    M.flags.raidTarget = rig.id;
    if (H.dist(k, rig) > 2.6) { if (k.order.type !== 'move') setGoal(G, k, { type: 'move', x: rig.x + 1.6, y: rig.y + 1.2 }); return; }
    k.order = { type: 'hold' }; k.path = [];
    const me = G.players[0], dep = G.m.deposits.find(d => d.id === rig.dep), want = 5 / 6 * dt;
    const fromTanks = Math.min(want, Math.max(0, me.oil)), fromWell = Math.min(want - fromTanks, Math.max(0, dep?.reserves || 0));
    me.oil -= fromTanks; if (dep) dep.reserves -= fromWell;
    if (fromTanks + fromWell > 0) {
      M.flags.siphoned = (M.flags.siphoned || 0) + fromTanks + fromWell;
      M.flags.siphonT = (M.flags.siphonT || 0) + dt;
      if (!M.flags.siphonMsgT || G.t - M.flags.siphonMsgT > 8) { M.flags.siphonMsgT = G.t; H.log(G, 'A Tide skiff is siphoning one of your rigs!'); rig.hitAt = G.t; rig.hitBy = 1; }
    }
  },

  won: (G, M) => !!M.flags.delivered,
  onWin: (G, M, H) => { if (M.flags.drilledBracken) M.flags.leftVillage = true; H.say(G, M.flags.drilledBracken ? [
    hale("Corrigan is back on quota. Good work, Captain. The Council will hear your name.", 'pleased'),
    ortiz("Admiral, the Bracken boats are loading up. Nets, families, all of it. They're heading out to the rafts.", 'worried'),
    hale("Then they've chosen their side. Hale out.", 'stern'),
  ] : [
    hale("Corrigan is back on quota. Good work, Captain."),
    hale("Though I notice the richest well on the bank is still in the ground. The Council won't thank you for your conscience.", 'stern'),
    ortiz("Understood, Admiral.", 'worried'),
    maren("Captain. We saw what you didn't do. We won't forget it.", 'neutral'),
  ]); },
  lost: (G, M, H) => G.t > DEADLINE || !H.mine(G).length,
  onLose: (G, M, H) => H.say(G, [hale("The quarter's closed and Corrigan is short. The Council will want a name for that, Captain. It'll be yours.", 'stern')]),
  choices: (G, M) => ({ drilledBracken: !!M.flags.drilledBracken }),
  achievementsOnWin: (G, M) => (M.flags.drilledBracken ? [] : ['good-neighbours']),
  timeLeft: G => fmt(Math.max(0, DEADLINE - G.t)),
};

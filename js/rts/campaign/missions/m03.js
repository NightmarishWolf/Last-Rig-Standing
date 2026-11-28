// ============================================================
// NAVY · MISSION 3 · CONVOY (real time)
// The Saltpan Chain, May 2061. Commodore Vance hands Ortiz the Corrigan Point shipyard and one job:
// see the tanker Hesper north to the Allocation Terminal. The Hesper sails herself; you escort her.
// Teaches: the shipyard, research, control groups, escorting, fighting on the move.
// Introduces Commodore Vance and Kade the Burner.
// Secondary: On the Clock (par), Full Load (Hesper arrives with 3/4 of her HP), No Losses.
// Hidden: Firebreak (sink Kade's fireship before it gets close to the Hesper).
// ============================================================
import { line } from '../line.js';
import { mins } from '../kit.js';
import { setGoal } from '../../sim.js';

const K = 4, at = (x, y) => ({ x: x * K + K / 2, y: y * K + K / 2 });
const box = (x0, y0, x1, y1) => ({ x0: x0 * K, y0: y0 * K, x1: (x1 + 1) * K, y1: (y1 + 1) * K });
const PAR = 200, DEADLINE = 420, SAILS = 45, ESCORT_R = 8;
const DOCK = at(2, 5);
const sato = (t, m) => line('sato', t, m), vance = (t, m) => line('vance', t, m), ortiz = (t, m) => line('ortiz', t, m), kade = (t, m) => line('kade', t, m);

const hesper = (G, H) => H.get(G, 'hesper');
const warships = (G, H) => H.mine(G).filter(u => !u.locked);

export default {
  id: 'navy-3', arc: 'navy', n: 3, rts: true,
  title: 'Convoy', place: 'The Saltpan Chain', date: 'May 2061',
  faction: 'navy', commander: { id: 'ortiz', level: 1 },
  enemy: { faction: 'tide', name: 'Free Tide' },
  par: PAR, scale: K, talkPauses: true,
  start: { money: 700, oil: 40 },
  hide: ['world', 'commander'],
  summary: 'Build a squadron and see the tanker Hesper safely up the Saltpan Chain.',
  teaches: ['Shipyard', 'Research', 'Control groups', 'Escorting', 'Fighting on the move'],

  map: `
    ..............................
    ..#...........................
    .###..........................
    .###..........................
    ...#..........................
    ......#.......................
    .....####.....................
    ......###.....................
    .......##.....................
    ............##................
    ...........####...............
    ...........#####..............
    .............##.....#.........
    .............#....####........
    ..................####.....##.
    .................#####....####
    ...P..............##.....#####
    .........................#####
    ....A...................######
    ......T..................#####
    ...........P..............##..
    ..............................`,
  props: () => [{ kind: 'terminal', x: at(2, 3).x, y: at(2, 3).y - 1, size: 9, label: 'Allocation Terminal' }],

  setup(G, M, H, marks) {
    const [ax, ay] = marks.A[0];
    H.base(G, 0, ax, ay, { capital: true, type: 'medium', reserves: 90, id: 'd_corrigan_point', rally: [4, -3] });
    marks.P.forEach(([x, y], i) => H.unit(G, 0, 'patrol', x, y, { tag: 'pk' + (i + 1), a: -Math.PI / 2 }));
    H.unit(G, 0, 'tanker', ...marks.T[0], { tag: 'hesper', locked: true, speedK: 0.3, name: 'Hesper', a: -Math.PI / 2 });
    M.flags.techs0 = Object.keys(G.players[0].research.done).length;
  },

  briefing: c => [
    ...(c.drilledBracken === true ? [
      vance("Captain Ortiz. Commodore Vance, escort group. I read your Bracken report. Good. Somebody on this shelf understands what the quota is for.", 'pleased'),
    ] : c.drilledBracken === false ? [
      vance("Captain Ortiz. Commodore Vance, escort group. I read your Bracken report. You left the best well on the bank in the ground for a fishing village.", 'stern'),
      vance("Sentiment is how we lost three tankers this month. Don't make a habit of it."),
    ] : [vance("Captain Ortiz. Commodore Vance, escort group.")]),
    vance("The Tide has hit three of our tankers since April. The Hesper is next: full load, bound for the Allocation Terminal up the Saltpan Chain."),
    vance("You have the Corrigan Point yard and a budget. Build an escort and see her through. She sails in under a minute, and she won't move without a warship close by."),
    ortiz("And if they come at her in the channel?"),
    vance("They will. Make them regret it.", 'stern'),
  ],

  goals: {
    main: 'See the Hesper to the Allocation Terminal',
    lose: `The Hesper is sunk, or hasn't arrived within ${mins(DEADLINE)}`,
    deadline: DEADLINE,
    progress: (G) => { const h = G.units.find(u => u.tag === 'hesper'); return h ? `Hesper ${Math.ceil(h.hp)}/${h.max} HP${G.camp.flags.waiting ? ' · waiting for an escort' : ''}` : ''; },
  },
  secondary: [
    { id: 'clock', name: 'On the Clock', desc: 'Arrive within {par}', done: (G, M, c) => c.time <= c.par, live: (G, M) => (M.wonAt ?? G.t) <= PAR },
    { id: 'full', name: 'Full Load', desc: 'The Hesper arrives with at least three quarters of her HP', done: G => { const h = G.units.find(u => u.tag === 'hesper'); return !!h && h.hp >= h.max * 0.75; }, live: G => { const h = G.units.find(u => u.tag === 'hesper'); return !!h && h.hp >= h.max * 0.75; } },
    { id: 'nolosses', name: 'No Losses', desc: 'Lose no ships', done: (G, M) => !M.flags.lostShip, live: (G, M) => !M.flags.lostShip },
  ],
  clearAchievement: 'convoy',

  steps: [
    {
      id: 'buy',
      say: [
        sato("Commodore Vance has signed the Corrigan yard over to us. First time we've had one, Captain."),
        sato("Corvettes are the escort's backbone. Click the Admiralty to open the yard."),
      ],
      do: 'Click your <b>Admiralty</b> (or press <b>Home</b>), then build a <b>Corvette</b> (<b>E</b>).',
      spot: '[data-unit="corvette"]',
      check: (G, M, H) => H.mine(G).some(u => u.type === 'corvette') || G.structs.some(s => s.team === 0 && s.queue.some(q => q.type === 'corvette')),
      done: (G, M, H) => H.say(G, [sato("Ordered. You pay up front; she launches when the yard's done. Build another if the budget stretches: the yard queues five.")]),
    },
    {
      id: 'research',
      say: [
        sato("While the yard works: the research office wants a priority. The Admiralty earns research points every second; an early tech takes under twenty seconds."),
        sato("Naval Artillery hits harder, Steel Hulls take more punishment, Diesel Engines are faster. Your choice."),
      ],
      do: 'Open the research tree (<b>Tab</b>, or the 🔬 button at the top) and click a bright tech to start it.',
      spot: '[data-research]',
      check: (G, M) => !!G.players[0].research.current || Object.keys(G.players[0].research.done).length > M.flags.techs0,
    },
    {
      id: 'launch',
      do: 'Wait for the corvette to launch.',
      check: (G, M, H) => H.mine(G).some(u => u.type === 'corvette'),
      done: (G, M, H) => H.say(G, [sato("Corvette in the water.", 'pleased')]),
    },
    {
      id: 'group',
      say: [sato("Escorts work best together. Make them a group: then one key picks them all up.")],
      do: 'Drag a box round your warships, then press <b>Ctrl+1</b>. After that, <b>1</b> selects them (twice: jumps to them).',
      check: (G, M, H, ui) => Object.values(ui.groups || {}).some(g => g.length >= 2),
    },
    {
      id: 'escort',
      say: [sato("Now give them a job. Right-click one of our own ships and they escort her: they stay close and fight anything that comes near.")],
      do: 'With the warships selected, <b>right-click the Hesper</b>.',
      markers: (G, M, H) => { const h = hesper(G, H); return h ? [{ x: h.x, y: h.y, r: 2.2, label: 'Hesper' }] : []; },
      check: (G, M, H) => warships(G, H).some(u => u.order.type === 'escort' && u.order.target === hesper(G, H)?.id),
      done: (G, M, H) => H.say(G, [sato("Escort set. You can still take any ship off and give it orders by hand; right-click the Hesper again to put her back on the job.")]),
    },
    {
      id: 'convoy',
      do: `See the <b>Hesper</b> to the Allocation Terminal. She only sails with a warship close to her.`,
      markers: [{ x: DOCK.x, y: DOCK.y, r: 3, label: 'Unload here' }],
      check: (G, M) => !!M.flags.arrived,
    },
  ],

  triggers: [
    { id: 'casting', when: G => G.t >= SAILS, say: [sato("The Hesper's loaded. She's casting off.")] },
    {
      id: 'wave1', when: (G, M, H) => (hesper(G, H)?.y ?? 99) <= 16 * K,
      then: (G, M, H) => spawn(G, M, H, ['w1a', 'w1b'], box(9, 8, 17, 14)),
      say: [sato("Contacts to the east, coming out from behind the islands! Two, small and fast.", 'worried')],
    },
    {
      id: 'wave2', when: (G, M, H) => (hesper(G, H)?.y ?? 99) <= 12 * K,
      then: (G, M, H) => spawn(G, M, H, ['w2a', 'w2b'], box(6, 0, 14, 4)),
      say: [sato("Two more, up ahead to the north! They're going for the tanker.", 'worried')],
    },
    {
      id: 'kade', when: (G, M, H) => (hesper(G, H)?.y ?? 99) <= 9 * K && M.fired.wave2 !== undefined && G.t > M.fired.wave2 + 8,
      then: (G, M, H) => {
        const h = hesper(G, H), s = h && H.fogSpot(G, h, 26, box(0, 0, 16, 10));
        if (s) { const f = H.unit(G, 1, 'fireship', s.x, s.y, { tag: 'fireship', locked: true }); M.track.push('fireship'); M.flags.fireClosest = 99; setGoal(G, f, { type: 'move', x: h.x, y: h.y }); }
      },
      say: [
        line('kade', "Corrigan escort. This is Kade. You'll have heard of me.", 'stern'),
        kade("Navy boats. Navy oil. Navy tanker. You know what all three have in common?"),
        kade("They burn.", 'stern'),
        sato("Fireship! If that thing gets alongside the Hesper it'll take her and everything near her. Sink it before it closes!", 'worried'),
      ],
    },
    {
      id: 'firedown',
      when: (G, M, H) => M.fired.kade !== undefined && !H.get(G, 'fireship') && !M.flags.fireRammed,
      then: (G, M, H) => { if ((M.flags.fireClosest ?? 99) > 5) H.achieve(G, 'firebreak'); },
      say: [sato("Fireship's down! Burning on the water, well clear.", 'pleased'), kade("...You'll keep, Corrigan.", 'stern')],
    },
    { id: 'rammed', when: (G, M, H) => !!M.flags.fireRammed && !!hesper(G, H), say: [sato("She got alongside! The Hesper's burning... damage control's holding. Barely.", 'worried')] },
    { id: 'hit', when: (G, M, H) => { const h = hesper(G, H); return !!h && h.hp < h.max; }, say: [sato("The Hesper's taking hits! Keep those boats off her.", 'worried')] },
  ],

  watch(G, M, H) {
    // (your starting ships and anything you build count for No Losses)
    const now = new Set(warships(G, H).map(u => u.id));
    for (const id of M.flags.seen || []) if (!now.has(id)) M.flags.lostShip = true;
    M.flags.seen = [...now];
  },

  // the Hesper sails (slowly: she's fully laden) whenever a warship is close to her; the Tide boats go for her
  tick(G, M, H) {
    const h = hesper(G, H);
    if (!h) return;
    if (!M.flags.arrived && G.t >= SAILS) {
      const escorted = warships(G, H).some(u => H.dist(u, h) <= ESCORT_R);
      M.flags.waiting = !escorted;
      if (!escorted) { if (h.order.type !== 'idle') { h.order = { type: 'idle' }; h.path = []; } }
      else if (h.order.type !== 'move') setGoal(G, h, { type: 'move', x: DOCK.x, y: DOCK.y });
      if (H.dist(h, DOCK) <= 3.5) { M.flags.arrived = true; h.order = { type: 'idle' }; h.path = []; }
    }
    const f = H.get(G, 'fireship');
    if (f) {
      const d = H.dist(f, h);
      M.flags.fireClosest = Math.min(M.flags.fireClosest ?? 99, d);
      if (d > 1.6) { f.retarget = (f.retarget || 0) - 1; if (f.retarget <= 0) { f.retarget = 20; setGoal(G, f, { type: 'move', x: h.x, y: h.y }); } }
      else { f.order = { type: 'attack', target: h.id }; } // (alongside: the ram)
      if (f.hp <= 0 && d <= 2.5) M.flags.fireRammed = true;
    }
    for (const k of G.units.filter(u => u.team === 1 && u.type === 'skiff')) if (k.order.type !== 'attack') k.order = { type: 'attack', target: h.id }; // (skiffs: at the tanker)
  },

  won: (G, M) => !!M.flags.arrived,
  onWin: (G, M, H) => H.say(G, [
    sato("Hesper's alongside the Terminal. Pumps are connected.", 'pleased'),
    vance("Clean work, Captain. Clean enough, anyway.", 'neutral'),
    vance("We've been playing defence on this shelf for a year. Every boat we sink, the rafts send two more. That ends now."),
    vance("The boats come from the rafts. We find the rafts.", 'stern'),
    ortiz("The rafts are where the families are, Commodore.", 'worried'),
    vance("Yes. Vance out."),
  ]),
  lost: (G, M, H) => !hesper(G, H) || G.t > DEADLINE,
  onLose: (G, M, H) => H.say(G, [vance(hesper(G, H) ? "The Hesper is still at sea and the Terminal is closing its books. Bring her home, Captain." : "The Hesper is gone. Full load, full crew. I'll be writing the letters myself.", 'stern')]),
};

// Tide skiffs slip out of the fog in a box, some way from the Hesper
function spawn(G, M, H, tags, b) {
  const h = hesper(G, H); if (!h) return;
  for (const tag of tags) {
    const s = H.fogSpot(G, h, 26, b); if (!s) continue;
    const k = H.unit(G, 1, 'skiff', s.x, s.y, { tag });
    k.order = { type: 'attack', target: h.id };
    M.track.push(tag);
  }
}

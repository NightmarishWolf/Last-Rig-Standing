// ============================================================
// RTS · online play, the parts with no screen and no network in them (so tests can run them in Node):
//   - what the host sends each player (snapshot): only what their side can see, and only what changed
//     since the last one they got;
//   - how a player's screen takes a snapshot in, and glides its ships between two of them;
//   - the commands a player can send, and the host's checks before it carries one out;
//   - saving a whole match to text and back (the host's autosave).
// The host's browser runs the one real game. Everyone else's copy is a picture of it, rebuilt ten
// times a second; nothing in it is simulated.
// ============================================================
import { UNITS, PLATS, PLAT_ORDER } from './data.js';
import { clearance } from './map.js';
import { order, orderBuild, orderResume, queueUnit, cancelQueue, upgradeBase, sellOil, useAbility, seen, byId, buildGrid, updateVision, updateTide } from './sim.js';
import { setResearch, queueResearch, dequeueResearch, setFunding, TECH } from './tech.js';
import { usePower } from './powers.js';
import { fixBlowout } from './events.js';
import { looksLike } from './ships5.js';

export const SNAP_MS = 100; // (ten snapshots a second)

// ---------- text for the wire and the save ----------
const B64 = typeof btoa === 'function' ? { to: u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); }, from: t => Uint8Array.from(atob(t), c => c.charCodeAt(0)) }
  : { to: u8 => Buffer.from(u8).toString('base64'), from: t => new Uint8Array(Buffer.from(t, 'base64')) };
export const u8to = B64.to, u8from = B64.from;
// (caches and links to other objects stay behind: the game rebuilds them)
// (what you can see now and the map's clearances are worked out again on loading; explored areas are
// kept, run-length packed: they're mostly long runs)
const SKIP = new Set(['index', 'grid', 'near', 'net', 'vis', 'clr', 'fxLog', 'msgLog']);
const rle = u8 => { const out = []; let i = 0; while (i < u8.length) { let j = i; while (j < u8.length && u8[j] === u8[i] && j - i < 65535) j++; out.push(u8[i], j - i); i = j; } return out; };
const unrle = (a, n) => { const u8 = new Uint8Array(n); let p = 0; for (let i = 0; i < a.length; i += 2) { u8.fill(a[i], p, p + a[i + 1]); p += a[i + 1]; } return u8; };
export function saveText(G) {
  return JSON.stringify(G, (k, v) => (k.startsWith('_') || SKIP.has(k) ? undefined : v instanceof Uint8Array ? { rle$: rle(v), n: v.length } : v));
}
export function loadText(text) {
  const G = JSON.parse(text, (k, v) => (v && typeof v === 'object' && Array.isArray(v.rle$) ? unrle(v.rle$, v.n) : v));
  G.m.clr = clearance(G.m);
  G.vis = G.players.map(() => new Uint8Array(G.m.W * G.m.H)); G.visT = 0;
  G.index = new Map([...G.units, ...G.structs].map(e => [e.id, e]));
  return G;
}

// ---------- who sees what ----------
const matesOf = (G, team) => [team, ...(G.players[team]?.allies || [])];
function visibleTo(G, team, e) {
  if (matesOf(G, team).includes(e.team)) return true;
  if (e.kind === 'unit') return seen(G, team, e);
  return G.cfg.fog === 'off' || !!G.explored[team][(e.y | 0) * G.m.W + (e.x | 0)]; // (structures: anywhere you've explored, as offline)
}
const sees = (G, team, x, y) => G.cfg.fog === 'off' || matesOf(G, team).some(t => G.vis[t]?.[(y | 0) * G.m.W + (x | 0)]);

// what of an entity goes out: everything of your own side's (but the game's working notes); of anyone
// else's only what you could tell by looking at it
const PRIVATE = new Set(['scanT', 'repath', 'healT', 'near', 'inClaim', 'gone', 'pathTo', 'supT', 'outSince', 'inSupply', 'fuelNear']);
const PUBLIC = ['id', 'kind', 'type', 'team', 'x', 'y', 'a', 'v', 'hp', 'max', 'label', 'noncombatant', 'dep', 'level', 'capital', 'built', 'base', 'blowUntil', 'hitAt', 'rapidUntil'];
// (countdowns go out in whole seconds, as the screen shows them: otherwise they'd change every time)
const ceilAll = o => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.ceil(v) : v])) : o);
function fieldsOf(e, own, G, team) {
  const out = {};
  if (own) { for (const k in e) if (!k.startsWith('_') && !PRIVATE.has(k)) out[k] = e[k]; out.cds = ceilAll(e.cds); }
  else {
    for (const k of PUBLIC) if (e[k] !== undefined) out[k] = e[k];
    // (a decoy goes out as what it looks like, health and all)
    const lt = G && looksLike(G, team, e);
    if (lt && lt !== e.type) { out.type = lt; out.max = UNITS[lt].hp; out.hp = e.hp / e.max * UNITS[lt].hp; }
  }
  return out;
}
const PLAYER_PUBLIC = ['id', 'name', 'side', 'color', 'ai', 'human', 'out', 'allies', 'cmd', 'neutral', 'takenOver', 'online', 'difficulty'];
function playerFields(P, own) {
  const out = {};
  if (own) {
    for (const k in P) if (!k.startsWith('_')) out[k] = P[k];
    out.pcd = ceilAll(P.pcd);
    if (P.research) out.research = { ...P.research, progress: Object.fromEntries(Object.entries(P.research.progress || {}).map(([k, v]) => [k, Math.floor(v)])), bank: Math.floor(P.research.bank || 0) };
  } else for (const k of PLAYER_PUBLIC) if (P[k] !== undefined) out[k] = P[k];
  return out;
}
// (numbers to two decimals: enough for the screen, and most of a ship's numbers stop changing)
const str = v => JSON.stringify(v, (k, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x));

// ---------- the host: snapshots ----------
// one of these per connected player: what they've already been sent
export const newSyncState = () => ({ ents: new Map(), players: new Map(), world: new Map(), fxSeq: -1, msgs: 0 });

// the effects (flashes, hits, booms) made since the last call get a number, so each player gets each once
export function tagFx(G) {
  G.fxSeq ??= 0; G.fxLog ??= [];
  for (const f of G.fx) if (f.seq === undefined && f.kind !== 'ping') { f.seq = ++G.fxSeq; G.fxLog.push(f); }
  G.fxLog = G.fxLog.filter(f => f.t < f.life + 0.5);
}
// messages for the players: the host's own screen eats G.msgs, so they're copied out first
export function logMsgs(G, list) {
  G.msgLog ??= []; G.msgSeq ??= 0;
  for (const m of list) G.msgLog.push({ ...m, seq: ++G.msgSeq });
  if (G.msgLog.length > 200) G.msgLog.splice(0, G.msgLog.length - 200);
}

export function snapshot(G, team, cs) {
  const mates = matesOf(G, team), out = { t: 's', T: Math.round(G.t * 100) / 100, ids: [], e: [] };
  const live = new Set();
  for (const e of [...G.units, ...G.structs]) {
    if (e.gone || !visibleTo(G, team, e)) continue;
    out.ids.push(e.id); live.add(e.id);
    const f = fieldsOf(e, mates.includes(e.team), G, team), last = cs.ents.get(e.id) || {}, ch = {};
    let any = false;
    for (const k in f) { const s = str(f[k]); if (last[k] !== s) { last[k] = s; ch[k] = f[k]; any = true; } }
    for (const k in last) if (!(k in f)) { delete last[k]; ch[k] = null; any = true; } // (a field that's gone)
    if (!cs.ents.has(e.id)) cs.ents.set(e.id, last);
    if (any) out.e.push([e.id, ch]);
  }
  for (const id of cs.ents.keys()) if (!live.has(id)) cs.ents.delete(id); // (out of sight: sent whole when it's seen again)
  // the players
  const ps = [];
  G.players.forEach((P, i) => {
    const f = playerFields(P, i === team), last = cs.players.get(i) || {}, ch = {};
    let any = false;
    for (const k in f) { const s = str(f[k]); if (last[k] !== s) { last[k] = s; ch[k] = f[k]; any = true; } }
    for (const k in last) if (!(k in f)) { delete last[k]; ch[k] = null; any = true; }
    cs.players.set(i, last);
    if (any) ps.push([i, ch]);
  });
  if (ps.length) out.p = ps;
  // the world: the market, weather and events, oil slicks, the deposits you can know about
  const world = {
    market: G.market, ev: G.ev, slicks: G.slicks, storms: G.storms, fog: G.fog, fields: G.fields,
    over: G.over, winner: G.winner, how: G.how, speed: G.speed, paused: G.paused, hostWait: !!G.hostWait,
    reveals: G.reveals.filter(r => mates.includes(r.team)),
    // (mines: your side's, and theirs you've found; wrecks where you can see; fake contacts)
    mines: (G.mines || []).filter(m => mates.includes(m.team) || m.seenBy?.some(t => mates.includes(t))).map(m => ({ id: m.id, x: m.x, y: m.y, team: m.team, layer: mates.includes(m.team) ? m.layer : undefined })),
    wrecks: (G.wrecks || []).filter(w => sees(G, team, w.x, w.y)).map(w => ({ id: w.id, x: w.x, y: w.y, a: w.a, type: w.type, until: w.until, value: w.value })),
    spoofs: (G.spoofs || []).map(p => ({ id: p.id, x: p.x, y: p.y, team: p.team, until: p.until })),
  };
  const w = {};
  let anyW = false;
  for (const k in world) { const s = str(world[k]); if (cs.world.get(k) !== s) { cs.world.set(k, s); w[k] = world[k]; anyW = true; } }
  if (anyW) out.w = w;
  // oil deposits you can know about, each when it changes (reserves in whole barrels)
  cs.deps ??= new Map();
  const dp = [], known = new Set();
  for (const d of G.m.deposits) {
    if (d.hidden) continue;
    known.add(d.id);
    const o = { id: d.id, x: d.x, y: d.y, type: d.type, reserves: Math.floor(d.reserves), max: d.max }, k = str(o);
    if (cs.deps.get(d.id) !== k) { cs.deps.set(d.id, k); dp.push(o); }
  }
  let gone = false; for (const id of cs.deps.keys()) if (!known.has(id)) { cs.deps.delete(id); gone = true; }
  if (dp.length) out.dp = dp;
  if (gone) out.dpIds = [...known];
  // shells in the air that you can see (the screen moves them on between snapshots)
  const sh = G.shots.filter(s => sees(G, team, s.x, s.y) || sees(G, team, s.tx, s.ty)).map(s => [r2(s.x), r2(s.y), r2(s.tx), r2(s.ty), s.speed, (s.big ? 1 : 0) | (s.air ? 2 : 0) | (s.torpedo ? 4 : 0), r2(s.delay || 0)]);
  if (sh.length || cs.hadShots) { out.sh = sh; cs.hadShots = sh.length > 0; }
  // new effects where you can see them (scans only your own side's)
  const fx = (G.fxLog || []).filter(f => f.seq > cs.fxSeq && (f.kind === 'scan' ? mates.includes(f.team) : sees(G, team, f.x, f.y)));
  if (G.fxSeq) cs.fxSeq = G.fxSeq;
  if (fx.length) out.fx = fx.map(f => { const o = { ...f }; delete o.seq; return o; });
  // messages for you (and for everyone)
  const msgs = (G.msgLog || []).filter(m => m.seq > cs.msgs && (m.team < 0 || mates.includes(m.team) && m.team === team));
  if (G.msgSeq) cs.msgs = G.msgSeq;
  if (msgs.length) out.msg = msgs.map(m => { const o = { ...m }; delete o.seq; return o; });
  return out;
}
const r2 = n => Math.round(n * 100) / 100;

// the first message a player gets: the map and everything they need to build their copy of the match
export function initPayload(G, team) {
  const cfg = { ...G.cfg }; delete cfg.online; delete cfg.scenario;
  return {
    t: 'init', seat: team, cfg, gameId: G.gameId,
    map: { W: G.m.W, H: G.m.H, land: u8to(G.m.land), seed: G.m.seed, mapType: G.m.mapType },
    explored: u8to(G.explored[team]),
    players: G.players.map((P, i) => playerFields(P, i === team)),
  };
}

// ---------- a player's screen ----------
export function clientMatch(init) {
  const m = { W: init.map.W, H: init.map.H, land: u8from(init.map.land), seed: init.map.seed, mapType: init.map.mapType, deposits: [] };
  m.clr = clearance(m);
  const n = init.players.length;
  const G = {
    cfg: init.cfg, gameId: init.gameId, m, t: 0, paused: false, speed: 1, nextId: 1e9, over: false, winner: null, market: { price: 0 },
    players: init.players.map(p => ({ allies: [], research: { done: {}, progress: {}, current: null, queue: [], funding: 0, bank: 0 }, money: 0, oil: 0, ...p })),
    units: [], structs: [], shots: [], fx: [], msgs: [], reveals: [], slicks: [], storms: [], fog: [], fields: [], ev: { active: [], pending: null },
    vis: Array.from({ length: n }, () => new Uint8Array(m.W * m.H)), explored: Array.from({ length: n }, () => new Uint8Array(m.W * m.H)), visT: 0,
    index: new Map(), net: { client: true, seat: init.seat, at: 0, T: 0 },
  };
  G.explored[init.seat] = u8from(init.explored);
  return G;
}

// take in a snapshot (now = the screen's clock, in ms)
export function applySnapshot(G, s, now) {
  const N = G.net, keep = new Set(s.ids);
  N.prevAt = N.at; N.at = now; N.T = s.T; G.t = s.T;
  const fresh = [];
  for (const [id, ch] of s.e) {
    let e = G.index.get(id);
    if (!e) {
      e = { order: { type: 'idle' }, path: [], cds: {}, queue: [], ...ch };
      (e.kind === 'unit' ? G.units : G.structs).push(e); G.index.set(id, e); fresh.push(e);
      e._fx = e._tx = e.x; e._fy = e._ty = e.y; e._fa = e._ta = e.a || 0;
      continue;
    }
    const { x, y, a, ...rest } = ch;
    Object.assign(e, rest);
    if (!e.order) e.order = { type: 'idle' }; if (!e.path) e.path = []; if (!e.cds) e.cds = {}; if (!e.queue) e.queue = [];
    if (x !== undefined || y !== undefined || a !== undefined) {
      // (glide from where it's drawn now to where the host says it is)
      e._fx = e.x; e._fy = e.y; e._fa = e.a || 0;
      e._tx = x ?? e._tx; e._ty = y ?? e._ty; e._ta = a ?? e._ta;
      if (Math.hypot(e._tx - e._fx, e._ty - e._fy) > 4) { e._fx = e._tx; e._fy = e._ty; } // (too far: jump)
    }
  }
  // gone, or out of sight
  G.units = G.units.filter(u => keep.has(u.id));
  G.structs = G.structs.filter(x => keep.has(x.id));
  G.index = new Map([...G.units, ...G.structs].map(e => [e.id, e]));
  if (s.p) for (const [i, ch] of s.p) {
    if (!G.players[i]) { G.players[i] = { allies: [], research: { done: {}, progress: {}, current: null, queue: [], funding: 0, bank: 0 }, money: 0, oil: 0 }; G.vis[i] = new Uint8Array(G.m.W * G.m.H); G.explored[i] = new Uint8Array(G.m.W * G.m.H); }
    Object.assign(G.players[i], ch);
    delete G.players[i]._ud; delete G.players[i]._pd;
  }
  if (s.w) Object.assign(G, s.w);
  if (s.dp) for (const d of s.dp) { const i = G.m.deposits.findIndex(x => x.id === d.id); if (i >= 0) G.m.deposits[i] = d; else G.m.deposits.push(d); }
  if (s.dpIds) { const k = new Set(s.dpIds); G.m.deposits = G.m.deposits.filter(d => k.has(d.id)); }
  if (s.sh) G.shots = s.sh.map(([x, y, tx, ty, speed, f, delay]) => ({ x, y, tx, ty, speed, big: !!(f & 1), air: !!(f & 2), torpedo: !!(f & 4), delay }));
  if (s.fx) G.fx.push(...s.fx);
  if (s.msg) G.msgs.push(...s.msg);
  buildGrid(G); updateTide(G); updateVision(G);
  return fresh;
}
// every frame: ships glide, shells fly, effects fade (dt in seconds of real time)
export function clientFrame(G, now, dt) {
  const N = G.net, span = Math.max(SNAP_MS, Math.min(250, (N.at - (N.prevAt || N.at)) || SNAP_MS));
  const k = Math.max(0, Math.min(1, (now - N.at) / span));
  for (const e of G.units) {
    if (e._tx === undefined) continue;
    e.x = e._fx + (e._tx - e._fx) * k; e.y = e._fy + (e._ty - e._fy) * k;
    let da = e._ta - e._fa; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    e.a = e._fa + da * k;
  }
  const play = G.paused || G.over ? 0 : dt * (G.speed || 1);
  for (const sh of G.shots) {
    if (sh.delay > 0) { sh.delay -= play; continue; }
    const dx = sh.tx - sh.x, dy = sh.ty - sh.y, d = Math.hypot(dx, dy), mv = sh.speed * play;
    if (d <= mv) sh.done = true; else { sh.x += dx / d * mv; sh.y += dy / d * mv; }
  }
  G.shots = G.shots.filter(s => !s.done);
  for (const f of G.fx) f.t += f.kind === 'ping' ? dt : play;
  G.fx = G.fx.filter(f => f.t < f.life);
}

// ---------- commands ----------
// What a player's screen sends instead of changing the game. The host checks each one is about that
// player's own things (and makes sense) before carrying it out; whatever the sim itself then refuses
// (no money, out of range...) comes back as a reason.
const ORDERS = new Set(['move', 'amove', 'attack', 'escort', 'stop', 'hold']);
const BUILDS = new Set(['base', ...PLAT_ORDER]);
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);
const ids = v => (Array.isArray(v) ? v.slice(0, 400).filter(Number.isInteger) : []);
export function execCommand(G, team, c) {
  if (!c || typeof c !== 'object') return bad();
  if (G.over) return { ok: false, why: 'The game is over.' };
  const P = G.players[team];
  if (!P || P.out) return { ok: false, why: "You're out of the game." };
  const own = id => { const e = byId(G, id); return e && e.team === team ? e : null; };
  const X = v => num(v, 0, G.m.W), Y = v => num(v, 0, G.m.H);
  try {
    switch (c.k) {
      case 'order': {
        const cmd = c.cmd || {}; if (!ORDERS.has(cmd.type)) return bad();
        const us = ids(c.ids).filter(id => own(id)?.kind === 'unit');
        const o = { type: cmd.type };
        if (cmd.type === 'move' || cmd.type === 'amove') { o.x = X(cmd.x); o.y = Y(cmd.y); if (o.x === null || o.y === null) return bad(); }
        if (cmd.type === 'attack' || cmd.type === 'escort') { if (!Number.isInteger(cmd.target) || !byId(G, cmd.target)) return { ok: false, why: "It's gone." }; o.target = cmd.target; }
        if (!us.length) return bad(); order(G, us, o, c.q === true); return { ok: true };
      }
      case 'build': { const ws = (Array.isArray(c.workers) ? ids(c.workers) : [c.worker]).map(own).filter(Boolean); if (!ws.length || !BUILDS.has(c.what)) return bad(); return orderBuild(G, ws.map(w => w.id), c.what, X(c.x), Y(c.y), c.q === true); }
      case 'resume': { const s = own(c.site); if (!s) return bad(); return orderResume(G, ids(c.ids).filter(id => own(id)), s.id); }
      case 'queue': { const y = own(c.yard); if (!y || !UNITS[c.type]) return bad(); return queueUnit(G, y.id, c.type); }
      case 'cancel': { const y = own(c.yard); if (!y || !Number.isInteger(c.i)) return bad(); cancelQueue(G, y.id, c.i); return { ok: true }; }
      case 'upgrade': { const b = own(c.base); if (!b) return bad(); return upgradeBase(G, b.id); }
      case 'fix': { const b = own(c.base); if (!b) return bad(); return fixBlowout(G, b.id); }
      case 'automin': { const p = num(c.p, 0, 1000); if (p == null) return bad(); G.players[team].autoMin = p; return { ok: true }; }
      case 'autosell': { const f = c.f == null ? null : num(c.f, 0, 1); if (c.f != null && f == null) return bad(); G.players[team].autoKeep = f; return { ok: true }; }
      case 'sell': { const n = num(c.n, 0, 1e6); if (!n) return bad(); const got = sellOil(G, team, Math.floor(n)); return { ok: got > 0, got }; }
      case 'ability': { const e = own(c.src); if (!e || typeof c.id !== 'string') return bad(); return useAbility(G, e.id, c.id, X(c.x) ?? e.x, Y(c.y) ?? e.y); }
      case 'power': { if (typeof c.id !== 'string') return bad(); return usePower(G, team, c.id, X(c.x) ?? 0, Y(c.y) ?? 0); }
      case 'rally': { const x = X(c.x), y = Y(c.y); if (x === null || y === null) return bad(); for (const id of ids(c.yards)) { const s = own(id); if (s?.kind === 'struct') s.rally = { x, y }; } return { ok: true }; }
      case 'research': { if (!TECH[c.id]) return bad(); return c.how === 'queue' ? queueResearch(G, team, c.id) : c.how === 'drop' ? (dequeueResearch(G, team, c.id), { ok: true }) : setResearch(G, team, c.id); }
      case 'fund': { const rp = num(c.rp, 0, 1e4); if (rp === null) return bad(); setFunding(G, team, rp); return { ok: true }; }
      default: return bad();
    }
  } catch (err) { return { ok: false, why: 'That didn\'t work.' }; }
}
const bad = () => ({ ok: false, why: "Can't do that." });
// After a command the player's screen has guessed what happens: it gets the real state of everything
// the command was about (and of their own record) in full in the next snapshot, so a wrong guess
// (the host said no) doesn't linger.
export function resync(cs, team, c) {
  const list = [...ids(c?.ids), ...ids(c?.yards), ...[c?.worker, c?.site, c?.yard, c?.base, c?.src].filter(Number.isInteger)];
  for (const id of list) cs.ents.delete(id);
  cs.players.delete(team);
}

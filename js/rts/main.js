// ============================================================
// RTS · the page: the game loop, the camera, mouse and keys, and the HUD.
//   Left-click / drag: select (Shift adds; double-click: every one of that kind on screen)
//   Right-click: move · attack what's under the cursor · workers on an oil deposit: build a rig · a yard: rally point
//   A + click: attack-move · S stop · H hold · F use the ship's ability · Ctrl+1-9 make a group, 1-9 select it (twice: go there)
//   A worker: B opens the build menu (O rig, then each platform's letter) · a yard: its ships' letters · a base: U upgrade
//   Space: pause (orders still work) · Esc: cancel / menu · wheel: zoom · arrows, screen edges or middle-drag: scroll
//   Home: jump to your Admiralty · . (full stop): next idle worker · Tab: research · N, M: commander powers
// The match settings come from the main menu's New game page (sessionStorage 'lrs-rts'); without them, a quick
// 1-v-1 against a Normal computer.
// ============================================================
import { UNITS, PLATS, ROSTER, SUPPORT, SUPPLY, PLAT_ORDER, BASE_LEVELS, QUARTERS_NEEDED_FROM, HQ_INCOME, MARKET, PUMP, UPKEEP_RATE } from './data.js';
import { newMatch } from './world.js';
import { step, order, orderBuild, orderResume, queueUnit, cancelQueue, canPlace, supplyOf, rates, byId, radiusOf, seen, oilCapOf, sellOil, upgradeBase, useAbility,
  foundingCost, claimOf, slotsOf, usedSlots, platsOf, basesOf, nameOf, sellBonus, sellPrice, upgradeCost, players, SATELLITE } from './sim.js';
import { ud, pd, ps, shipOk, shipLock, platOk, platLock, maxLevel, TECH, etaOf, rpIncome, techCost } from './tech.js';
import { powersOf, powerCd, usePower, COMMANDERS } from './powers.js';
import { fixBlowout, EVENTS } from './events.js';
import { openResearch, closeResearch, researchOpen, renderResearch } from './research.js';
import * as R from './campaign/runner.js';
import { campHud, showBriefing, showMissionResult, hidden, campaignKeys } from './campaignUI.js';
import { aiStep } from './ai.js';
import { render, renderMini, structSize } from './render.js';
import { looksLike } from './ships5.js';
import { HELP_HTML } from './help.js';
import { activeProfile, awardGame, getProfile } from '../app/profile.js';
import { earn, skirmishAchievements } from '../app/achievements.js';
import { saveGame, loadGame, deleteSave, AUTO } from './saves.js';
import * as NETM from './online.js';
import { tagFx, logMsgs, clientFrame } from './netsync.js';

const $ = s => document.querySelector(s);
const cv = $('#rts'), mini = $('#mini');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BUILD_KEYS = Object.fromEntries(PLAT_ORDER.map(k => [k, PLATS[k].code.length === 1 && /[A-Z]/.test(PLATS[k].code) ? PLATS[k].code : 'X']));

function loadCfg() {
  try { const c = JSON.parse(sessionStorage.getItem('lrs-rts') || 'null'); if (c?.players?.length || c?.mission || c?.online || c?.load) return c; } catch { /* (no saved settings) */ }
  const q = new URLSearchParams(location.search).get('mission'); if (q) return { mission: q };
  return { size: 'small', mapType: 'classic', mirror: true, fog: 'on', events: 'light', victory: { postoil: true }, players: [{ seat: 'human', faction: 'navy', name: 'You', commander: 'hale', level: 8 }, { seat: 'ai', faction: 'tide', difficulty: 'normal', name: 'Free Tide', commander: 'auto' }] };
}
let CFG = loadCfg(), G;
const V = { ctx: cv.getContext('2d'), cam: { x: 0, y: 0 }, cell: 26, w: 0, h: 0, dpr: 1, sel: new Set(), groups: {}, box: null, mouse: null, place: null, aim: null, amove: false,
  keys: new Set(), msgs: [], alerts: [], card: 'main', me: 0, all: false };

function start(given, loaded = false) {
  G = given || (CFG.mission ? R.newMission(CFG.mission, CFG.choices || {}) : newMatch({ ...CFG, seed: Number.isInteger(CFG.seed) ? CFG.seed : undefined }));
  V.pausedOnce = false; V.result = null; V.autoDropped = false;
  const me = G.net ? G.net.seat : G.online ? G.online.hostSeat ?? 0 : G.players.findIndex(P => P.human);
  V.me = me < 0 ? 0 : me; V.all = me < 0;
  V.sel.clear(); V.groups = {}; V.over = false; V.terrain = null; V.miniBase = null; V.fogC = null; V.place = V.aim = null; V.amove = false; V.card = 'main'; V.alerts = []; V.msgs = []; V.hitSeen = 0;
  $('#over').classList.add('hidden'); $('#menu').classList.add('hidden'); closeResearch();
  resize();
  V.cell = Math.max(V.minCell, 26);
  const hq = basesOf(G, V.me).find(b => b.capital); if (hq) lookAt(hq.x + 4, hq.y);
  if (V.all) { V.cell = V.minCell; lookAt(G.m.W / 2, G.m.H / 2); say('Spectating: every seat is a computer.'); }
  else if (G.camp) {
    const mine = G.units.filter(u => u.team === 0 && !u.locked);
    if (!hq && mine.length) lookAt(mine[0].x + 4, mine[0].y);
    if (loaded) { say('Loaded: press Space (or Resume) to carry on.'); setPause(true); return; }
    setPause(false); showBriefing(G, () => setPause(false)); G.paused = true; $('#paused').classList.add('hidden');
    return;
  } else {
    select(G.units.filter(u => u.team === V.me && !UNITS[u.type].worker).map(u => u.id));
    if (loaded) { say('Loaded: press Space (or Resume) to carry on.'); setPause(true); return; }
    say('Drill the oil: select a worker, right-click a deposit. Sell oil for money, build ships at your Admiralty.');
  }
  setPause(false);
}

// ---------- the camera ----------
function resize() {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  V.w = r.width; V.h = r.height; V.dpr = dpr;
  V.minCell = Math.max(4, Math.min(V.w / G.m.W, V.h / G.m.H));
  V.cell = Math.max(V.minCell, Math.min(64, V.cell));
  // (the minimap keeps the map's shape)
  const box = mini.parentElement.getBoundingClientRect(), k = Math.min((box.width - 2) / G.m.W, (box.height - 2) / G.m.H);
  mini.width = Math.max(40, Math.floor(G.m.W * k)); mini.height = Math.max(30, Math.floor(G.m.H * k));
  clampCam();
}
function clampCam() {
  const vw = V.w / V.cell, vh = V.h / V.cell, pad = 2;
  V.cam.x = vw >= G.m.W ? (G.m.W - vw) / 2 : Math.max(-pad, Math.min(G.m.W - vw + pad, V.cam.x));
  V.cam.y = vh >= G.m.H ? (G.m.H - vh) / 2 : Math.max(-pad, Math.min(G.m.H - vh + pad, V.cam.y));
}
function lookAt(x, y) { V.cam.x = x - V.w / V.cell / 2; V.cam.y = y - V.h / V.cell / 2; clampCam(); }
const world = e => { const r = cv.getBoundingClientRect(); return { x: V.cam.x + (e.clientX - r.left) / V.cell, y: V.cam.y + (e.clientY - r.top) / V.cell, sx: e.clientX - r.left, sy: e.clientY - r.top }; };

// ---------- commands ----------
// Online, a player's screen doesn't run the game: each command is tried on its own copy (so the screen
// answers at once, and says why not) and sent to the host, which carries it out for real.
const CLIENT = () => NETM.NET.role === 'client';
function cmd(c, local) {
  if (!CLIENT()) return local();
  const n = G.msgs.length; let r;
  try { r = local(); } finally { G.msgs.length = n; } // (the host's messages come back with the result)
  if (r?.ok !== false) NETM.send(c);
  return r;
}
const doOrder = (ids, o, q = false) => cmd({ k: 'order', ids, cmd: o, q }, () => order(G, ids, o, q));
// (workers: one id, or several: the first pays and lays it, the rest help build it; q: Shift, queue it)
const doBuild = (workers, what, x, y, q = false) => { const ws = [].concat(workers); return cmd({ k: 'build', workers: ws, what, x, y, q }, () => orderBuild(G, ws, what, x, y, q)); };
const doResume = (ids, site) => cmd({ k: 'resume', ids, site }, () => orderResume(G, ids, site));
const doQueue = (yard, type) => cmd({ k: 'queue', yard, type }, () => queueUnit(G, yard, type));
const doCancel = (yard, i) => cmd({ k: 'cancel', yard, i }, () => cancelQueue(G, yard, i));
const doUpgrade = base => cmd({ k: 'upgrade', base }, () => upgradeBase(G, base));
const doFix = base => cmd({ k: 'fix', base }, () => fixBlowout(G, base));
const doSell = n => cmd({ k: 'sell', n }, () => sellOil(G, V.me, n));
const AUTO_KEEP = [null, 0.75, 0.5, 0.25, 0];
const AUTO_MIN = [0, 10, 12, 14, 15, 16, 18, 20, 22, 25]; // (auto-sell's lowest price, $/bbl; 0: any)
// the market's last few minutes as a tiny line
function spark(h = []) {
  if (h.length < 2) return '';
  const W = 46, H = 14, lo = Math.min(...h), hi = Math.max(...h), k = hi - lo || 1;
  const pts = h.map((v, i) => `${(i / (h.length - 1) * W).toFixed(1)},${(H - 1 - (v - lo) / k * (H - 2)).toFixed(1)}`).join(' ');
  const up = h.at(-1) >= h[0];
  return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><polyline points="${pts}" fill="none" stroke="${up ? '#7fd17a' : '#ff8a7a'}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
}
const packN = t => UNITS[t].pack > 1 ? UNITS[t].pack + ps(G, V.me, 'packBonus') : 1; // (a Skiff Pack: boats per order)
const autoLabel = f => f == null ? 'Auto: off' : `Auto: keep ${Math.round(f * 100)}%`;
const doAbility = (src, id, x, y) => cmd({ k: 'ability', src, id, x, y }, () => useAbility(G, src, id, x, y));
const doPower = (id, x, y) => cmd({ k: 'power', id, x, y }, () => usePower(G, V.me, id, x, y));
const doRally = (yards, p) => cmd({ k: 'rally', yards: yards.map(y => y.id), x: p.x, y: p.y }, () => { for (const y of yards) y.rally = { x: p.x, y: p.y }; return { ok: true }; });
const researchNet = c => { if (CLIENT()) NETM.send(c); };

// ---------- picking things ----------
const mine = e => e.team === V.me && !V.all;
const canSee = e => mine(e) || V.all || G.cfg.fog === 'off' || (e.kind === 'unit' ? seen(G, V.me, e) : !!G.explored[V.me][(e.y | 0) * G.m.W + (e.x | 0)]);
function entityAt(p) {
  let best = null, bd = 1e9;
  for (const e of [...G.units, ...G.structs]) {
    if (!canSee(e)) continue;
    if (V.all && e.kind === 'unit' && UNITS[e.type].submerged && !seen(G, e.team === 0 ? 1 : 0, e)) { /* (spectators see subs too) */ }
    const d = Math.hypot(e.x - p.x, e.y - p.y), r = (e.kind === 'unit' ? radiusOf(e) : structSize(e) / 2) + 0.2;
    if (d <= r && d < bd) { bd = d; best = e; }
  }
  return best;
}
const selected = () => [...V.sel].map(id => byId(G, id)).filter(Boolean);
const myUnits = () => selected().filter(e => e.kind === 'unit' && mine(e) && !e.locked);
const myWorkers = () => myUnits().filter(u => UNITS[u.type].worker);
const myFounders = () => myUnits().filter(u => UNITS[u.type].founder); // (a Flagship or the Tide Queen: founds rigs, builds no platforms)
const isYard = s => (s.kind === 'struct' && s.built >= 1 && ((s.type === 'base' && s.capital) || s.type === 'drydock')) || (s.kind === 'unit' && UNITS[s.type].raftDock);
const myYards = () => selected().filter(s => mine(s) && isYard(s));
function select(ids, add) { if (!add) V.sel.clear(); for (const id of ids) V.sel.add(id); V.place = null; V.aim = null; V.amove = false; V.card = 'main'; hud(true); }
function say(text, cls = '') { V.msgs.push({ t: performance.now(), text, cls }); }

// ---------- mouse ----------
let lastClick = { t: 0, id: null }, mid = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('mousedown', e => {
  const p = world(e);
  if (e.button === 1) { mid = { x: e.clientX, y: e.clientY, cam: { ...V.cam } }; e.preventDefault(); return; }
  if (e.button === 2) { if (V.place || V.aim || V.amove) { V.place = V.aim = null; V.amove = false; hud(true); return; } return rightClick(p, e.shiftKey); }
  if (V.place) return placeAt(p, e.shiftKey);
  if (V.aim) return aimAt(p, e.shiftKey);
  if (V.amove) {
    V.amove = false; const us = myUnits().filter(u => UNITS[u.type].weapons.length).map(u => u.id);
    const t = entityAt(p); if (t && !mine(t) && t.team !== V.me) doOrder(us, { type: 'attack', target: t.id }, e.shiftKey); else doOrder(us, { type: 'amove', x: p.x, y: p.y }, e.shiftKey);
    if (e.shiftKey) { V.amove = true; V.shiftPlace = true; } // (Shift: keep adding attack-move checkpoints)
    ping(p, '#ff8a7a'); hud(true); return;
  }
  V.box = { x0: p.sx, y0: p.sy, x1: p.sx, y1: p.sy, add: e.shiftKey };
});
// letting go of Shift after queueing builds or attack-moves: done placing
window.addEventListener('keyup', e => { if (e.key === 'Shift' && V.shiftPlace) { V.shiftPlace = false; V.place = null; V.amove = false; V.card = 'main'; hud(true); } });
window.addEventListener('mousemove', e => {
  V.client = { x: e.clientX, y: e.clientY };
  if (e.target !== cv && !V.box && !mid) { V.mouse = null; V.screen = null; return; }
  const p = world(e); V.mouse = p; V.screen = { x: p.sx, y: p.sy };
  if (mid) { V.cam.x = mid.cam.x - (e.clientX - mid.x) / V.cell; V.cam.y = mid.cam.y - (e.clientY - mid.y) / V.cell; clampCam(); }
  if (V.box) { V.box.x1 = p.sx; V.box.y1 = p.sy; }
  if (V.place) V.placeCheck = canPlace(G, V.me, V.place, p.x, p.y);
});
window.addEventListener('mouseup', e => {
  if (e.button === 1) { mid = null; return; }
  if (!V.box) return;
  const b = V.box; V.box = null;
  if (Math.abs(b.x1 - b.x0) < 5 && Math.abs(b.y1 - b.y0) < 5) {
    const p = world(e), hit = entityAt(p);
    if (!hit) { if (!b.add) select([]); return; }
    const now = performance.now();
    if (mine(hit) && lastClick.id === hit.id && now - lastClick.t < 350) {
      // (double-click: every one of that kind on screen)
      select([...G.units, ...G.structs].filter(u => mine(u) && u.type === hit.type && onScreen(u)).map(u => u.id), b.add);
    } else if (b.add && mine(hit)) { V.sel.has(hit.id) ? V.sel.delete(hit.id) : V.sel.add(hit.id); hud(true); }
    else select([hit.id]);
    lastClick = { t: now, id: hit.id };
    return;
  }
  const xa = V.cam.x + Math.min(b.x0, b.x1) / V.cell, xb = V.cam.x + Math.max(b.x0, b.x1) / V.cell, ya = V.cam.y + Math.min(b.y0, b.y1) / V.cell, yb = V.cam.y + Math.max(b.y0, b.y1) / V.cell;
  const inside = G.units.filter(u => mine(u) && u.x >= xa && u.x <= xb && u.y >= ya && u.y <= yb);
  // (a box with warships in it takes the warships; workers only if that's all there is)
  const war = inside.filter(u => !UNITS[u.type].worker);
  select((war.length ? war : inside).map(u => u.id), b.add);
});
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const p = world(e), k = Math.exp(-e.deltaY * 0.0015);
  V.cell = Math.max(V.minCell, Math.min(64, V.cell * k));
  V.cam.x = p.x - p.sx / V.cell; V.cam.y = p.y - p.sy / V.cell; clampCam();
}, { passive: false });
const onScreen = u => u.x >= V.cam.x && u.y >= V.cam.y && u.x <= V.cam.x + V.w / V.cell && u.y <= V.cam.y + V.h / V.cell;
// the workers for a build: all the selected ones that can, the one that will lay it first (the nearest: a
// founder only for a new base, and never helping)
function crewFor(p, list) {
  const lead = nearestWorker(p, list); if (!lead) return [];
  return [lead, ...list.filter(w => w !== lead && UNITS[w.type].worker)];
}
const queuedBuilds = u => [u.order, ...(u.next || [])].filter(o => o.type === 'build').length;
function nearestWorker(p, list = myWorkers()) { return [...list].sort((a, b) => busy(a) - busy(b) || Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; }
const busy = u => (u.order.type === 'build' ? 1 : 0);
// q: Shift held: add a checkpoint after what they're doing instead of replacing it
function rightClick(p, q = false) {
  const us = myUnits(), yards = myYards();
  if (!us.length) {
    if (yards.length) { doRally(yards, p); ping(p, '#ffd666'); say('Rally point set.'); }
    return;
  }
  const t = entityAt(p);
  // one of your own ships (not one of these): escort it
  if (t && t.kind === 'unit' && t.team === V.me && !us.includes(t)) {
    doOrder(us.map(u => u.id), { type: 'escort', target: t.id }); ping(t, '#8ef0c8'); say(`Escorting the ${nameOf(t)}: they stay close and fight anything that comes near.`); hud(true); return;
  }
  // workers on one of your half-built rigs or platforms: go back and finish it
  if (t && t.kind === 'struct' && t.team === V.me && t.built < 1 && myWorkers().length) {
    const ws = myWorkers(), r = doResume(ws.map(u => u.id), t.id);
    if (!r.ok) say(r.why, 'bad'); else { ping(p, '#ffd666'); say(`Back to work on the ${nameOf(t)} (${Math.round(t.built * 100)}% built).`); }
    const rest = us.filter(u => !ws.includes(u)).map(u => u.id); if (rest.length) doOrder(rest, { type: 'move', x: p.x, y: p.y });
    hud(true); return;
  }
  if (t && t.team !== V.me && !G.players[V.me].allies.includes(t.team)) {
    const war = us.filter(u => UNITS[u.type].weapons.length);
    if (war.length) { doOrder(war.map(u => u.id), { type: 'attack', target: t.id }, q); ping(p, '#ff8a7a'); }
    const rest = us.filter(u => !war.includes(u)); if (rest.length) doOrder(rest.map(u => u.id), { type: 'move', x: p.x, y: p.y }, q);
    return;
  }
  // workers on a free deposit: drill it (a rig, or a Wellhead inside one of your claims)
  const dep = G.m.deposits.find(d => !d.hidden && Math.hypot(d.x - p.x, d.y - p.y) < 0.75 && (V.all || G.explored[V.me][(d.y | 0) * G.m.W + (d.x | 0)]));
  const ws = myWorkers();
  if (dep && ws.length && !hidden(G, 'build') && !G.structs.some(s => s.dep === dep.id && (s.type === 'base' || s.type === 'wellhead'))) {
    const crew = crewFor(p, ws), well = canPlace(G, V.me, 'wellhead', dep.x, dep.y);
    const r = doBuild(crew.map(w => w.id), well.ok ? 'wellhead' : 'base', dep.x, dep.y, q);
    if (!r.ok) say(r.why, 'bad'); else { ping(p, '#ffd666'); say(`${q ? 'Queued: ' : ''}${well.ok ? `a Wellhead ($${PLATS.wellhead.cost})` : `a new base, an Outpost rig ($${foundingCost(G, V.me) - 0})`}${crew.length > 1 ? `, ${crew.length} ships building it` : ''}.`); }
    const rest = us.filter(u => !crew.includes(u)).map(u => u.id); if (rest.length) doOrder(rest, { type: 'move', x: p.x, y: p.y }, q);
    hud(true); return;
  }
  doOrder(us.map(u => u.id), { type: 'move', x: p.x, y: p.y }, q); ping(p, q ? '#c8ffe4' : '#8ef0c8');
}
function ping(p, col) { G.fx.push({ kind: 'ping', x: p.x, y: p.y, col, t: 0, life: 0.5 }); }
// every selected worker builds it (the nearest lays it); Shift: queue it after what they're doing, and keep placing
function placeAt(p, keep) {
  const pool = V.place === 'base' ? [...myWorkers(), ...myFounders()] : myWorkers(), crew = crewFor(p, pool);
  if (!crew.length) { say('Select a worker to build.', 'bad'); V.place = null; return; }
  const r = doBuild(crew.map(w => w.id), V.place, p.x, p.y, keep);
  if (!r.ok) say(r.why, 'bad'); else { ping(p, '#ffd666'); if (keep) { V.shiftPlace = true; say(`Queued (${queuedBuilds(crew[0])} in ${crew.length > 1 ? 'their' : 'its'} list). Keep Shift held to add more.`); } else { V.place = null; V.card = 'main'; } }
  hud(true);
}
function aimAt(p, keep) {
  if (V.aim.kind === 'power') { const r = doPower(V.aim.id, p.x, p.y); if (!r.ok) say(r.why, 'bad'); else V.aim = null; hud(true); return; }
  const A = V.aim, srcs = A.srcs.map(id => byId(G, id)).filter(Boolean);
  const ready = srcs.filter(e => !(e.cds[A.id] > 0)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  if (!ready.length) { say('Not ready yet.', 'bad'); return; }
  const r = doAbility(ready[0].id, A.id, p.x, p.y);
  if (!r.ok) say(r.why || "Can't do that.", 'bad'); else if (!keep) V.aim = null;
  hud(true);
}

// ---------- abilities: what the selection can do ----------
function abilitiesOf(sel) {
  const out = new Map();
  for (const e of sel) {
    if (!mine(e)) continue;
    let list = [];
    if (e.kind === 'unit') list = ud(G, e.team, e.type).abilities.filter(a => ['scan', 'strike', 'mine', 'spoof', 'clean', 'assault', 'board', 'siphon'].includes(a.kind) || (a.kind === 'survey' && G.m.deposits.some(d => d.hidden)));
    else if (e.type === 'base' && e.capital && G.players[e.team].research?.done?.satellites) list.push(SATELLITE);
    else if (e.built >= 1 && e.type !== 'base') { const d = PLATS[e.type]; if (d.recon) list.push({ ...d.recon, id: 'recon', name: 'Recon flight', kind: 'scan' }); if (d.strike && !d.strike.auto) list.push({ ...d.strike, id: 'strike', kind: 'strike' }); }
    for (const a of list) { const o = out.get(a.id) || { ...a, srcs: [] }; o.srcs.push(e.id); out.set(a.id, o); }
  }
  return [...out.values()];
}
function startAim(a) {
  V.place = null; V.amove = false;
  if (a.kind === 'survey' || a.kind === 'mine') { // (no aiming: it searches round the ship / drops a mine where it is)
    const src = a.srcs.map(id => byId(G, id)).find(e => e && !(e.cds[a.id] > 0)); if (!src) { say('Not ready yet.', 'bad'); return; }
    const r = doAbility(src.id, a.id, src.x, src.y); if (!r.ok) say(r.why, 'bad'); hud(true); return;
  }
  V.aim = { id: a.id, kind: a.kind, range: a.range, area: a.kind === 'scan' ? (a.size || 3) / 2 + 0.6 : ['spoof', 'clean', 'assault', 'board', 'siphon'].includes(a.kind) ? 0.6 : a.area || 1, srcs: a.srcs };
  say({ scan: `${a.name}: click where to look (range ${a.range}).`, spoof: `${a.name}: click where the fake contact should show (range ${a.range}).`, clean: `${a.name}: click an oil slick close by.`,
    assault: `${a.name}: click an enemy base close by (its rig must be badly damaged${a.small ? ', and have no working platforms' : ''}).`, board: `${a.name}: click a badly damaged enemy ship right alongside.`, siphon: `${a.name}: click an enemy rig right next to the boat.` }[a.kind] || `${a.name}: click a target you can see (range ${a.range}).`);
  hud(true);
}

// ---------- keys ----------
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  V.keys.add(e.key);
  const menuOpen = !$('#menu').classList.contains('hidden');
  if (G.camp && campaignKeys(G, e)) return;
  if (k === ' ') { e.preventDefault(); if (!G.over && !menuOpen) tryPause(); return; }
  if (k === 'enter' && NETM.NET.role && !menuOpen) { e.preventDefault(); openChat(); return; }
  if (k === 'escape') {
    if (!$('#help').classList.contains('hidden')) { $('#help').classList.add('hidden'); return; }
    if (researchOpen()) { closeResearch(); return; }
    if (V.place || V.aim || V.amove || V.card !== 'main') { V.place = V.aim = null; V.amove = false; V.card = 'main'; hud(true); return; }
    toggleMenu(); return;
  }
  if (menuOpen) return;
  if (/^[1-9]$/.test(k)) {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); V.groups[k] = [...V.sel]; say(`Group ${k} set.`); return; }
    const ids = (V.groups[k] || []).filter(id => byId(G, id));
    if (!ids.length) return;
    const same = ids.length === V.sel.size && ids.every(id => V.sel.has(id));
    select(ids);
    if (same) { const us = ids.map(id => byId(G, id)); lookAt(us.reduce((t, u) => t + u.x, 0) / us.length, us.reduce((t, u) => t + u.y, 0) / us.length); }
    return;
  }
  if (e.key === 'Tab') { e.preventDefault(); if (V.all || hidden(G, 'research')) return; researchOpen() ? closeResearch() : openResearch({ G, team: V.me, say, net: researchNet }); return; }
  if (researchOpen() && k !== ' ') return;
  if ((k === 'n' || k === 'm') && !e.ctrlKey && !V.all && !hidden(G, 'commander') && !(V.card === 'build' && myWorkers().length)) { const w = powersOf(G, V.me)[k === 'n' ? 0 : 1]; if (w) { power(w); return; } }
  if (k === 'home') { const hq = basesOf(G, V.me).find(b => b.capital); if (hq) { lookAt(hq.x, hq.y); if (!V.all) select([hq.id]); } return; }
  if (k === '.') { const idle = G.units.filter(u => mine(u) && UNITS[u.type].worker && u.order.type === 'idle'); if (!idle.length) { say('No idle workers.'); return; } V.idleI = ((V.idleI || 0) + 1) % idle.length; const w = idle[V.idleI]; select([w.id]); lookAt(w.x, w.y); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const sel = selected(), yards = myYards(), us = myUnits(), ws = myWorkers();
  // a worker's build menu
  if (k === 'o' && !ws.length && myFounders().length) { startPlace('base'); return; }
  if (V.card === 'build' && ws.length) {
    if (k === 'o') { startPlace('base'); return; }
    const t = PLAT_ORDER.find(t => BUILD_KEYS[t].toLowerCase() === k); if (t) { startPlace(t); return; }
    return;
  }
  if (yards.length && !hidden(G, 'shipyard')) {
    if (k === 'g') { V.yardTab = V.yardTab === 'support' ? 'war' : 'support'; hud(true); return; } // (the yard's two tabs)
    const t = roster().find(t => UNITS[t].key.toLowerCase() === k); if (t) { buildShip(t); return; }
  }
  if (k === 'u') { const b = sel.find(s => mine(s) && s.type === 'base'); if (b) { upgrade(b); return; } }
  if (k === 'b' && ws.length && !hidden(G, 'build')) { V.card = 'build'; hud(true); return; }
  if (k === 'f') { const ab = abilitiesOf(sel)[0]; if (ab) { startAim(ab); return; } }
  if (k === 'a' && us.some(u => UNITS[u.type].weapons.length)) { V.amove = true; V.place = V.aim = null; say('Attack-move: click a spot (they fight anything on the way) or a target.'); return; }
  if (k === 's' && us.length) { doOrder(us.map(u => u.id), { type: 'stop' }); return; }
  if (k === 'h' && us.length) { doOrder(us.map(u => u.id), { type: 'hold' }); return; }
});
window.addEventListener('keyup', e => V.keys.delete(e.key));
window.addEventListener('blur', () => V.keys.clear());
// your side's ships, without other commanders' exclusive ones
const roster = (tab = V.yardTab) => (tab === 'support' ? SUPPORT : ROSTER)[G.players[V.me].side].filter(t => !UNITS[t].commander || UNITS[t].commander === G.players[V.me].cmd?.id);
function buildShip(type) {
  const yards = myYards().sort((a, b) => a.queue.length - b.queue.length);
  if (!yards.length) return;
  const r = doQueue(yards[0].id, type); if (!r.ok) say(r.why, 'bad');
  hud(true);
}
function power(w) {
  if (powerCd(G, V.me, w.id) > 0) { say(`${w.name}: ready in ${Math.ceil(powerCd(G, V.me, w.id))}s.`, 'bad'); return; }
  if (w.target) { V.place = null; V.amove = false; V.aim = { kind: 'power', id: w.id, area: w.area ? w.area / 2 : w.size ? w.size / 2 : 0.8 }; say(`${w.name}: ${{ seen: 'click a spot you can see', any: 'click anywhere', tide: 'click a spot on your Tide', base: 'click an enemy base', struct: 'click an enemy platform' }[w.target]}.`); hud(true); return; }
  const r = doPower(w.id, 0, 0); if (!r.ok) say(r.why, 'bad'); hud(true);
}
function upgrade(b) { const r = doUpgrade(b.id); if (!r.ok) say(r.why, 'bad'); else say(`Upgrading to ${BASE_LEVELS[b.level + 1].name}.`); hud(true); }
function startPlace(t) {
  const cost = t === 'base' ? foundingCost(G, V.me) : PLATS[t].cost;
  if (G.players[V.me].money < cost) { say(`Needs $${cost}.`, 'bad'); return; }
  V.place = t; V.aim = null; V.amove = false;
  say(t === 'base' ? 'Click a free oil deposit to found a base there.' : t === 'wellhead' ? 'Click an oil deposit inside one of your claims.' : `Click a free square inside one of your claims (the dashed squares). Shift-click to place more.`);
  hud(true);
}
// online: only the host pauses (and not while it's still waiting for players)
function tryPause() {
  if (CLIENT()) { say('Only the host can pause.', 'bad'); return; }
  if (NETM.hostPaused()) { say('Still waiting for players: the game starts when they are in.', 'bad'); return; }
  setPause(!G.paused);
}
function setPause(on) { if (on) V.pausedOnce = true; G.paused = on; $('#pause').textContent = on ? '▶ Resume' : '⏸ Pause'; $('#paused').classList.toggle('hidden', !on || !$('#menu').classList.contains('hidden')); }
function toggleMenu(force) {
  const m = $('#menu'), open = force ?? m.classList.contains('hidden');
  m.classList.toggle('hidden', !open);
  if (NETM.NET.role) return; // (online the game carries on behind the menu)
  if (open) { V.wasPaused = G.paused; setPause(true); $('#paused').classList.add('hidden'); }
  else setPause(!!V.wasPaused);
}
$('#pause').onclick = () => { if (!G.over) tryPause(); };
$('#menu-btn').onclick = () => toggleMenu(true);
$('#m-resume').onclick = () => toggleMenu(false);
$('#m-restart').onclick = () => { CFG = { ...CFG, seed: undefined }; start(); };
if (CFG.mission) $('#m-restart').textContent = '↻ Restart the mission';
$('#help-body').innerHTML = HELP_HTML;
$('#m-help').onclick = () => $('#help').classList.remove('hidden');
document.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { G.speed = +b.dataset.speed; document.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', x === b)); });
// the minimap: click or drag to look, right-click to send the selection
mini.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  const go = ev => { const r = mini.getBoundingClientRect(); lookAt((ev.clientX - r.left) / r.width * G.m.W, (ev.clientY - r.top) / r.height * G.m.H); };
  go(e); const mv = ev => go(ev), up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); };
  window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
});
mini.addEventListener('contextmenu', e => {
  e.preventDefault(); const r = mini.getBoundingClientRect(), p = { x: (e.clientX - r.left) / r.width * G.m.W, y: (e.clientY - r.top) / r.height * G.m.H };
  const us = myUnits(); if (us.length) doOrder(us.map(u => u.id), { type: 'move', x: p.x, y: p.y }); else doRally(myYards(), p);
});
// oil sales
$('#res').addEventListener('contextmenu', e => { if (e.target.closest('[data-automin]')) e.preventDefault(); });
$('#res').addEventListener('pointerdown', e => {
  if (e.target.closest('[data-research]')) { researchOpen() ? closeResearch() : openResearch({ G, team: V.me, say, net: researchNet }); return; }
  const a = e.target.closest('[data-autosell]');
  if (a && !V.all) {
    const P = G.players[V.me], f = AUTO_KEEP[(AUTO_KEEP.indexOf(P.autoKeep ?? null) + 1) % AUTO_KEEP.length];
    cmd({ k: 'autosell', f }, () => { P.autoKeep = f; return { ok: true }; });
    say(f == null ? 'Auto-sell off.' : `Auto-sell: every 6s, oil above ${Math.round(f * 100)}% of your storage is sold.`); hud(true); return;
  }
  const mn = e.target.closest('[data-automin]');
  if (mn && !V.all) {
    const P = G.players[V.me], i = AUTO_MIN.indexOf(P.autoMin || 0), f = AUTO_MIN[(i + (e.button === 2 ? AUTO_MIN.length - 1 : 1)) % AUTO_MIN.length];
    cmd({ k: 'automin', p: f }, () => { P.autoMin = f; return { ok: true }; });
    say(f ? `Auto-sell only while oil sells for $${f}/bbl or more.` : 'Auto-sell at any price.'); hud(true); return;
  }
  const b = e.target.closest('[data-sell]'); if (!b || V.all) return;
  const P = G.players[V.me], n = b.dataset.sell === 'all' ? Math.floor(P.oil) : +b.dataset.sell;
  const before = Math.floor(P.oil), got = doSell(n);
  if (got > 0) say(`Sold ${before - Math.floor(P.oil)} oil for $${Math.round(got)}.`); else say('No oil to sell.', 'bad');
  hud(true);
});

// ---------- the HUD ----------
// (buttons act on pointerdown, through one listener per panel, so a HUD refresh under the cursor never eats a click)
$('#card').addEventListener('pointerdown', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.unit) buildShip(d.unit);
  else if (d.cancel) { doCancel(+d.yard, +d.cancel); hud(true); }
  else if (d.yardtab) { V.yardTab = d.yardtab; hud(true); }
  else if (d.place) startPlace(d.place);
  else if (d.menu) { V.card = d.menu; V.place = null; hud(true); }
  else if (d.upgrade) upgrade(byId(G, +d.upgrade));
  else if (d.fix) { const r = doFix(+d.fix); if (!r.ok) say(r.why, 'bad'); else say('Fixed: the rig is pumping again.'); hud(true); }
  else if (d.ability) { const a = abilitiesOf(selected()).find(a => a.id === d.ability); if (a) startAim(a); }
  else if (d.cmd === 'amove') { V.amove = true; say('Attack-move: click a spot or a target.'); }
  else if (d.cmd) doOrder(myUnits().map(u => u.id), { type: d.cmd });
});
$('#cmdr').addEventListener('pointerdown', e => { const b = e.target.closest('[data-power]'); if (!b) return; const w = powersOf(G, V.me).find(w => w.id === b.dataset.power); if (w) power(w); });
$('#sel').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-pick]'); if (!b) return;
  const type = b.dataset.pick; select(selected().filter(x => x.type === type).map(x => x.id), false);
});
const money = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString();
const secs = s => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`);
function weaponLine(w) {
  if (w.ram) return `💥 ${w.name}: rams for ${Math.round(w.dmg)}, then it's gone`;
  return `🎯 ${w.name}: ${Math.round(w.dmg)}${w.shots > 1 ? ` × ${w.shots}` : ''} dmg, range ${w.range}, every ${w.reload.toFixed(1)}s${w.area ? ' · splash' : ''}${(w.vsBig ?? 1) !== 1 ? ` · only ${Math.round(w.dmg * w.vsBig)} vs bigger ships and rigs` : ''}${w.subsOnly ? ' · subs only' : w.torpedo ? ' · torpedo (hits subs)' : ''}${w.air ? ' · air' : ''}`;
}
function abilityText(a) {
  return {
    scan: `Range ${a.range}. Reveals an area for a while.`, strike: `Range ${a.range}. ${Math.round(a.dmg)} dmg. Needs a target you can see.${a.needs ? ` Needs ${TECH[a.needs]?.name || a.needs} research.` : ''}`, survey: 'Finds uncharted oil round the ship.',
    mine: `Drops a mine where the ship is (${a.max} out at a time). Enemies see it only close up or with sonar; it blows up on the first enemy ship that touches it.`,
    spoof: `Range ${a.range}. A fake contact on everyone else's screen for ${Math.round(a.lasts)}s.`, clean: 'Clears part of an oil slick close by.',
    assault: a.small ? 'Takes an enemy base with no working platforms (not an Admiralty).' : 'Takes an enemy base whose rig is at half health or less, with its platforms (not an Admiralty).',
    board: 'Takes an enemy ship down to a third of its HP or less. A healthier crew drives the boarders off.', siphon: `Takes up to ${a.steal} oil from the enemy's tanks, from right next to one of their rigs.`,
  }[a.kind] || '';
}
function unitTip(t) {
  const d = ud(G, V.me, t), lock = shipLock(G, V.me, t), lines = [`<b>${d.name}</b> <span class="muted">${d.cls || ''}</span>`, ...(lock ? [`<span class="bad">🔒 Needs: ${lock}</span>`] : []), `${money(d.cost)} · 🛢 ${d.oil} · ⚓ ${d.supply} supply · builds in ${secs(d.build)}`,
    `❤ ${d.hp} HP${d.armor ? ` · armor ${d.armor}` : ''} · speed ${d.speed.toFixed(1)} · sight ${d.sight}`];
  for (const w of d.weapons) lines.push(weaponLine(w));
  for (const a of d.abilities.filter(a => !['scan', 'strike', 'aura'].includes(a.kind))) lines.push(`✨ ${a.name} (F): ${abilityText(a)}`);
  if (d.jam) lines.push(`📶 Jams enemy scans within ${d.jam}; missiles aimed there can miss`);
  if (d.mobileRig) lines.push('🛢 A mobile rig: stopped on a free deposit, it pumps it');
  if (d.salvager) lines.push('⚓ Salvages wrecks next to it (half their price)');
  if (d.command) lines.push(`🎖 Ships within ${d.command} get +1 range`);
  if (d.swarmAura) lines.push(`🐝 Light Tide ships within ${d.swarmAura} hit 30% harder`);
  if (d.founder) lines.push('🛠 Rig crews: can found a new rig (no platforms)');
  if (d.raftDock) lines.push('🏗 A raft dock: builds ships wherever it is');
  if (d.supplyAura) lines.push(`📦 Keeps Navy ships within ${Math.floor(d.supplyAura)} in supply`);
  if (d.fuelLine) lines.push(`⛽ Fuel Line: ships within ${Math.floor(d.fuelLine)} get +0.3 speed`);
  if (d.limit) lines.push(`☝ Only ${d.limit} at a time`);
  if (d.look) lines.push(`🎭 Enemies see a ${UNITS[d.look].name} until they're within 3 squares`);
  if (d.screen) lines.push('🛡 Screens: once every 6s takes a hit meant for a bigger ship nearby');
  if (d.hitAndRun) lines.push('💨 Hit and run: keeps full speed while firing');
  if (d.noFlash) lines.push('🕶 No muzzle flash: firing doesn\'t give it away');
  for (const a of d.abilities.filter(a => ['scan', 'strike', 'aura'].includes(a.kind))) lines.push(a.kind === 'scan' ? `👁 ${a.name} (F): reveals an area up to ${a.range} away, every ${secs(a.cooldown)}` : a.kind === 'strike' ? `🚀 ${a.name} (F): ${Math.round(a.dmg)} dmg up to ${a.range} away, every ${secs(a.cooldown)}${a.money ? `, $${a.money}` : ''}${a.oil ? ` + ${a.oil} oil` : ''}` : `🔧 ${a.name}: mends ships within ${a.range}`);
  if (d.worker) lines.push('🛠 Builds rigs and platforms');
  if (d.submerged) lines.push('🌊 Submerged: seen only up close or by sonar');
  if (d.sonar) lines.push(`📡 Sonar: spots subs within ${d.sonar}`);
  if (d.airDefense) lines.push(`🛡 Air defense: shoots down a missile within ${d.airDefense} every ${secs(6)}`);
  lines.push(`<span class="muted">Upkeep ${money(d.upkeep * 60)}/min</span>`);
  return lines.join('<br>');
}
function platTip(k) {
  const d = pd(G, V.me, k), lock = platLock(G, V.me, k), lines = [`<b>${d.name}</b>`, ...(lock ? [`<span class=bad>🔒 Needs: ${esc(lock)}</span>`] : []), `${money(d.cost)} · builds in ${secs(d.build)} · upkeep ${money(d.upkeep * 60)}/min${d.needsLevel > 1 ? ` · needs a ${BASE_LEVELS[d.needsLevel].name}` : ''}`];
  if (d.text) lines.push(esc(d.text));
  if (d.supply) lines.push(`⚓ +${d.supply} supply`);
  if (d.gun) lines.push(`🎯 ${Math.round(d.gun.dmg)} dmg, range ${d.gun.range}`);
  if (d.onDeposit) lines.push('Goes on an oil deposit inside a claim');
  return lines.join('<br>');
}
let hudT = 0, cardSig = '';
function hud(force) {
  const now = performance.now(); if (!force && now - hudT < 150) return; hudT = now;
  const P = G.players[V.me], sup = supplyOf(G, V.me), r = rates(G, V.me), cap = oilCapOf(G, V.me);
  const income = HQ_INCOME * basesOf(G, V.me).filter(b => b.capital && b.built >= 1).length - r.upkeep, price = sellPrice(G, V.me);
  const mm = Math.floor(G.t / 60), ss = Math.floor(G.t % 60), M = G.market, last = M.hist?.length > 1 ? M.hist[M.hist.length - 2] : M.price, trend = M.price > last + 0.01 ? '<span class="good">▲</span>' : M.price < last - 0.01 ? '<span class="bad">▼</span>' : '<span class="muted">●</span>';
  const tick = Math.max(0, Math.ceil((M.at ?? 0) - G.t)), fc = !V.all && ps(G, V.me, 'forecast') && M.next != null ? (M.next > 0.005 ? '<span class="good" title="Futures Markets: the next move">→▲</span>' : M.next < -0.005 ? '<span class="bad" title="Futures Markets: the next move">→▼</span>' : '<span class="muted">→●</span>') : '';
  const res = V.all ? `<span class="muted">Spectating</span> ${players(G).map(Q => `<span style="color:${Q.color}">${esc(Q.name)}${Q.out ? ' ✖' : ''}</span>`).join(' ')} <span class="muted">${mm}:${String(ss).padStart(2, '0')}</span>`
    : `<span class="money ${P.money < 0 ? 'bad' : ''}" title="Money. Net income per second: Admiralty +$${HQ_INCOME}, minus upkeep on ships and platforms">${money(P.money)} <small class="${income < 0 ? 'bad' : 'muted'}">${income >= 0 ? '+' : '−'}${Math.abs(income).toFixed(1)}/s</small></span>
    <span class="oil ${P.oil >= cap - 1 ? 'bad' : ''}" title="Oil in storage / capacity (Storage Tanks add more). Oil past the cap spills.">🛢 ${Math.floor(P.oil)}<small>/${cap}</small> <small class="muted">+${r.oil.toFixed(1)}/s</small></span>
    <span class="market ${hidden(G, 'market') ? 'hidden' : ''}" title="The oil market: what a barrel sells for now${price !== G.market.price ? ' (with your refinery and research bonuses)' : ''}. The price moves every ${MARKET.every}s, up or down (next move in ${tick}s); selling doesn't move it. The line shows the last ${((M.hist?.length || 1) - 1) * MARKET.every / 60 | 0} minutes.">${spark(M.hist)} ${trend} $${price.toFixed(1)}/bbl ${fc}
      <button data-sell="10">Sell 10</button><button data-sell="50">50</button><button data-sell="all">All</button>${P.research?.done?.auto_trading ? `<button data-autosell title="Automated Trading: click to choose how much oil to keep; the rest is sold every 6s">${autoLabel(P.autoKeep)}</button>${P.autoKeep != null ? `<button data-automin title="Auto-sell only while the price is at least this much (click: higher, right-click: lower)">${P.autoMin ? `at $${P.autoMin}+` : 'any price'}</button>` : ''}` : ''}</span>
    <span class="supply ${sup.used >= sup.cap ? 'bad' : ''}" title="Supply used / cap: ${SUPPLY.hq} from the Admiralty, +${SUPPLY.quarters} per Crew Quarters, up to ${SUPPLY.max}">⚓ ${sup.used}/${sup.cap}</span>
    ${hidden(G, 'research') ? '' : researchChip(P)}
    <span class="muted">${mm}:${String(ss).padStart(2, '0')}</span>`;
  const resEl = $('#res'); if (resEl.innerHTML !== res) resEl.innerHTML = res;
  selPanel(); cardPanel(); cmdrPanel(); eventsPanel(); renderResearch();
  if (G.camp) { R.update(G, { sel: selected(), groups: Object.fromEntries(Object.entries(V.groups).map(([k, ids]) => [k, ids.filter(id => byId(G, id))])), pausedOnce: V.pausedOnce }); campHud(G, V); }
  tip();
}
function researchChip(P) {
  const r = P.research, cur = r.current && TECH[r.current];
  if (!cur) return `<button class="rchip idle" data-research data-tip="Nothing being researched. Tab opens the tech tree.">🔬 Pick research</button>`;
  const eta = etaOf(G, V.me), pct = Math.floor((r.progress[cur.id] || 0) / techCost(cur.id) * 100);
  return `<button class="rchip" data-research data-tip="Researching ${esc(cur.name)}: ${pct}%${eta !== Infinity ? `, about ${secs(eta)} to go` : ''}. ${(rpIncome(G, V.me).total / 6 * 60).toFixed(0)} points a minute. Tab opens the tech tree.">🔬 ${esc(cur.name)} <small>${pct}%</small><i style="width:${pct}%"></i></button>`;
}
// your commander and their powers (N, M)
function cmdrPanel() {
  const el = $('#cmdr'), P = G.players[V.me], c = !V.all && !hidden(G, 'commander') && P.cmd && COMMANDERS[P.cmd.id];
  let html = '';
  if (c) {
    html = `<div class="cm-name" data-tip="<b>${esc(c.name)}</b>: ${esc(c.title)}<br>${esc(c.text)}<br><span class=muted>Level ${P.cmd.level}: perks up to that level are on.</span>">${c.icon} ${esc(c.name)} <small>L${P.cmd.level}</small></div>`;
    const all = c.powers;
    all.forEach((w, i) => {
      const have = powersOf(G, V.me).some(x => x.id === w.id), cd = powerCd(G, V.me, w.id), aiming = V.aim?.kind === 'power' && V.aim.id === w.id;
      html += `<button class="pw ${have ? '' : 'locked'} ${cd > 0 ? 'cooling' : ''} ${aiming ? 'on' : ''}" ${have ? `data-power="${w.id}"` : ''} data-tip="<b>${w.icon} ${esc(w.name)}</b>${have ? '' : ` <span class=bad>(commander level ${w.level})</span>`}<br>${esc(w.text.replace(/(\d+) rounds?/g, (m, n) => `${n * 12}s`).replace(/this turn/g, `for ${6}s`))}<br><span class=muted>Cooldown ${w.cooldown * 6}s</span>"><b>${'NM'[i]}</b> ${w.icon} ${esc(w.name)}<small>${!have ? `level ${w.level}` : cd > 0 ? `${Math.ceil(cd)}s` : 'ready'}</small>${cd > 0 && have ? `<i style="width:${(1 - cd / (w.cooldown * 6)) * 100}%"></i>` : ''}</button>`;
    });
  }
  if (el.innerHTML !== html) el.innerHTML = html;
  el.classList.toggle('hidden', !html);
}
// world events going on now
function eventsPanel() {
  if (hidden(G, 'world')) return;
  const el = $('#events'), list = [...(G.ev?.active || [])].filter(a => a.until > G.t);
  if (G.ev?.pending) list.unshift({ kind: G.ev.pending.kind, soon: G.ev.pending.at });
  const html = list.map(a => `<div data-tip="${esc(EVENTS[a.kind].desc)}">${EVENTS[a.kind].icon} ${EVENTS[a.kind].name} <small>${a.soon ? `in ${Math.ceil(a.soon - G.t)}s` : `${Math.ceil(a.until - G.t)}s left`}</small></div>`).join('');
  if (el.innerHTML !== html) el.innerHTML = html;
}
function selPanel() {
  const sel = selected(), el = $('#sel');
  let html;
  if (!sel.length) html = `<div class="muted">${V.all ? 'Click anything to see what it is.' : 'Nothing selected. Drag a box round your ships, or click a base. <b>Home</b>: your Admiralty.'}</div>`;
  else if (sel.length === 1) {
    const e = sel[0], P = G.players[e.team], own = mine(e), lt = looksLike(G, V.me, e), fake = lt !== e.type;
    const head = `<div class="sel-name"><span class="dot" style="background:${P.color}"></span>${esc(fake ? UNITS[lt].name : nameOf(e))} <span class="muted small">${own ? '' : esc(P.name)}</span></div>
      <div class="sel-hp"><div style="width:${e.hp / e.max * 100}%"></div></div><div class="small">❤ ${fake ? `${Math.ceil(e.hp / e.max * UNITS[lt].hp)} / ${UNITS[lt].hp}` : `${Math.ceil(e.hp)} / ${Math.round(e.max)}`}${e.kind === 'struct' && e.built < 1 ? ` · <b>building ${Math.round(e.built * 100)}%</b>` : ''}${own && e.lowSup ? ' · <b style="color:#ffb35c" title="Out of supply for 36s or more: 15% less damage. Sail back inside your claims or near a Supply Ship.">low on supplies</b>' : ''}</div>${e.kind === 'struct' && e.built < 1 && own && !G.units.some(u => u.order.site === e.id) ? '<div class="small" style="color:#ffd666">Nobody is building this. Select a worker and right-click it to finish it.</div>' : ''}`;
    let body = '';
    if (e.kind === 'unit') {
      const d = ud(G, e.team, lt);
      body = d.weapons.map(w => `<div class="small">${weaponLine(w)}</div>`).join('') + `<div class="small muted">⚓ ${d.supply} supply · speed ${d.speed.toFixed(1)} · sight ${d.sight}${d.armor ? ` · armor ${d.armor}` : ''}${d.submerged ? ' · submerged' : ''}${d.sonar ? ` · sonar ${d.sonar}` : ''}${own ? ` · ${e.order.type}` : ''}</div>`;
    } else if (e.type === 'base') {
      const dep = G.m.deposits.find(d => d.id === e.dep), lvl = BASE_LEVELS[e.level];
      body = `<div class="small">${e.capital ? 'Admiralty · ' : ''}${lvl.name} (level ${e.level}) · claim ${claimOf(G, e) * 2 + 1}×${claimOf(G, e) * 2 + 1} · platforms ${usedSlots(G, e)}/${slotsOf(G, e)}</div>
        ${e.blowUntil > G.t ? `<div class="small bad">🔥 Blown out: no oil for ${Math.ceil(e.blowUntil - G.t)}s</div>` : ''}
        ${dep ? `<div class="small">🛢 ${dep.type} deposit: ${dep.reserves > 0 ? `pumps ${PUMP[dep.type].toFixed(1)}/s · ${Math.floor(dep.reserves)} left` : '<span class="bad">dry</span>'}</div>` : ''}
        ${e.upgrading ? `<div class="small">⬆ Upgrading: ${Math.round(e.upgrading.t / e.upgrading.need * 100)}%</div>` : ''}
        ${own ? `<div class="small muted">${platsOf(G, e).map(p => esc(PLATS[p.type].name) + (p.built < 1 ? ' (building)' : '')).join(' · ') || 'No platforms yet: a worker builds them inside the claim.'}</div>` : ''}`;
    } else {
      const d = PLATS[e.type];
      body = `<div class="small">${esc(d.text || '')}</div>${d.gun ? `<div class="small">🎯 ${Math.round(d.gun.dmg)} dmg, range ${d.gun.range}</div>` : ''}`;
    }
    html = head + body;
  } else {
    const counts = {}; for (const e of sel) counts[e.type] = (counts[e.type] || 0) + 1;
    html = `<div class="sel-name">${sel.length} selected</div><div class="sel-list">${Object.entries(counts).map(([t, n]) => `<button class="pick" data-pick="${t}" title="Select just these">${n} × ${esc(UNITS[t]?.name || PLATS[t]?.name || 'Base')}</button>`).join('')}</div>`;
  }
  if (el.innerHTML !== html) el.innerHTML = html;
}
function cardPanel() {
  const sel = selected(), P = G.players[V.me], sup = supplyOf(G, V.me), us = myUnits(), ws = myWorkers(), yards = myYards();
  let html = '';
  if (V.all) html = '';
  else if (V.card === 'build' && ws.length) {
    const fc = foundingCost(G, V.me);
    html += `<button class="cmd ${P.money >= fc ? '' : 'dim'} ${V.place === 'base' ? 'on' : ''}" data-place="base" data-tip="<b>Oil Rig</b><br>Founds a new base on a free oil deposit: it pumps oil and claims the water round it for platforms.<br>${money(fc)} (each base costs more)"><span><b>O</b> Oil rig</span><small>${money(fc)}</small></button>`;
    for (const t of PLAT_ORDER) { const d = PLATS[t], open = platOk(G, V.me, t), cost = pd(G, V.me, t).cost; html += `<button class="cmd ${open && P.money >= cost ? '' : 'dim'} ${open ? '' : 'locked'} ${V.place === t ? 'on' : ''}" data-place="${t}" data-tip="${esc(platTip(t))}"><span><b>${BUILD_KEYS[t]}</b> ${esc(d.name)}</span><small>${open ? `${money(cost)}${d.needsLevel > 1 ? ` · L${d.needsLevel}` : ''}` : '🔒 research'}</small></button>`; }
    html += '<button class="cmd" data-menu="main"><b>Esc</b> Back</button>';
  } else {
    if (yards.length && !hidden(G, 'shipyard')) {
      const tab = V.yardTab === 'support' ? 'support' : 'war', nSup = roster('support').length;
      if (nSup) html += `<div class="yard-tabs"><button class="${tab === 'war' ? 'on' : ''}" data-yardtab="war">Warships</button><button class="${tab === 'support' ? 'on' : ''}" data-yardtab="support">Support (${nSup})</button><small class="muted"><b>G</b> switches</small></div>`;
      for (const t of roster()) {
        const d = ud(G, V.me, t), open = shipOk(G, V.me, t), ok = open && P.money >= d.cost && P.oil >= d.oil && sup.used + d.supply <= sup.cap;
        html += `<button class="cmd ${ok ? '' : 'dim'} ${open ? '' : 'locked'}" data-unit="${t}" data-tip="${esc(unitTip(t))}"><span><b>${UNITS[t].key}</b> ${esc(d.name)}</span><small>${open ? `${money(d.cost)} · 🛢${d.oil} · ⚓${d.supply * packN(t)}${packN(t) > 1 ? ` · ×${packN(t)}` : ''}` : '🔒 research'}</small></button>`;
      }
      html += `<div class="queue">${yards.map(y => y.queue.map((it, i) => `<button class="qi" data-yard="${y.id}" data-cancel="${i}" data-tip="Cancel (full refund)">${esc(UNITS[it.type].name)}<i style="width:${i ? 0 : it.t / UNITS[it.type].build * 100}%"></i></button>`).join('')).join('') || '<span class="muted small">Yard idle. Right-click the sea to set where new ships go.</span>'}</div>`;
    }
    const base = sel.length === 1 && sel[0].type === 'base' && mine(sel[0]) ? sel[0] : null;
    if (base && base.built >= 1) {
      const next = BASE_LEVELS[base.level + 1];
      if (next && !base.upgrading) {
        const needQ = base.level + 1 >= QUARTERS_NEEDED_FROM && !platsOf(G, base).some(p => p.type === 'quarters' && p.built >= 1), cost = upgradeCost(G, base);
        const needT = base.level + 1 > maxLevel(G, V.me) ? Object.values(TECH).find(t => t.unlocks.baseLevel === base.level + 1)?.name : null;
        html += `<button class="cmd ${P.money >= cost && !needQ && !needT ? '' : 'dim'} ${needT ? 'locked' : ''}" data-upgrade="${base.id}" data-tip="<b>Upgrade to ${next.name}</b><br>A bigger claim (if your Rig Engineering research allows), ${next.slots + (base.capital ? 1 : 0)} platform slots, a tougher rig.${needT ? `<br><span class=bad>🔒 Research ${esc(needT)} first.</span>` : ''}${needQ ? '<br><span class=bad>Needs a finished Crew Quarters in this base.</span>' : ''}"><span><b>U</b> Upgrade: ${next.name}</span><small>${needT ? '🔒 research' : money(cost)}</small></button>`;
      }
    }
    if (base?.blowUntil > G.t) html += `<button class="cmd" data-fix="${base.id}" data-tip="Pay to cap the blowout and get the rig pumping again now."><span>🔥 Fix blowout</span><small>$60</small></button>`;
    for (const a of abilitiesOf(sel)) {
      const ready = a.srcs.map(id => byId(G, id)).filter(e => e && !(e.cds[a.id] > 0)).length, cd = Math.min(...a.srcs.map(id => byId(G, id)?.cds[a.id] || 0));
      html += `<button class="cmd ${ready ? '' : 'dim'}" data-ability="${a.id}" data-tip="<b>${esc(a.name)}</b><br>${esc(abilityText(a))}${a.money ? ` $${a.money}` : ''}${a.oil ? ` + ${a.oil} oil` : ''}"><span><b>F</b> ${esc(a.name)}</span><small>${ready ? `${ready} ready` : `ready in ${Math.ceil(cd)}s`}</small></button>`;
    }
 if (!ws.length && myFounders().length && !hidden(G, 'build')) html += `<button class="cmd" data-place="base" data-tip="Found a new rig on a free oil deposit (${money(foundingCost(G, V.me))})."><span><b>O</b> Found a rig</span><small>${money(foundingCost(G, V.me))}</small></button>`;
    if (ws.length && !hidden(G, 'build')) html += '<button class="cmd" data-menu="build" data-tip="Build an oil rig (a new base) or a platform inside one of your claims."><span><b>B</b> Build…</span><small>rigs and platforms</small></button>';
    if (us.length) {
      if (us.some(u => UNITS[u.type].weapons.length)) html += '<button class="cmd" data-cmd="amove" data-tip="Go there, fighting anything met on the way."><b>A</b> Attack-move</button>';
      html += '<button class="cmd" data-cmd="stop"><b>S</b> Stop</button><button class="cmd" data-cmd="hold" data-tip="Stay put; still fire at anything in range."><b>H</b> Hold</button>';
    }
  }
  const el = $('#card');
  if (html !== cardSig) { el.innerHTML = html; cardSig = html; }
}
// tooltips: whatever data-tip is under the pointer (checked every refresh, since the panels redraw)
function tip() {
  const t = $('#tip'), c = V.client;
  const el = c && document.elementFromPoint(c.x, c.y)?.closest('[data-tip]');
  if (!el) { t.classList.add('hidden'); return; }
  const html = el.dataset.tip; if (t.innerHTML !== html) t.innerHTML = html;
  t.classList.remove('hidden');
  const r = el.getBoundingClientRect(), tw = t.offsetWidth, th = t.offsetHeight;
  t.style.left = Math.max(6, Math.min(window.innerWidth - tw - 6, r.left)) + 'px'; t.style.top = Math.max(6, r.top - th - 8) + 'px';
}
window.addEventListener('pointermove', () => tip());
function feed() {
  const fresh = G.msgs.splice(0);
  if (NETM.NET.role === 'host') logMsgs(G, fresh);
  for (const m of fresh) if (m.team === V.me || m.team < 0 || V.all) say(m.text, /destroyed|repossess|debt|captured|blew/.test(m.text) || (m.team === -2 && m.from !== V.me) ? 'bad' : /Research complete/.test(m.text) ? 'good' : '');
  const now = performance.now(); V.msgs = V.msgs.filter(m => now - m.t < (m.chat ? 12000 : 5500)).slice(-6);
  const html = V.msgs.map(m => (m.chat ? `<div class="chat"><b style="color:${m.color}">${esc(m.chat)}:</b> ${esc(m.text)}</div>` : `<div class="${m.cls}">${esc(m.text)}</div>`)).join('');
  const el = $('#msgs'); if (el.innerHTML !== html) el.innerHTML = html;
}
// under fire: a warning (and a ping on the minimap) when something of yours is hit by an attacker you can see
// (in sight or on radar), at most every few seconds. Hits from out of sight (artillery, strikes, mines, burning
// slicks, storms) don't warn: you find those on the map.
function underFire() {
  if (V.all) return;
  const hit = [...G.units, ...G.structs].filter(e => e.team === V.me && e.hitAt > (V.hitSeen || 0) && e.hitBy !== V.me && e.hitSrc != null && (() => { const a = byId(G, e.hitSrc); return a && seen(G, V.me, a); })());
  if (!hit.length) return;
  V.hitSeen = G.t;
  const now = performance.now();
  if (now - (V.lastAlert || 0) < 6000) return;
  const e = hit.find(e => !onScreen(e)) || null; if (!e) return;
  V.lastAlert = now; V.alerts = [...V.alerts.filter(a => now - a.t < 2500), { x: e.x, y: e.y, t: now }];
  V.alertAt = { x: e.x, y: e.y };
  const w = $('#warn'); w.innerHTML = `⚠ Under fire: your ${esc(nameOf(e))} <small>click to look</small>`; w.classList.remove('hidden');
  clearTimeout(V.warnT); V.warnT = setTimeout(() => w.classList.add('hidden'), 3500);
}
$('#warn').onclick = () => { if (V.alertAt) lookAt(V.alertAt.x, V.alertAt.y); $('#warn').classList.add('hidden'); };

// ---------- the end ----------
function checkOver() {
  if (V.over) return;
  if (G.camp) { if (G.over && G.camp.outcome) { V.over = true; setTimeout(() => showMissionResult(G, { retry: () => start() }), 400); } return; }
  const P = G.players[V.me];
  if (!V.all && P.out && !G.over && !V.outShown) { V.outShown = true; showOver('Defeat', 'Every one of your bases is gone.', true, award(true)); return; }
  if (!G.over) return;
  V.over = true;
  const W = G.players[G.winner], won = !V.all && (G.winner === V.me || P.allies.includes(G.winner));
  showOver(V.all ? `${W.name} wins` : won ? 'Victory' : 'Defeat', `${won ? 'You won' : `${W.name} won`}: ${G.how}. Time ${secs(G.t)}.`, false, award());
}
// commander XP, profile wins and skirmish achievements for the human seats (once per game and seat;
// online, each screen awards only its own seat to the profile in use there)
function award(onlyMe) {
  if (G.camp || V.all || G.cfg.scenario) return '';
  const sideWon = p => G.winner !== null && (G.winner === p || G.players[p].allies.includes(G.winner));
  const lines = [];
  const seats = NETM.NET.role || onlyMe ? [V.me] : G.players.filter(P => P.human).map(P => P.id);
  for (const p of seats) {
    const P = G.players[p]; if (!P?.human) continue;
    const profId = NETM.NET.role ? activeProfile()?.id : P.profile; if (!profId) continue;
    const st = { gameId: G.gameId, seed: G.cfg.seed, round: Math.floor(G.t / 12), winner: sideWon(p) ? p : -1,
      players: G.players.map(Q => ({ seat: Q.ai ? 'ai' : 'human', ai: Q.ai ? { difficulty: Q.difficulty } : null, faction: Q.side, commander: Q.cmd,
        stats: { captures: G.tally?.[Q.id]?.captures || 0 } })) };
    try {
      const r = awardGame(profId, st, p); if (!r) continue;
      earn(profId, skirmishAchievements(st, p, getProfile(profId)), r.commander);
      if (r.commander) lines.push(`+${r.xp} XP for ${COMMANDERS[r.commander].name}${r.after > r.before ? `: level ${r.after}!` : ''}`);
    } catch (e) { console.warn('award', e); }
  }
  return lines.join(' · ');
}
function showOver(title, text, canWatch, extra = '') {
  if (NETM.NET.role) { canWatch = canWatch && !CLIENT(); $('#again').classList.add('hidden'); if (NETM.NET.role === 'host' && G.over) NETM.clearSave(); }
  $('#over-title').textContent = title; $('#over-text').textContent = text + (extra ? `\n${extra}` : ''); $('#over-text').style.whiteSpace = 'pre-line';
  $('#over-title').className = /Victory/.test(title) ? 'good' : /Defeat/.test(title) ? 'bad' : '';
  $('#watch').classList.toggle('hidden', !canWatch);
  $('#over').classList.remove('hidden');
}
$('#again').onclick = () => { CFG = { ...CFG, seed: undefined }; start(); };
$('#watch').onclick = () => { V.all = true; V.sel.clear(); $('#over').classList.add('hidden'); };

// ---------- the loop ----------
let last = performance.now();
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000); last = now;
  if (!G) { netBar(); requestAnimationFrame(frame); return; } // (a player's screen waiting for the host's first snapshot)
  if (V.keepSel && G.units.length) { select(V.keepSel.filter(id => G.index.has(id))); V.keepSel = null; } // (back after the host came back: same selection)
  if (V.lookHome) { const hq = basesOf(G, V.me).find(b => b.capital); if (hq) { V.lookHome = false; lookAt(hq.x + 4, hq.y); select(G.units.filter(u => u.team === V.me && !UNITS[u.type].worker).map(u => u.id)); } }
  // scrolling: arrow keys and the screen edges
  const pan = 18 / V.cell * 60 * real;
  if (V.keys.has('ArrowLeft')) V.cam.x -= pan; if (V.keys.has('ArrowRight')) V.cam.x += pan;
  if (V.keys.has('ArrowUp')) V.cam.y -= pan; if (V.keys.has('ArrowDown')) V.cam.y += pan;
  if (V.screen && document.hasFocus() && !V.box && !mid) { const m = 8; if (V.screen.x < m) V.cam.x -= pan; if (V.screen.x > V.w - m) V.cam.x += pan; if (V.screen.y < m) V.cam.y -= pan; if (V.screen.y > V.h - m) V.cam.y += pan; }
  clampCam();
  if (CLIENT()) clientFrame(G, now, real);
  else if (!G.paused && !G.over && !R.talkPause(G)) {
    let left = real * G.speed;
    while (left > 0) {
      const dt = Math.min(1 / 30, left); left -= dt; step(G, dt);
      if (G.camp) R.tick(G, dt);
      for (const P of G.players) if (P.ai) aiStep(G, P.id, dt);
    }
    if (NETM.NET.role === 'host') tagFx(G);
  }
  if (!G.index) G.index = new Map([...G.units, ...G.structs].map(e => [e.id, e]));
  for (const id of [...V.sel]) if (!byId(G, id)) V.sel.delete(id);
  if (V.card === 'build' && !myWorkers().length) V.card = 'main';
  if (V.place && !myWorkers().length) V.place = null;
  render(V, G); renderMini(V, G, mini); hud(); feed(); underFire(); checkOver(); netBar();
  requestAnimationFrame(frame);
}
window.addEventListener('resize', () => { if (G) resize(); });

// ---------- saving (offline games and missions) ----------
// the autosave: every 30 seconds and when the page closes; a finished game's is dropped
const autoName = () => (G.camp ? `Mission: ${R.missionOf(G)?.title || G.camp.id}` : `${G.players.filter(P => !P.neutral).map(P => (P.side === 'tide' ? 'Free Tide' : 'Navy')).join(' vs ')} · ${G.cfg.size || 'small'} map`);
function autosave() {
  if (!G || NETM.NET.role) return;
  if (G.over) { if (!V.autoDropped) { V.autoDropped = true; deleteSave(AUTO); } return; }
  if (G.t < 5) return;
  saveGame(G, autoName(), 'auto');
}
setInterval(autosave, 30000);
addEventListener('beforeunload', autosave);
$('#m-save').onclick = () => {
  if (NETM.NET.role) { say('Online games are saved by the host automatically.', 'bad'); return; }
  const f = $('#m-saveform'), inp = $('#m-savename'); f.classList.toggle('hidden'); inp.value = `${autoName()} · ${secs(G.t)}`; inp.focus(); inp.select();
};
const saveNow = () => { const r = saveGame(G, $('#m-savename').value.trim() || autoName(), 'manual'); say(r.ok ? 'Saved.' : r.why, r.ok ? '' : 'bad'); $('#m-saveform').classList.add('hidden'); };
$('#m-saveok').onclick = saveNow;
$('#m-savename').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') saveNow(); if (e.key === 'Escape') $('#m-saveform').classList.add('hidden'); });

// ---------- online ----------
function netBar() {
  if (!NETM.NET.role) return;
  let bar = $('#netbar'); if (!bar) { bar = document.createElement('div'); bar.id = 'netbar'; bar.className = 'netbar'; document.body.appendChild(bar); bar.addEventListener('pointerdown', e => { if (e.target.closest('[data-netstart]')) NETM.startNow(); }); }
  let dots = $('#netdots'); if (!dots) { dots = document.createElement('span'); dots.id = 'netdots'; dots.className = 'netdots'; $('#res').after(dots); }
  // (the message and the buttons are kept apart, so a countdown ticking doesn't redraw a button under the cursor)
  const html = NETM.barHtml(), cut = html.search(/<(button|a) /), msg = cut < 0 ? html : html.slice(0, cut), btns = cut < 0 ? '' : html.slice(cut);
  if (!bar.firstChild) bar.innerHTML = '<span class="nb-msg"></span><span class="nb-btns"></span>';
  const [m1, m2] = bar.children; if (m1._h !== msg) m1.innerHTML = m1._h = msg; if (m2._h !== btns) m2.innerHTML = m2._h = btns;
  bar.classList.toggle('hidden', !html);
  const d = G ? NETM.presenceHtml() : ''; if (dots._h !== d) dots.innerHTML = dots._h = d;
  if (G) { G.hostWait = NETM.hostPaused(); $('#paused').classList.toggle('hidden', !G.paused || CLIENT() || NETM.hostPaused() || !$('#menu').classList.contains('hidden')); }
}
function openChat() {
  let box = $('#chatin');
  if (!box) {
    box = document.createElement('input'); box.id = 'chatin'; box.className = 'chatin'; box.maxLength = 200; box.placeholder = 'Say something to everyone (Enter to send, Esc to cancel)';
    document.body.appendChild(box);
    box.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = box.value.trim(); if (t) NETM.sayChat(t); box.value = ''; box.blur(); box.classList.add('hidden'); }
      if (e.key === 'Escape') { box.value = ''; box.blur(); box.classList.add('hidden'); }
    });
  }
  box.classList.remove('hidden'); box.focus();
}
const chatLine = line => V.msgs.push({ t: performance.now(), chat: line.name, color: line.color, text: line.text });
const netHooks = { say: (t, c) => say(t, c), chat: chatLine, bar: () => netBar() };
function boot() {
  const O = CFG.online;
  // a saved game (Load game on the menu page)
  if (CFG.load) {
    const g = loadGame(CFG.load);
    if (!g) { location.href = 'index.html'; return; }
    CFG = g.camp ? { mission: g.camp.id, choices: g.camp.choices } : { ...g.cfg, seed: undefined }; // (what Restart starts)
    if (CFG.mission) $('#m-restart').textContent = '↻ Restart the mission';
    start(g, true); return;
  }
  if (!O) { start(); return; }
  document.body.classList.add('online', O.role === 'host' ? 'net-host' : 'net-client');
  if (O.role === 'host') {
    let g = NETM.resumeSaved(O.gameId);
    if (!g && O.resume) { location.href = 'index.html'; return; }
    if (!g) { const { online, ...cfg } = CFG; g = newMatch(cfg); g.online = { code: O.code, gameId: O.gameId, hostSeat: O.hostSeat ?? 0, seats: O.seats }; }
    else { g.online.code = O.code; say('Back in the game: everyone else is reconnecting.'); }
    CFG = { ...CFG, online: { ...O, gameId: g.online.gameId, seats: g.online.seats } };
    try { sessionStorage.setItem('lrs-rts', JSON.stringify({ online: { role: 'host', code: O.code, gameId: g.online.gameId, resume: true } })); } catch { /* */ } // (a reload resumes)
    start(g);
    NETM.hostGame(G, O.code, netHooks).catch(err => { say(`Couldn't host the game: ${err.message}`, 'bad'); });
    return;
  }
  NETM.joinRts(O.code, { ...netHooks,
    init: g => { const keep = G && { cam: { ...V.cam }, cell: V.cell, groups: V.groups, sel: [...V.sel] }; start(g); if (keep) { V.cam = keep.cam; V.cell = keep.cell; V.groups = keep.groups; clampCam(); V.keepSel = keep.sel; } else V.lookHome = true; },
    fatal: msg => { NETM.NET.endMsg = msg; netBar(); },
  });
}
boot();
requestAnimationFrame(frame);
window.__rts = { get G() { return G; }, V, start, cfg: () => CFG, R, NET: NETM.NET, act: { order: (ids, o) => doOrder(ids, o), queue: (y, t) => doQueue(y, t) } }; // (for testing)

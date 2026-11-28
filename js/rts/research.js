// ============================================================
// RTS · the research screen (Tab): a round tech tree growing out of the faction in the middle (icon tiles,
// gold lines from what you've researched, hover for what a tech does with everything it needs lit up
// green). Click a tech on a gold line to research it now, any other to queue it with everything it needs.
// The game keeps running while it's open (Space still pauses).
// ============================================================
import { BRANCHES, FUNDING, TECH, TECHS } from '../data/research.js';
import { FACTIONS } from '../data/factions.js';
import { PLATFORMS, BASE_LEVELS } from '../data/bases.js';
import { SHIPS, forFaction } from '../data/ships.js';
import { status, has, mineOf, techCost, rpIncome, etaOf, setResearch, queueResearch, dequeueResearch, setFunding } from './tech.js';
import { TURN, HP_K } from './data.js';

const STAT_NAMES = { move: 'speed', hp: 'HP', sight: 'sight', armor: 'armor', oil: 'oil cost', cost: 'cost', build: 'build time', sonar: 'sonar', jam: 'jamming', upkeepMult: 'upkeep' };
// (what each player-wide research effect does in the real-time game; "—" = not in the real-time game yet)
const PLAYER_TEXT = {
  oilCap: v => `+${v * 3} oil storage`, sellMult: v => `oil sells for ${Math.round((v - 1) * 100)}% more`, priceDropMult: v => `selling drops the price ${Math.round((1 - v) * 100)}% slower`, forecast: () => 'the market shows its next move 10s early',
  upkeepMult: v => `${Math.round((1 - v) * 100)}% less ship upkeep`, surveyRadius: v => `workers see +${v} further`, rigRate: v => `every rig pumps +${(v * 2 / TURN).toFixed(2)}/s`,
  reservesMult: v => `new rigs tap ${Math.round((v - 1) * 100)}% more oil`, 
  claimRadius: v => `bigger base claims (+${v} radius)`, slots: v => `+${v} platform slot${v > 1 ? 's' : ''} per base`,
  platformCostMult: v => `platforms cost ${Math.round((1 - v) * 100)}% less`, platformHpMult: v => v >= 1 ? `platforms +${Math.round((v - 1) * 100)}% HP` : `platforms ${Math.round((1 - v) * 100)}% less HP`,
  platformUpkeepMult: v => (v === 0 ? 'no platform upkeep' : `platform upkeep −${Math.round((1 - v) * 100)}%`), baseCostMult: v => `new bases and upgrades cost ${Math.round((1 - v) * 100)}% less`,
  rp: v => `+${v * 10} research a minute`, heal: v => `ships in your claims heal ${Math.round(v * HP_K / TURN)} HP a second`, baseSight: v => `bases and platforms see +${v} further`,
  stealth: v => `enemies must come ${v} square closer to see your ships`, flashExact: () => 'enemies that fire on you stay in sight 4s longer',
  platformRange: v => `gun platforms +${v} range`, platformRepair: v => `platforms repair ${Math.round(v * HP_K / TURN)} HP a second`,
  deepLayers: v => `dry rigs drill ${v} layer${v > 1 ? 's' : ''} deeper`, pumpBonus: v => `Pump Stations pump more (+${(v / TURN).toFixed(2)}/s)`,
  tideRadius: v => `the Tide reaches +${v} further`, tideMax: v => `the Tide grows +${v} bigger`, tideHeal: v => `ships on the Tide heal +${Math.round(v * HP_K / TURN)} HP a second`,
  tideMove: v => `ships on the Tide sail faster (+${v * 0.4} speed)`, tideSpeed: v => `ships on the Tide get +${v} speed`, offTideSpeed: v => `ships off the Tide get +${v} speed`,
  tideShip: v => `Leviathans spread the Tide +${v}`, packBonus: v => `Skiff Packs launch ${v} more boat${v > 1 ? 's' : ''}`, plunderMult: v => `plunder worth ${Math.round((v - 1) * 100)}% more`,
  plunderRange: v => `plunder collected from ${v} squares further`, boardShare: v => `board ships at ${Math.round((1 / 3 + v) * 100)}% HP or less`,
};
const turnsToSecs = t => t.replace(/(\d+) turns?/g, (m, n) => `${n * TURN}s`);

export function techSummary(t, side) {
  if (t.text) return turnsToSecs(t.text);
  const parts = [];
  for (const e of t.effects) {
    if (e.ship) {
      const who = { all: 'all ships', light: 'light ships', escort: 'escorts', sub: 'subs', capital: 'capital ships', support: 'support ships' }[e.ship] || SHIPS[e.ship]?.name;
      const k = { build: TURN * 0.9, move: 0.6, hp: HP_K, armor: 4 }[e.stat] || 1, n = Math.round(e.add * k * 10) / 10;
      parts.push(e.add ? `${who} ${e.add > 0 ? '+' : ''}${n}${e.stat === 'build' ? 's' : ''} ${STAT_NAMES[e.stat]}` : `${who} ${STAT_NAMES[e.stat]} ×${e.mult}`);
    } else if (e.weapon) {
      const who = { all: 'all weapons', gun: 'guns', torpedo: 'torpedoes', missile: 'missiles', air: 'airstrikes', depth: 'depth charges', scan: 'scans', fire: 'fireships' }[e.weapon];
      parts.push(`${who} +${e.add} ${e.stat === 'dmg' ? 'damage' : e.stat}`);
    } else if (e.player) parts.push(PLAYER_TEXT[e.player]?.(e.add ?? e.mult) || e.player);
  }
  const u = t.unlocks;
  const ships = (u.ships || []).filter(s => forFaction(s, side));
  if (ships.length) parts.push('unlocks ' + ships.map(s => SHIPS[s].name).join(', '));
  if (u.platforms) parts.push('platforms: ' + u.platforms.map(k => PLATFORMS[k].name).join(', '));
  if (u.baseLevel) parts.push(`upgrade bases to ${BASE_LEVELS[u.baseLevel].name}`);
  return parts.join('; ');
}

// ---------- icons ----------
const PLATFORM_ICON = { lab: '🔬', pump: '⛽', gun: '🔫', radar: '📡', drydock: '🛠️', refinery: '🏭', helipad: '🚁', aa: '🎯', cruise: '🚀',
  airbase: '🛩️', missile: '🚀', fusion: '⚛️', quarters: '🏠', wellhead: '🛢️', storage: '🛢️' };
const SHIP_STAT_ICON = { move: '⚡', hp: '❤️', armor: '🛡️', sight: '👁️', oil: '⛽', cost: '💲', build: '⏱️', sonar: '🔊', jam: '📻' };
const WEAPON_STAT_ICON = { dmg: '💥', range: '🎯', shots: '🔁' };
const PLAYER_ICON = { oilCap: '🛢️', sellMult: '💰', priceDropMult: '📈', forecast: '🔮', upkeepMult: '💵', surveyRadius: '🔍', rigRate: '⛽', reservesMult: '🛢️',
  portRange: '⚓', claimRadius: '📐', slots: '🧩', platformCostMult: '💲', platformHpMult: '🧱', platformUpkeepMult: '💵', baseCostMult: '🏗️',
  rp: '🧪', heal: '➕', baseSight: '👁️', stealth: '🌫️', flashExact: '🔦', platformRange: '🎯', platformRepair: '🔧', deepLayers: '⛏️', pumpBonus: '⛽' };
export function techIcon(t) {
  const u = t.unlocks;
  if (t.branch === 'future') return '⚛️';
  if (u.ships && t.branch !== 'prop' && t.branch !== 'drill') return SHIPS[u.ships[0]].cls === 'sub' ? '🌊' : SHIPS[u.ships[0]].cls === 'capital' ? '⚓' : '🚢';
  if (u.platforms) return PLATFORM_ICON[u.platforms[0]] || '🏗️';
  if (u.baseLevel) return '🏗️';
  if (u.port) return '⚓';
  const e = t.effects[0];
  if (!e) return BRANCHES[t.branch].icon;
  if (e.ship) return SHIP_STAT_ICON[e.stat] || '🚢';
  if (e.weapon) return e.weapon === 'scan' ? '📡' : WEAPON_STAT_ICON[e.stat] || '💥';
  return PLAYER_ICON[e.player] || BRANCHES[t.branch].icon;
}
const secs = s => (s === Infinity ? 'no research coming in' : s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.ceil(s)}s`);

// ---------- layout: a round tree ----------
// The faction sits in the middle. Each tech hangs off one tech it needs in its own branch (the furthest out if
// there's a choice), so the branches fan out from the core like a tree; a tech that needs only other branches'
// techs grows straight off the core. Lines never cross branches: what else a tech needs lights up green on hover.
// Each subtree gets a slice of the circle sized by how many techs end in it; deeper techs sit further out.
const NODE = 30, CORE = 64, HUB = 38, OPEN_ZOOM = 0.75;
const trees = {};
function treeFor(G, team, side) {
  const key = side + ':' + team;
  if (trees[key]) return trees[key];
  const order = Object.keys(BRANCHES);
  const list = TECHS.filter(t => (!t.faction || t.faction === side) && !t.polar);
  const ids = new Set(list.map(t => t.id));
  const reqs = id => [...new Set(TECH[id].req.map(q => mineOf(G, team, q)).filter(q => ids.has(q)))];
  const depth = {}, parent = {};
  const dep = id => {
    if (depth[id] != null) return depth[id];
    depth[id] = 1; // (guards a loop)
    const rs = reqs(id);
    if (!rs.length) { parent[id] = null; return (depth[id] = 1); }
    // (only a tech in its own branch: one that needs only other branches' techs grows straight off the core)
    const same = rs.filter(q => TECH[q].branch === TECH[id].branch);
    if (!same.length) { parent[id] = null; return (depth[id] = 1); }
    const best = same.reduce((a, q) => (dep(q) > dep(a) ? q : a), same[0]);
    parent[id] = best; return (depth[id] = dep(best) + 1);
  };
  list.forEach(t => dep(t.id));
  // one spoke per branch: the core → the branch's hub → the techs that need nothing else in that branch
  const br = id => (id.startsWith('hub:') ? id.slice(4) : TECH[id].branch);
  const hubs = order.filter(b => list.some(t => t.branch === b)).map(b => 'hub:' + b);
  for (const h of hubs) { depth[h] = 1; parent[h] = null; }
  for (const t of list) { depth[t.id] += 1; if (!parent[t.id]) parent[t.id] = 'hub:' + t.branch; }
  const kids = { core: [...hubs] };
  for (const t of list) (kids[parent[t.id]] ||= []).push(t.id);
  const bi = id => order.indexOf(br(id));
  kids.core.sort((a, b) => bi(a) - bi(b));
  for (const k in kids) if (k !== 'core') kids[k].sort((a, b) => bi(a) - bi(b));
  const weight = {};
  const w = id => (weight[id] ??= Math.max(1, (kids[id] || []).reduce((a, c) => a + w(c), 0)));
  // the core's children: a little gap between branches
  const GAP = 1.2;
  const total = kids.core.reduce((a, c) => a + w(c), 0) + GAP * kids.core.length;
  const ang = {};
  const place = (id, a0, a1) => {
    ang[id] = (a0 + a1) / 2;
    const cs = kids[id] || []; const sum = cs.reduce((a, c) => a + w(c), 0); let a = a0;
    for (const c of cs) { const span = (a1 - a0) * w(c) / sum; place(c, a, a + span); a += span; }
  };
  { let a = -Math.PI / 2; const per = Math.PI * 2 / total;
    kids.core.forEach(c => { place(c, a, a + w(c) * per); a += (w(c) + GAP) * per; }); }
  // start on rings, then let it settle like the reference: lines pull to a set length, tiles push each
  // other apart, and a tech always stays further out than the one it hangs off (worked out once, same every time)
  const L = 96, pos = {};
  const nodes = [...hubs, ...list.map(t => t.id)];
  for (const id of nodes) { const r = 80 + (depth[id] - 1) * L; pos[id] = { x: Math.cos(ang[id]) * r, y: Math.sin(ang[id]) * r }; }
  const core = { x: 0, y: 0 }, at = id => (id ? pos[id] : core);
  for (let it = 0; it < 260; it++) {
    const f = {}; for (const id of nodes) f[id] = { x: 0, y: 0 };
    const heat = 1 - it / 260;
    for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
      const A = pos[nodes[a]], B = pos[nodes[b]]; let dx = A.x - B.x, dy = A.y - B.y, d = Math.hypot(dx, dy) || 0.01;
      if (d > 240) continue;
      const k = 5200 / (d * d); dx /= d; dy /= d;
      f[nodes[a]].x += dx * k; f[nodes[a]].y += dy * k; f[nodes[b]].x -= dx * k; f[nodes[b]].y -= dy * k;
    }
    for (const id of nodes) {
      const P = at(parent[id]), C = pos[id]; let dx = C.x - P.x, dy = C.y - P.y; const d = Math.hypot(dx, dy) || 0.01;
      const want = parent[id] ? L : 95, k = (d - want) * 0.12; dx /= d; dy /= d;
      f[id].x -= dx * k; f[id].y -= dy * k;
      if (parent[id]) { f[parent[id]].x += dx * k * 0.5; f[parent[id]].y += dy * k * 0.5; }
      // (outwards from the core: keeps the tree growing away from the middle)
      const r = Math.hypot(C.x, C.y) || 1, pr = Math.hypot(P.x, P.y);
      if (r < pr + L * 0.6) { f[id].x += C.x / r * 2; f[id].y += C.y / r * 2; }
      // and away from the faction tile itself
      if (r < 90) { f[id].x += C.x / r * (90 - r) * 0.3; f[id].y += C.y / r * (90 - r) * 0.3; }
    }
    const cap = 2 + 10 * heat;
    for (const id of nodes) { const v = f[id], m = Math.hypot(v.x, v.y); const s = m > cap ? cap / m : 1; pos[id].x += v.x * s; pos[id].y += v.y * s; }
  }
  // last: push apart any two tiles still closer than MIN (and keep them off the faction tile)
  const MIN = 84; // (centre to centre: about a tile's width of clear water between any two)
  for (let it = 0; it < 200; it++) {
    let moved = false;
    for (let a = 0; a < nodes.length; a++) {
      const A = pos[nodes[a]];
      for (let b = a + 1; b < nodes.length; b++) {
        const B = pos[nodes[b]]; let dx = A.x - B.x, dy = A.y - B.y; const d = Math.hypot(dx, dy) || 0.01;
        if (d >= MIN) continue;
        const push = (MIN - d) / 2 + 0.5; dx /= d; dy /= d; A.x += dx * push; A.y += dy * push; B.x -= dx * push; B.y -= dy * push; moved = true;
      }
      const r = Math.hypot(A.x, A.y) || 1; if (r < CORE + NODE) { A.x *= (CORE + NODE) / r; A.y *= (CORE + NODE) / r; moved = true; }
    }
    if (!moved) break;
  }
  const R = Math.max(...Object.values(pos).map(p => Math.hypot(p.x, p.y))) + NODE;
  const xs = [0, ...Object.values(pos).map(p => p.x)], ys = [0, ...Object.values(pos).map(p => p.y)], pad = NODE;
  const bbox = { x0: Math.min(...xs) - pad + R, x1: Math.max(...xs) + pad + R, y0: Math.min(...ys) - pad + R, y1: Math.max(...ys) + pad + R }; // (in the world's pixels)
  trees[key] = { list, hubs, parent, depth, pos, R, reqs, bbox };
  { const ps = Object.values(pos); let m = Infinity; for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) m = Math.min(m, Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y)); trees[key].minGap = m; }
  return trees[key];
}

// ---------- the screen ----------
// R = { G, team, say }: the match, whose research, and how to show a message
let R = null, hover = null, sig = '', built = '';
const view = { x: 0, y: 0, k: 1, fit: true };
const el = () => document.getElementById('research');
export const researchOpen = () => !el().classList.contains('hidden');
export function openResearch(ctx) { R = ctx; el().classList.remove('hidden'); sig = ''; built = ''; view.fit = true; renderResearch(true); }
export function closeResearch() { el().classList.add('hidden'); el().querySelector('.rs-tip')?.classList.add('hidden'); }

export function renderResearch(force) {
  if (!R || !researchOpen()) return;
  const { G, team } = R, P = G.players[team], r = P.research, side = P.side, inc = rpIncome(G, team);
  const T = treeFor(G, team, side);
  if (built !== side + ':' + team) buildTree(T, side);
  const s = JSON.stringify([r.current, Math.floor((r.progress[r.current] || 0)), r.queue, Object.keys(r.done).length, r.funding, inc.total]);
  if (!force && s === sig) return; sig = s;
  const cur = r.current ? TECH[r.current] : null;
  const queueHtml = r.queue.length ? r.queue.map((id, i) => `<span class="q-item">${techIcon(TECH[id])} ${i + 1}. ${TECH[id].name} <button class="ghost tiny" data-dequeue="${id}" title="Remove">×</button></span>`).join('') : '<span class="muted small">Empty. Click a grey tech to queue it with everything it needs.</span>';
  el().querySelector('.rs-top').innerHTML = `
    <div class="rs-head">
      <div><h2>🔬 Research</h2>
        <div class="muted small">The game keeps running (Space pauses). Hover a tech to see what it does: what it needs lights up <b style="color:#7fd17a">green</b>. Click a tech whose line is <b style="color:#d8b25a">gold</b> to research it, or any other to queue it with everything it needs. Drag to move, scroll to zoom, double-click to see it all.</div></div>
      <button class="primary" data-close-research>Close (Tab)</button>
    </div>
    <div class="rs-bar">
      <div><b>Now:</b> ${cur ? `${techIcon(cur)} ${cur.name} · ${Math.floor(r.progress[cur.id] || 0)}/${techCost(cur.id)} · ${secs(etaOf(G, team))}` : '<span style="color:#ffd666">nothing: pick a tech</span>'}</div>
      <div><b>Research:</b> ${(inc.total / TURN * 60).toFixed(0)}/min <span class="muted small">(Admiralty ${inc.admiralty}, labs ${inc.labs}, funding ${inc.funding}${inc.bonus ? `, bonus ${inc.bonus}` : ''})</span></div>
      <div class="fund"><b>Funding:</b> <button data-fund="-2">−</button> ${r.funding || 0} <button data-fund="2">+</button> <span class="muted small">$${((r.funding || 0) * FUNDING.costPerRp / TURN).toFixed(1)}/s</span></div>
    </div>
    <div class="rs-queue"><b>Queue:</b> ${queueHtml}</div>`;
  paint(T);
  if (hover) highlight(hover);
}

// the tree's tiles and lines, built once per side (paint() then only changes their colours)
function buildTree(T, side) {
  built = side + ':' + (R?.team ?? '');
  const S = T.R * 2, c = T.R, F = FACTIONS[side] || {};
  const lines = T.list.map(t => { const p = T.parent[t.id], a = p ? T.pos[p] : { x: 0, y: 0 }, b = T.pos[t.id];
    return `<line data-line="${t.id}" x1="${a.x + c}" y1="${a.y + c}" x2="${b.x + c}" y2="${b.y + c}"/>`; }).join('');
  const hubLines = T.hubs.map(h => `<line class="on" x1="${c}" y1="${c}" x2="${T.pos[h].x + c}" y2="${T.pos[h].y + c}"/>`).join('');
  const hubTiles = T.hubs.map(h => { const B = BRANCHES[h.slice(4)]; return `<div class="rs-hub" title="${esc(B.name)}" style="left:${T.pos[h].x + c - HUB / 2}px;top:${T.pos[h].y + c - HUB / 2}px;width:${HUB}px;height:${HUB}px">${B.icon}</div>`; }).join('');
  const tiles = T.list.map(t => `<button class="node" data-tech="${t.id}" aria-label="${esc(t.name)}" style="left:${T.pos[t.id].x + c - NODE / 2}px;top:${T.pos[t.id].y + c - NODE / 2}px">
    <span class="n-icon">${techIcon(t)}</span><span class="n-q"></span><span class="n-prog"></span></button>`).join('');
  el().innerHTML = `<div class="rs-top"></div>
    <div class="rs-tree"><div class="rs-world" style="width:${S}px;height:${S}px">
      <svg class="rs-lines" width="${S}" height="${S}">${hubLines}${lines}</svg>${hubTiles}
      <div class="rs-core" style="left:${c - CORE / 2}px;top:${c - CORE / 2}px;width:${CORE}px;height:${CORE}px"><span>${F.icon || ''}</span><b>${esc(F.name || side)}</b></div>
      ${tiles}</div></div>
    <div class="rs-tip hidden"></div>`;
  view.fit = true;
}
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

function paint(T) {
  const { G, team } = R, r = G.players[team].research, root = el();
  const st = {}; for (const t of T.list) st[t.id] = status(G, team, t.id);
  for (const t of T.list) {
    const n = root.querySelector(`[data-tech="${t.id}"]`); if (!n) continue;
    const qi = r.queue.indexOf(t.id), pct = st[t.id] === 'done' ? 0 : Math.round((r.progress[t.id] || 0) / techCost(t.id) * 100);
    n.className = `node ${st[t.id]} ${r.current === t.id ? 'current' : ''} ${qi >= 0 ? 'queued' : ''}`;
    n.querySelector('.n-q').textContent = qi >= 0 ? qi + 1 : '';
    const bar = n.querySelector('.n-prog'); bar.style.width = pct > 0 ? `${Math.min(100, pct)}%` : '0';
    const p = T.parent[t.id];
    root.querySelector(`[data-line="${t.id}"]`)?.setAttribute('class', !p || p.startsWith('hub:') || st[p] === 'done' ? 'on' : 'off');
  }
  fitView();
}

// ---------- moving round the tree ----------
function applyView() { const w = el().querySelector('.rs-world'); if (w) w.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`; }
function fitView(force) {
  const box = el().querySelector('.rs-tree'), T = R && treeFor(R.G, R.team, R.G.players[R.team].side);
  if (!box || !T) return;
  if (view.fit || force) {
    const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
    const bb = T.bbox, bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0;
    // (opening: close enough to read the tiles, centred on the faction; drag round it. Double-click: all of it)
    const all = Math.min(2, Math.min(W / bw, H / bh));
    if (force || all >= OPEN_ZOOM) { view.k = all; view.x = (W - bw * view.k) / 2 - bb.x0 * view.k; view.y = (H - bh * view.k) / 2 - bb.y0 * view.k; }
    else { view.k = OPEN_ZOOM; view.x = W / 2 - T.R * view.k; view.y = H / 2 - T.R * view.k; }
    view.fit = false;
  }
  applyView();
}
let drag = null;
function zoomAt(px, py, f) {
  const k = Math.max(0.2, Math.min(3, view.k * f)); f = k / view.k;
  view.x = px - (px - view.x) * f; view.y = py - (py - view.y) * f; view.k = k; applyView();
}

function ancestors(id) {
  const out = new Map(), { G, team } = R;
  const walk = (x, direct) => { for (const q0 of TECH[x].req) { const q = mineOf(G, team, q0); if (!out.has(q) || direct) out.set(q, out.get(q) || direct); walk(q, false); } };
  walk(id, true); return out;
}
const STATUS_TEXT = { done: '<span style="color:#e8c25a">✓ Researched</span>', available: '<span style="color:#9fd0ff">Ready: click to research</span>',
  blocked: '<span class="muted">Click to queue it with everything it needs</span>', locked: '<span style="color:#f09595">✖ Closed to you: you chose another doctrine</span>' };
function highlight(id) {
  const root = el();
  root.querySelectorAll('.node.req, .node.req-direct, .node.rival, .node.hover').forEach(n => n.classList.remove('req', 'req-direct', 'rival', 'hover'));
  const tip = root.querySelector('.rs-tip');
  if (!id) { tip?.classList.add('hidden'); return; }
  const { G, team } = R, t = TECH[id], anc = ancestors(id), T = treeFor(G, team, G.players[team].side);
  for (const [q, direct] of anc) root.querySelector(`[data-tech="${q}"]`)?.classList.add('req', ...(direct ? ['req-direct'] : []));
  if (t.doctrine) for (const o of TECHS) if (o.doctrine === t.doctrine && o.id !== id) root.querySelector(`[data-tech="${o.id}"]`)?.classList.add('rival');
  const node = root.querySelector(`[data-tech="${id}"]`); node?.classList.add('hover');
  if (!node || !tip) return;
  const st = status(G, team, id), rivals = t.doctrine ? TECHS.filter(o => o.doctrine === t.doctrine && o.id !== id) : [];
  const rate = rpIncome(G, team).total / TURN;
  tip.innerHTML = `<div class="tip-title">${techIcon(t)} ${t.name}</div>
    <div class="muted small">${BRANCHES[t.branch].icon} ${BRANCHES[t.branch].name} · ${techCost(id)} pts${rate > 0 && st !== 'done' ? ` · about ${secs((techCost(id) - (R.G.players[team].research.progress[id] || 0)) / rate)} on its own` : ''}</div>
    <div class="tip-text">${techSummary(t, G.players[team].side)}</div>
    ${t.req.length ? `<div class="tip-needs"><b>Needs:</b> ${t.req.map(q0 => mineOf(G, team, q0)).map(q => `<span class="${has(G, team, q) ? 'ok' : 'no'}">${has(G, team, q) ? '✓' : '✗'} ${TECH[q].name}</span>`).join(' ')}</div>` : ''}
    ${rivals.length ? `<div class="small" style="color:#f0b48a">⚖ Doctrine: researching this closes ${rivals.map(o => o.name).join(', ')} for good.</div>` : ''}
    <div class="small" style="margin-top:4px">${STATUS_TEXT[st] || ''}</div>`;
  tip.classList.remove('hidden');
  const b = node.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = b.right + 12, y = b.top;
  if (x + tw > innerWidth - 8) x = b.left - tw - 12;
  if (y + th > innerHeight - 8) y = innerHeight - th - 8;
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
}

const root = el();
root?.addEventListener('pointerdown', e => {
  if (!R) return;
  const { G, team, say } = R, b = e.target.closest('button');
  if (!b) { if (e.target.closest('.rs-tree') && e.button === 0) { drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; root.querySelector('.rs-tree').classList.add('dragging'); } return; }
  if (b.dataset.closeResearch !== undefined) return closeResearch();
  // (online, a player's screen also sends each change to the host: R.net)
  if (b.dataset.fund) { setFunding(G, team, (G.players[team].research.funding || 0) + +b.dataset.fund); R.net?.({ k: 'fund', rp: G.players[team].research.funding }); return renderResearch(true); }
  if (b.dataset.dequeue) { dequeueResearch(G, team, b.dataset.dequeue); R.net?.({ k: 'research', how: 'drop', id: b.dataset.dequeue }); return renderResearch(true); }
  const id = b.dataset.tech; if (!id) return;
  const st = status(G, team, id);
  const r = st === 'available' ? setResearch(G, team, id) : st === 'blocked' ? queueResearch(G, team, id) : { ok: false, why: st === 'done' ? 'Already researched.' : 'Closed to you.' };
  if (!r.ok) say(r.why, 'bad'); else R.net?.({ k: 'research', how: st === 'available' ? 'set' : 'queue', id });
  renderResearch(true);
});
addEventListener('pointermove', e => { if (!drag) return; view.x = drag.vx + e.clientX - drag.x; view.y = drag.vy + e.clientY - drag.y; applyView(); root?.querySelector('.rs-tip')?.classList.add('hidden'); });
addEventListener('pointerup', () => { if (drag) { drag = null; root?.querySelector('.rs-tree')?.classList.remove('dragging'); } });
root?.addEventListener('wheel', e => {
  const box = e.target.closest('.rs-tree'); if (!box) return;
  e.preventDefault(); const b = box.getBoundingClientRect();
  zoomAt(e.clientX - b.left, e.clientY - b.top, Math.exp(-e.deltaY * 0.0015)); root.querySelector('.rs-tip')?.classList.add('hidden');
}, { passive: false });
root?.addEventListener('dblclick', e => { if (e.target.closest('.rs-tree') && !e.target.closest('button')) fitView(true); });
addEventListener('resize', () => { if (R && researchOpen()) { view.fit = true; fitView(); } });
root?.addEventListener('mouseover', e => { const id = e.target.closest('[data-tech]')?.dataset.tech || null; if (id !== hover) { hover = id; highlight(id); } });
root?.addEventListener('mouseleave', () => { hover = null; highlight(null); });

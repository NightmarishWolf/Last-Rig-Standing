// RTS · pathfinding: A* over the squares a ship of its size fits in, then the corners pulled
// tight (any waypoint it can see past gets dropped), so ships sail in straight lines, not staircases.
import { clrAt } from './map.js';

const ok = (m, x, y, need) => clrAt(m, x, y) >= need;
// a straight run from a to b stays in water this ship fits in
export function clearLine(m, ax, ay, bx, by, need) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(d / 0.25));
  for (let i = 0; i <= n; i++) { const t = i / n; if (!ok(m, ax + (bx - ax) * t, ay + (by - ay) * t, need)) return false; }
  return true;
}
// the nearest square this ship fits in (for a goal on land or in a channel too tight for it)
export function nearestOpen(m, x, y, need) {
  const cx = Math.max(0, Math.min(m.W - 1, x | 0)), cy = Math.max(0, Math.min(m.H - 1, y | 0));
  if (ok(m, cx + 0.5, cy + 0.5, need)) return [cx, cy];
  for (let r = 1; r < 12; r++) {
    let best = null, bd = 1e9;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= m.W || ny >= m.H || !ok(m, nx + 0.5, ny + 0.5, need)) continue;
      const d = Math.hypot(nx + 0.5 - x, ny + 0.5 - y); if (d < bd) { bd = d; best = [nx, ny]; }
    }
    if (best) return best;
  }
  return null;
}
// (the search's working memory, kept between searches: a stamp marks what this search has touched, so
// nothing has to be cleared; the open list is a binary heap in typed arrays)
let mem = null;
function memFor(N) {
  if (mem && mem.N === N) return mem;
  return (mem = { N, g: new Float32Array(N), came: new Int32Array(N), seen: new Uint32Array(N), shut: new Uint32Array(N), stamp: 0, hf: new Float32Array(1024), hi: new Int32Array(1024) });
}
// a group sent to the same spot shares one search: the squares of a route, by (start, goal, size), for
// the rest of this moment of the game
const recent = new Map(); let recentAt = -1;
export function findPath(m, sx, sy, gx, gy, need, now) {
  if (clearLine(m, sx, sy, gx, gy, need)) return [[gx, gy]];
  const start = nearestOpen(m, sx, sy, need), goal = nearestOpen(m, gx, gy, need);
  if (!start || !goal) return [];
  const W = m.W, si = start[1] * W + start[0], gi = goal[1] * W + goal[0];
  if (now !== undefined && now !== recentAt) { recent.clear(); recentAt = now; }
  const key = si + ':' + gi + ':' + need;
  let cells = now !== undefined ? recent.get(key) : undefined;
  if (!cells) { cells = search(m, si, gi, need); if (now !== undefined) recent.set(key, cells); }
  if (!cells) return [];
  cells = cells.slice();
  // the exact goal at the end if it's open water this ship fits, else the open square nearest it
  if (ok(m, gx, gy, need)) cells.push([gx, gy]);
  // pull the corners tight
  const out = []; let ax = sx, ay = sy;
  for (let k = 0; k < cells.length; k++) {
    let far = k;
    for (let j = cells.length - 1; j > k; j--) if (clearLine(m, ax, ay, cells[j][0], cells[j][1], need)) { far = j; break; }
    out.push(cells[far]); [ax, ay] = cells[far]; k = far;
  }
  return out;
}
// A* from square si to square gi through squares with clearance ≥ need (8 directions, no cutting
// corners round land). The route's squares, or null if there's none.
function search(m, si, gi, need) {
  const W = m.W, H = m.H, N = W * H, clr = m.clr, M = memFor(N), st = ++M.stamp, { g, came, seen, shut } = M;
  let hf = M.hf, hi = M.hi, n = 0;
  const push = (i, f) => {
    if (n === hf.length) { const a = new Float32Array(n * 2), b = new Int32Array(n * 2); a.set(hf); b.set(hi); hf = M.hf = a; hi = M.hi = b; }
    let k = n++;
    while (k) { const p = (k - 1) >> 1; if (hf[p] <= f) break; hf[k] = hf[p]; hi[k] = hi[p]; k = p; }
    hf[k] = f; hi[k] = i;
  };
  const pop = () => {
    const top = hi[0], lf = hf[--n], li = hi[n];
    let k = 0;
    for (;;) { const l = 2 * k + 1; if (l >= n) break; const r = l + 1, c = r < n && hf[r] < hf[l] ? r : l; if (hf[c] >= lf) break; hf[k] = hf[c]; hi[k] = hi[c]; k = c; }
    hf[k] = lf; hi[k] = li;
    return top;
  };
  const hx = gi % W, hy = (gi / W) | 0, h = i => { const dx = Math.abs(i % W - hx), dy = Math.abs(((i / W) | 0) - hy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const open = j => clr[j] >= need;
  g[si] = 0; seen[si] = st; came[si] = -1; push(si, h(si));
  let found = si === gi;
  while (n && !found) {
    const i = pop(); if (shut[i] === st) continue; shut[i] = st;
    if (i === gi) { found = true; break; }
    const x = i % W, y = (i / W) | 0, gi0 = g[i];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (!open(j)) continue;
      if (dx && dy && (!open(y * W + nx) || !open(ny * W + x))) continue; // (no cutting corners round land)
      const ng = gi0 + (dx && dy ? 1.414 : 1);
      if (seen[j] !== st || ng < g[j]) { seen[j] = st; g[j] = ng; came[j] = i; push(j, ng + h(j)); }
    }
  }
  if (!found) return null;
  const cells = []; for (let i = gi; i !== si && i !== -1; i = came[i]) cells.push([i % W + 0.5, ((i / W) | 0) + 0.5]);
  return cells.reverse();
}

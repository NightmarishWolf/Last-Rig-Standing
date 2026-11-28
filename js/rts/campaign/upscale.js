// ============================================================
// Scaling a hand-made map up for the real-time game: every square becomes k×k squares, then the
// coastlines are smoothed (a blur and a threshold, with a little noise so they don't look machined).
// Land at the map's edge stays land; every water square of the original keeps open water through its
// middle, so a channel one square wide stays open (k squares wide, give or take). Marks scale too:
// a mark's square becomes the middle of its k×k block. Deterministic: the same map and k give the same result.
//   upscaleMap(text, k, seed) → { W, H, land: Uint8Array, marks: { A: [[x, y], ...] } } (marks at square centres)
// ============================================================
import { parseMap } from '../../campaign/mapfile.js';

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(src, W, H, sigma) {
  const r = Math.max(1, Math.ceil(sigma * 3)), k = [];
  let sum = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(v); sum += v; }
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) v += src[y * W + Math.min(W - 1, Math.max(0, x + i))] * k[i + r]; tmp[y * W + x] = v; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) v += tmp[Math.min(H - 1, Math.max(0, y + i)) * W + x] * k[i + r]; out[y * W + x] = v; }
  return out;
}

export function upscaleLand(land0, W0, H0, k, seed = 1) {
  if (k <= 1) return { W: W0, H: H0, land: Uint8Array.from(land0) };
  const W = W0 * k, H = H0 * k, big = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) big[y * W + x] = land0[Math.floor(y / k) * W0 + Math.floor(x / k)];
  const R = rng(seed), raw = new Float32Array(W * H); for (let i = 0; i < raw.length; i++) raw[i] = R() * 2 - 1;
  const noise = gauss(raw, W, H, k * 0.7), sm = gauss(big, W, H, k * 0.45);
  // (the noise is tiny after blurring: scale it to a gentle wobble)
  let nmax = 1e-6; for (const v of noise) nmax = Math.max(nmax, Math.abs(v));
  const land = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) land[i] = sm[i] + (noise[i] / nmax) * 0.12 > 0.5 ? 1 : 0;
  // every original water square keeps open water through its middle (two squares across, for k ≥ 3)
  const c = Math.floor(k / 2);
  for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) if (!land0[y * W0 + x])
    for (let dy = k >= 3 ? -1 : 0; dy <= 0; dy++) for (let dx = k >= 3 ? -1 : 0; dx <= 0; dx++) land[(y * k + c + dy) * W + x * k + c + dx] = 0;
  // no lone specks of land or water
  for (let pass = 0; pass < 2; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, n = land[i - 1] + land[i + 1] + land[i - W] + land[i + W];
    if (land[i] && n <= 1) land[i] = 0; else if (!land[i] && n >= 4 && land0[Math.floor(y / k) * W0 + Math.floor(x / k)]) land[i] = 1;
  }
  return { W, H, land };
}

export function upscaleMap(text, k = 1, seed = 1) {
  const p = parseMap(text), up = upscaleLand(p.land, p.W, p.H, k, seed), marks = {};
  for (const [ch, list] of Object.entries(p.marks)) marks[ch] = list.map(([x, y]) => [x * k + k / 2, y * k + k / 2]);
  return { ...up, marks, k };
}

// back to map text (the Map Maker's "Scale ×N" uses this; marks go on their block's middle square)
export function mapText(up) {
  const rows = [];
  for (let y = 0; y < up.H; y++) { let r = ''; for (let x = 0; x < up.W; x++) r += up.land[y * up.W + x] ? '#' : '.'; rows.push(r.split('')); }
  for (const [ch, list] of Object.entries(up.marks || {})) for (const [x, y] of list) { const X = Math.floor(x), Y = Math.floor(y); if (rows[Y]?.[X] !== undefined) rows[Y][X] = ch; }
  return rows.map(r => r.join('')).join('\n');
}

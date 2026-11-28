// The Balance lab's background games: computer-vs-computer real-time matches (match.js), played as fast
// as the browser can, one after another. Posts { type: 'progress', game, minute }, { type: 'record',
// game, rec }, then 'done'.
import { playOne } from './match.js';

self.onmessage = ({ data: m }) => {
  if (m.type !== 'run') return;
  const o = m.opts;
  for (let g = 0; g < o.games; g++) {
    try { self.postMessage({ type: 'record', game: g, rec: playOne(o, g, minute => self.postMessage({ type: 'progress', game: g, minute })) }); } catch (err) { self.postMessage({ type: 'error', error: String(err?.stack || err) }); }
  }
  self.postMessage({ type: 'done' });
};

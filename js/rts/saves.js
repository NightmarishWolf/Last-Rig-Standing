// ============================================================
// RTS · saved games (offline games and campaign missions; an online host's own autosave is separate,
// rts/online.js). Each save is the whole match as text (netsync.js saveText), kept in this browser:
//   - the autosave: one slot, the game you were last playing, every 30 seconds and when the page closes
//   - up to 10 saves you name yourself, from the game's Esc menu
// The menu page lists them (Load game), renames, deletes, downloads them as files and imports files.
// ============================================================
import { saveText, loadText } from './netsync.js';

const IDX = 'lrs-rts-saves', PRE = 'lrs-rts-save:', MAX_MANUAL = 10;
export const AUTO = 'auto';
export function listSaves() {
  try { return (JSON.parse(localStorage.getItem(IDX)) || []).sort((a, b) => (a.kind === 'auto' ? -1 : b.kind === 'auto' ? 1 : b.savedAt - a.savedAt)); } catch { return []; }
}
const writeIdx = list => localStorage.setItem(IDX, JSON.stringify(list));
export const manualFull = () => listSaves().filter(e => e.kind === 'manual').length >= MAX_MANUAL;
// what the Load page shows about a save
function describe(G) {
  return {
    t: Math.round(G.t), mission: G.camp?.id || null, size: G.cfg.size || null, over: !!G.over,
    players: G.players.filter(P => !P.neutral).map(P => ({ name: P.name, side: P.side, ai: !!P.ai, out: !!P.out })),
  };
}
export function saveGame(G, name, kind = 'manual', id = null) {
  if (G.online || G.net) return { ok: false, why: 'Online games are saved by the host automatically.' };
  if (kind === 'manual' && !id && manualFull()) return { ok: false, why: `You have ${MAX_MANUAL} saved games: delete one on the Load game page first.` };
  id ||= kind === 'auto' ? AUTO : 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const entry = { id, name, kind, savedAt: Date.now(), ...describe(G) };
  try {
    localStorage.setItem(PRE + id, saveText(G));
    writeIdx([...listSaves().filter(e => e.id !== id), entry]);
  } catch { return { ok: false, why: "Couldn't save: this browser's storage is full (delete some saves)." }; }
  return { ok: true, id };
}
export function loadGame(id) {
  try { const t = localStorage.getItem(PRE + id); return t ? loadText(t) : null; } catch { return null; }
}
export function deleteSave(id) { localStorage.removeItem(PRE + id); writeIdx(listSaves().filter(e => e.id !== id)); }
export function renameSave(id, name) { writeIdx(listSaves().map(e => (e.id === id ? { ...e, name: String(name).slice(0, 40) } : e))); }
export const latestAuto = () => listSaves().find(e => e.kind === 'auto') || null;

// ---------- files ----------
export function exportSave(id) {
  const e = listSaves().find(x => x.id === id), text = localStorage.getItem(PRE + id);
  if (!e || !text) return false;
  const blob = new Blob([JSON.stringify({ lrsRts: 1, entry: e, game: text })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `last-rig-standing-${e.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'save'}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return true;
}
export function importSave(data) {
  if (!data || data.lrsRts !== 1 || typeof data.game !== 'string') return { ok: false, why: "That file isn't a Last Rig Standing save." };
  let G; try { G = loadText(data.game); } catch { return { ok: false, why: "That save couldn't be read." }; }
  return saveGame(G, (data.entry?.name || 'Imported game').slice(0, 40), 'manual');
}

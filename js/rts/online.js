// ============================================================
// RTS · online play in the browser: the connections, the host's autosave, and the bars that say
// what's going on (waiting for players, host paused, a player dropped, the host is gone).
//   host:   runs the match (main.js steps it as usual); every tenth of a second it sends each player
//           a snapshot of what their side can see (netsync.js); commands that come in are checked and
//           carried out. A player who drops is played by the computer until they're back.
//   player: sends commands instead of changing the game, and draws the snapshots.
// The host's browser saves the match every few seconds: if its page closes, opening the game again
// carries on under the same code, and everyone else reconnects by themselves.
// ============================================================
import { transport } from '../net/transport.js';
import { clientId, myName } from '../net/session.js';
import { SNAP_MS, newSyncState, snapshot, initPayload, clientMatch, applySnapshot, execCommand, resync, saveText, loadText } from './netsync.js';
import { note } from './sim.js';

export const NET = { role: null };
const SAVE_KEY = 'lrs-rts-online', SAVE_EVERY = 5000, QUIET_MS = 6000, HOST_GONE_MS = 5 * 60e3, WAIT_FOR_PLAYERS_MS = 45e3;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- the host's save ----------
export function savedGame() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } }
function autosave(G) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ code: NET.code, gameId: G.online.gameId, savedAt: Date.now(), names: G.players.filter(P => !P.neutral).map(P => P.name), G: saveText(G) })); }
  catch { /* (storage full or blocked: no autosave) */ }
}
export const clearSave = () => { try { localStorage.removeItem(SAVE_KEY); } catch { /* */ } };
export function resumeSaved(gameId) { const s = savedGame(); return s && s.gameId === gameId ? loadText(s.G) : null; }

// ---------- host ----------
// ui = { say(text, cls), chat(line), bar(), refresh() } (from main.js)
let ui = {};
export async function hostGame(G, code, hooks) {
  ui = hooks;
  Object.assign(NET, { role: 'host', G, code, clients: new Map(), chat: [], server: null });
  // everyone online starts as away (the computer won't play for them until the wait is over)
  NET.waitUntil = Date.now() + WAIT_FOR_PLAYERS_MS;
  G.online.seats.forEach((s, i) => { if (s) { G.players[i].online = false; G.players[i].ai = false; } });
  NET.waiting = waitingFor(G).length > 0;
  if (NET.waiting) { NET.heldPause = G.paused; G.paused = true; }
  NET.server = await hostRetry(code);
  NET.server.onConnection(conn => {
    let cid = null;
    conn.onMessage(m => {
      if (m.t === 'hello') { cid = String(m.clientId || ''); hello(conn, cid, m); return; }
      const c = NET.clients.get(cid);
      if (!c || c.conn !== conn) return;
      c.seen = Date.now();
      if (m.t === 'c') { const r = execCommand(NET.G, c.seat, m.c); resync(c.cs, c.seat, m.c); if (!r?.ok && r?.why) conn.send({ t: 'r', why: r.why }); }
      else if (m.t === 'chat') postChat(c.seat, m.text);
      else if (m.t === 'bye') dropped(cid, conn);
    });
    conn.onClose(() => dropped(cid, conn));
  });
  NET.tick = setInterval(hostTick, SNAP_MS);
  NET.save = setInterval(() => { if (!NET.G.over) autosave(NET.G); }, SAVE_EVERY);
  addEventListener('beforeunload', () => { for (const c of NET.clients.values()) try { c.conn.send({ t: 'bye' }); } catch { /* */ } });
  autosave(G);
  ui.bar?.();
}
// (the code can still be held by this game's last page for a few seconds after it closed)
async function hostRetry(code) {
  const t = transport(), until = Date.now() + 60e3;
  for (;;) {
    try { return await t.host(code); } catch (err) {
      if (Date.now() > until || !/already being hosted/.test(err.message)) throw err;
      ui.say?.('Opening the game again…'); await new Promise(r => setTimeout(r, 2500));
    }
  }
}
function hello(conn, cid, m) {
  const G = NET.G, seat = (G.online.seats || []).findIndex(s => s?.clientId === cid);
  if (seat < 0) { conn.send({ t: 'reject', msg: 'That game has already started without you.' }); setTimeout(() => conn.close(), 300); return; }
  const old = NET.clients.get(cid); if (old && old.conn !== conn) try { old.conn.close(); } catch { /* */ }
  NET.clients.set(cid, { conn, seat, cs: newSyncState(), seen: Date.now() });
  conn.send(initPayload(G, seat));
  conn.send({ t: 'chatlog', list: NET.chat });
  const P = G.players[seat];
  const was = P.takenOver;
  P.online = true;
  if (P.takenOver) { P.ai = false; delete P.takenOver; }
  if (!NET.waiting || was) note(G, -1, `${P.name} is ${was ? 'back' : 'in'}.`);
  checkWaiting();
  ui.bar?.();
}
function dropped(cid, conn) {
  const c = NET.clients.get(cid);
  if (!c || c.conn !== conn) return;
  NET.clients.delete(cid);
  const G = NET.G, P = G.players[c.seat];
  P.online = false;
  if (!P.out && !G.over) { P.ai = true; P.takenOver = true; note(G, -1, `${P.name} lost connection: the computer is playing for them until they're back.`); }
  ui.bar?.();
}
const waitingFor = G => (G.online.seats || []).map((s, i) => (s && !G.players[i].online && !G.players[i].out ? i : -1)).filter(i => i >= 0);
function checkWaiting() {
  if (!NET.waiting) return;
  const G = NET.G, left = waitingFor(G);
  if (left.length && Date.now() < NET.waitUntil) return;
  NET.waiting = false; G.paused = !!NET.heldPause;
  for (const i of left) { const P = G.players[i]; P.ai = true; P.takenOver = true; note(G, -1, `${P.name} didn't arrive: the computer plays for them until they do.`); }
  ui.bar?.();
}
export function startNow() { NET.waitUntil = 0; checkWaiting(); } // (the host stops waiting)
function hostTick() {
  const G = NET.G, now = Date.now();
  checkWaiting();
  for (const [cid, c] of NET.clients) {
    if (now - c.seen > QUIET_MS + 2000) { try { c.conn.close(); } catch { /* */ } dropped(cid, c.conn); continue; }
    c.conn.send(snapshot(G, c.seat, c.cs));
  }
}
export function hostPaused() { return NET.role === 'host' && NET.waiting; }

// ---------- chat (through the host, which stamps who said it) ----------
function postChat(seat, text) {
  const G = NET.G, P = G.players[seat];
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!text || !P) return;
  const line = { seat, name: P.name, color: P.color, text, at: Date.now() };
  NET.chat.push(line); if (NET.chat.length > 60) NET.chat.shift();
  for (const c of NET.clients.values()) c.conn.send({ t: 'chat', line });
  ui.chat?.(line);
}
export function sayChat(text) {
  if (NET.role === 'host') postChat(NET.G.online.hostSeat ?? 0, text);
  else NET.conn?.send({ t: 'chat', text });
}

// ---------- player ----------
// hooks = { init(G), say(text, cls), chat(line), bar(), fatal(msg) }
export async function joinRts(code, hooks) {
  ui = hooks;
  Object.assign(NET, { role: 'client', code, G: null, conn: null, lostAt: null, chat: [], beat: 0 });
  addEventListener('beforeunload', () => { try { NET.conn?.send({ t: 'bye' }); } catch { /* */ } });
  NET.watch = setInterval(() => {
    if (NET.conn && Date.now() - NET.heard > QUIET_MS) { const c = NET.conn; NET.conn = null; try { c.close(); } catch { /* */ } lost(); }
    else if (NET.conn && ++NET.beat % 2 === 0) NET.conn.send({ t: 'p' }); // (I'm still here: every two seconds)
  }, 1000);
  await connect();
}
async function connect() {
  NET.trying = true; ui.bar?.();
  try {
    const conn = await transport().join(NET.code);
    NET.conn = conn; NET.heard = Date.now(); NET.trying = false;
    conn.onMessage(m => { if (NET.conn !== conn) return; NET.heard = Date.now(); fromHost(m); });
    conn.onClose(() => { if (NET.conn === conn) { NET.conn = null; lost(); } });
    conn.send({ t: 'hello', clientId: clientId(), name: myName() || 'Admiral' });
  } catch (err) {
    NET.trying = false;
    if (!NET.lostAt) NET.lostAt = Date.now();
    NET.lastErr = err.message;
    retry();
  }
  ui.bar?.();
}
function retry() {
  if (NET.lostAt && Date.now() - NET.lostAt > HOST_GONE_MS) { NET.ended = true; ui.bar?.(); return; }
  clearTimeout(NET.retryT); NET.retryT = setTimeout(connect, 3000);
}
function lost() { if (NET.ended) return; NET.lostAt ||= Date.now(); ui.bar?.(); retry(); }
function fromHost(m) {
  if (m.t === 's') { if (NET.G) { applySnapshot(NET.G, m, performance.now()); NET.lostAt = null; } return; }
  if (m.t === 'init') { NET.G = clientMatch(m); NET.lostAt = null; ui.init?.(NET.G); ui.bar?.(); return; }
  if (m.t === 'r') { ui.say?.(m.why, 'bad'); return; }
  if (m.t === 'chat') { NET.chat.push(m.line); ui.chat?.(m.line); return; }
  if (m.t === 'chatlog') { NET.chat = m.list || []; return; }
  if (m.t === 'reject') { NET.ended = true; clearTimeout(NET.retryT); ui.fatal?.(m.msg); return; }
  if (m.t === 'bye') { const c = NET.conn; NET.conn = null; try { c?.close(); } catch { /* */ } lost(); }
}
export const send = c => { NET.conn?.send({ t: 'c', c }); };

// ---------- the bar along the top: what's going on ----------
export function barHtml() {
  const G = NET.G;
  if (NET.role === 'client') {
    if (NET.ended) return `<span>The game has ended: ${esc(NET.endMsg || "the host didn't come back.")}</span><a class="btn" href="index.html">Main menu</a>`;
    if (!NET.conn || NET.lostAt) return `<span>⏳ ${G ? 'Lost the host. Waiting for them to come back' : 'Connecting to the host'}<span class="dots"></span></span>${NET.lostAt && G ? `<small class="muted">(the game ends if they're not back in ${Math.max(0, Math.ceil((HOST_GONE_MS - (Date.now() - NET.lostAt)) / 60e3))} min)</small>` : ''}`;
    if (G?.paused && !G.over) return `<span>⏸ ${NET.G.hostWait ? 'Waiting for players' : 'Paused by the host'}</span>`;
    return '';
  }
  if (NET.role === 'host') {
    if (NET.waiting) {
      const left = waitingFor(G);
      return `<span>⏳ Waiting for ${left.map(i => `<b style="color:${G.players[i].color}">${esc(G.players[i].name)}</b>`).join(', ')} to connect (${Math.max(0, Math.ceil((NET.waitUntil - Date.now()) / 1000))}s)<span class="dots"></span></span><button data-netstart>Start without them</button>`;
    }
  }
  return '';
}
// who's connected: a dot per online seat (hollow = away, the computer playing for them)
export function presenceHtml() {
  const G = NET.G; if (!G?.online && NET.role !== 'client') return '';
  return `🌐 <b>${esc(NET.code || '')}</b> ` + G.players.filter(P => !P.neutral).map(P => `<i title="${esc(P.name)}${P.takenOver ? ' (offline: the computer is playing for them)' : P.ai ? ' (computer)' : ''}" style="background:${P.takenOver ? 'transparent' : P.color};border-color:${P.color}">${P.ai && !P.takenOver ? '🤖' : ''}</i>`).join('');
}

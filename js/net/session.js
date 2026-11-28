// Online games: the lobby. One player HOSTS (gets a short code); the others JOIN with it. In the lobby
// the host sets the map and the seats, each online player picks their own faction and commander, and
// everyone can chat. On Start every browser opens the game page (rts.html), where the host's browser
// runs the match and the others connect to it again (rts/online.js).
//
// Everything here goes through transport.js, so a server (Cloudflare) can replace peer-to-peer later.
import { activeProfile, renameProfile } from '../app/profile.js';
import { transport, transportName } from './transport.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
export const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

// ---------- who am I ----------
// (same-browser mode keeps them per tab, so two tabs are two different players)
const idStore = () => (transportName() === 'local' ? sessionStorage : localStorage);
export function clientId() {
  let id = idStore().getItem('lrs-client-id');
  if (!id) { id = 'p' + Math.random().toString(36).slice(2, 10); idStore().setItem('lrs-client-id', id); }
  return id;
}
// (your name is your active profile's name: see app/profile.js)
export const myName = () => activeProfile().name || '';
export const setMyName = n => { if (String(n || '').trim()) renameProfile(activeProfile().id, n); };

// games this browser joined, for "Rejoin"
export function recentGames() { try { return JSON.parse(localStorage.getItem('lrs-online-recent')) || []; } catch { return []; } }
function remember(code, extra) {
  const list = recentGames().filter(g => g.code !== code);
  list.unshift({ code, at: Date.now(), ...extra });
  localStorage.setItem('lrs-online-recent', JSON.stringify(list.slice(0, 6)));
}
export const forgetGame = code => localStorage.setItem('lrs-online-recent', JSON.stringify(recentGames().filter(g => g.code !== code)));

// ---------- the session ----------
// N = the live lobby (null when not online). The app (app/online.js) fills in the hooks.
export const N = { s: null };
const hooks = {};
export const setHooks = h => Object.assign(hooks, h);
const BEAT_MS = 3000, QUIET_MS = 20000;

// ---- host ----
export async function startHosting(lobby, code = newCode()) {
  const server = await transport().host(code);
  const s = N.s = { role: 'host', code, server, conns: new Map(), lobby: { ...lobby, code }, seat: 0, seen: new Map(), chat: [] };
  server.onConnection(conn => {
    let cid = null;
    conn.onMessage(m => {
      if (m.t === 'hello') { cid = m.clientId; s.seen.set(cid, Date.now()); onHello(conn, m); return; }
      if (!cid) return;
      s.seen.set(cid, Date.now());
      if (m.t === 'chat') hostChat(cid, m);
      if (m.t === 'faction' || m.t === 'seat') hostSeatPick(cid, m);
      if (m.t === 'leave') { conn.close(); dropped(cid, conn); }
    });
    conn.onClose(() => dropped(cid, conn));
  });
  // heartbeat: a connection that has gone quiet (closed laptop, lost wifi) is dropped after a while
  s.beat = setInterval(() => {
    if (N.s !== s) { clearInterval(s.beat); return; }
    const now = Date.now();
    for (const [cid, c] of s.conns) {
      c.send({ t: 'ping' });
      if (now - (s.seen.get(cid) || now) > QUIET_MS) { try { c.close(); } catch { /* gone */ } dropped(cid, c); }
    }
  }, BEAT_MS);
  remember(code, { host: true });
  return s;
}
function dropped(cid, conn) {
  const s = N.s;
  if (!s || !cid || s.conns.get(cid) !== conn) return;
  s.conns.delete(cid);
  const L = s.lobby, i = L.seats.findIndex(x => x.clientId === cid);
  if (i >= 0) L.seats[i] = { ...L.seats[i], clientId: null, name: null };
  broadcastLobby(); hooks.lobbyChanged?.();
}
function onHello(conn, m) {
  const s = N.s, name = String(m.name || 'Admiral').slice(0, 20);
  s.conns.get(m.clientId)?.close?.();
  s.conns.set(m.clientId, conn);
  // a seat of their own (the same one again if they come back)
  const L = s.lobby;
  let i = L.seats.findIndex(x => x.kind === 'online' && x.clientId === m.clientId);
  if (i < 0) i = L.seats.findIndex((x, k) => k < L.players && x.kind === 'online' && !x.clientId);
  if (i < 0) { conn.send({ t: 'reject', msg: 'This game is full.' }); setTimeout(() => conn.close(), 300); s.conns.delete(m.clientId); return; }
  L.seats[i] = { ...L.seats[i], clientId: m.clientId, name };
  broadcastLobby();
  conn.send({ t: 'chatlog', list: s.chat });
  hooks.lobbyChanged?.();
}

// ---- factions and commanders: each online player picks their own ----
const FACTION_IDS = new Set(['navy', 'tide', 'random']);
// (the choice, plus their profile's table of commander levels; see settings.js)
function hostSeatPick(cid, m) {
  const s = N.s, i = s.lobby.seats.findIndex(x => x.clientId === cid);
  if (i < 0) return;
  const o = { ...s.lobby.seats[i] };
  if (FACTION_IDS.has(m.faction)) o.faction = m.faction;
  if (typeof m.commander === 'string' && /^[a-z]{2,12}$/.test(m.commander)) o.commander = m.commander;
  if (m.cmds && typeof m.cmds === 'object') {
    o.cmds = {};
    for (const [k, v] of Object.entries(m.cmds).slice(0, 24)) if (/^[a-z]{2,16}$/.test(k) && Array.isArray(v)) o.cmds[k] = [Math.max(1, Math.min(15, v[0] | 0)), v[1] ? 1 : 0, v[2] ? 1 : 0];
  }
  s.lobby.seats[i] = o;
  broadcastLobby(); hooks.lobbyChanged?.();
}
export function pickMySeat(patch) {
  const s = N.s;
  if (!s || s.role === 'host') return;
  sendHost({ t: 'seat', ...patch });
}

// ---- chat ----
// Lines go through the host, which stamps who said them and passes them to everyone.
const EMOTES = new Set(['👍', '👋', '😂', '😮', '😡', '🤝', '🎯', '💥', 'gg', 'glhf', 'wait', 'hurry', 'nice', 'oops']);
function hostChat(cid, m) {
  const s = N.s, seat = s.lobby.seats.findIndex(x => x.clientId === cid);
  postChat({ seat, name: s.lobby.seats[seat]?.name || 'Admiral', text: m.text, emote: m.emote });
}
function postChat({ seat, name, text, emote }) {
  const s = N.s;
  const line = { seat, name: String(name).slice(0, 20), at: Date.now() };
  if (emote && EMOTES.has(emote)) line.emote = emote;
  else { line.text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200); if (!line.text) return; }
  s.chat.push(line);
  if (s.chat.length > 80) s.chat.shift();
  sendAll({ t: 'chat', line });
  hooks.chat?.(line);
}
export function sayChat(text, emote) {
  const s = N.s;
  if (!s) return;
  if (s.role === 'client') { sendHost({ t: 'chat', text, emote }); return; }
  postChat({ seat: 0, name: myName() || 'Host', text, emote });
}

export function broadcastLobby() {
  const s = N.s;
  for (const [cid, c] of s.conns) c.send({ t: 'lobby', lobby: s.lobby, you: s.lobby.seats.findIndex(x => x.clientId === cid) });
}
export function setLobby(changes) { Object.assign(N.s.lobby, changes); broadcastLobby(); }
export function sendAll(msg, exceptCid = null) { for (const [cid, c] of N.s.conns) if (cid !== exceptCid) c.send(msg); }

// ---- client ----
export async function joinGame(code) {
  const conn = await transport().join(code);
  const s = N.s = { role: 'client', code, conn, lobby: null, seat: null, seen: Date.now(), chat: [] };
  const lost = () => { if (N.s === s) { clearInterval(s.beat); hooks.hostLost?.(); } };
  conn.onMessage(m => { s.seen = Date.now(); if (m.t !== 'ping') hooks.fromHost?.(m); });
  conn.onClose(lost);
  s.beat = setInterval(() => {
    if (N.s !== s) { clearInterval(s.beat); return; }
    conn.send({ t: 'ping' });
    if (Date.now() - s.seen > QUIET_MS) { try { conn.close(); } catch { /* gone */ } lost(); }
  }, BEAT_MS);
  conn.send({ t: 'hello', clientId: clientId(), name: myName() || 'Admiral' });
  remember(code, { host: false, name: myName() });
  return s;
}
export function sendHost(msg) { N.s?.conn?.send(msg); }

export function leave() {
  const s = N.s;
  if (!s) return;
  N.s = null;
  clearInterval(s.beat);
  try {
    if (s.role === 'host') { for (const c of s.conns.values()) { c.send({ t: 'end' }); c.close(); } s.server.close(); }
    else { s.conn.send({ t: 'leave' }); s.conn.close(); }
  } catch { /* already gone */ }
}
// close the connections without telling anyone the game is over (everyone's moving to the game
// page, where they connect again)
export function leaveQuiet() {
  const s = N.s;
  if (!s) return;
  N.s = null;
  clearInterval(s.beat);
  try { if (s.role === 'host') { for (const c of s.conns.values()) c.close(); s.server.close(); } else s.conn.close(); } catch { /* already gone */ }
}

export const joinLink = code => `${location.origin}${location.pathname}?join=${code}${transportName() === 'local' ? '&net=local' : ''}`;

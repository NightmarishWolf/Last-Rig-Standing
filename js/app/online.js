// Online: the lobby side (the menu page). Hosting and joining a lobby, the seats and teams, chat, and
// Start: the host settles everything and every browser opens the game page (rts.html), where the
// host's browser runs the match and the others reconnect (rts/online.js).
import { PERSONALITY_ORDER } from '../data/bots.js';
import { profileTable, resolveCommander, resolveFromTable, rollFaction, seedOf } from './settings.js';
import { activeProfile } from './profile.js';
import { COMMANDERS } from '../data/commanders.js';
import { N, leaveQuiet, clientId, joinGame, leave, myName, recentGames, sayChat, sendAll, setHooks, startHosting } from '../net/session.js';
import { addChat, initChat, setChatLines, showChat } from '../ui/chat.js';
import { toast } from '../ui/toast.js';

let app = {}; // { showHome, lobbyChanged }
export const initOnline = a => { app = a; };
export const online = () => !!N.s;
export const onlineRole = () => N.s?.role;
const newGameId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- hosting ----------
export function defaultLobby() {
  return {
    hostName: myName() || 'Host', size: 'small', players: 2, mirror: true, fog: 'on', mapType: 'classic', seed: '', events: { mode: 'off', kinds: ['storm', 'fogbank', 'calm', 'shock', 'field', 'blowout', 'pirates', 'rogue'], pace: 'light' },
    victory: { postoil: true },
    // team 0 = on their own; seats with the same team number are allies (shared sight, win together)
    seats: [
      { kind: 'host', team: 0 },
      { kind: 'online', difficulty: 'normal', personality: 'random', team: 0 },
      { kind: 'ai', difficulty: 'normal', personality: 'random', team: 0 },
      { kind: 'ai', difficulty: 'normal', personality: 'random', team: 0 },
    ],
  };
}
export async function hostLobby() { await startHosting(defaultLobby()); }
export const lobbyReady = L => L.seats.slice(0, L.players).every(x => x.kind !== 'online' || x.clientId);
// teams that leave nobody to fight (everyone on one team) can't start
export const teamsOk = L => { const t = L.seats.slice(0, L.players).map((o, i) => o.team || 'solo' + i); return new Set(t).size > 1; };

const eventsOpt = ev => (ev && typeof ev === 'object' ? (ev.mode === 'custom' ? { mode: 'custom', kinds: ev.kinds || [], pace: ev.pace } : ev.mode) : ev || 'off');
const fogMode = f => (f === false ? 'off' : f === true || f == null ? 'on' : f);
const NUMERALS = ['I', 'II', 'III', 'IV'];
// Start: the host settles everything (factions, commanders, the map's seed), tells everyone to go, and
// every browser opens the game page, where the host hosts the match under the same code and the
// others reconnect to it.
export function startOnlineGame() {
  const L = N.s.lobby, n = L.players, level1 = !!L.commanderLevel1;
  const players = L.seats.slice(0, n).map((o, i) => {
    const faction = rollFaction(o.faction);
    if (o.kind === 'ai') {
      const pers = o.personality === 'random' ? PERSONALITY_ORDER[Math.floor(Math.random() * PERSONALITY_ORDER.length)] : o.personality;
      const cmd = resolveCommander({ ...o, commander: o.commander === 'none' || COMMANDERS[o.commander]?.faction === faction ? o.commander : 'auto' }, faction, true, level1);
      return { seat: 'ai', name: `${faction === 'tide' ? 'Free Tide' : 'Navy'} ${NUMERALS[i]}`, difficulty: o.difficulty, personality: pers, faction, ...cmd };
    }
    const table = o.kind === 'host' ? profileTable(activeProfile()) : o.cmds;
    return { seat: 'human', faction, name: (o.kind === 'host' ? myName() || 'Host' : o.name || 'Admiral').slice(0, 20), ...resolveFromTable(o.commander, faction, table, level1) };
  });
  const cfg = {
    size: L.size, mapType: L.mapType || 'classic', seed: L.seed ? seedOf(L.seed) : Math.floor(Math.random() * 1e9), mirror: L.mirror !== false, fog: fogMode(L.fog),
    events: eventsOpt(L.events), victory: { postoil: L.victory?.postoil !== false }, commanderLevel1: level1, players,
    teams: L.seats.slice(0, n).map(o => o.team || 0),
    online: { role: 'host', code: N.s.code, gameId: newGameId(), hostSeat: 0, seats: L.seats.slice(0, n).map(o => (o.kind === 'online' ? { clientId: o.clientId, name: o.name } : null)) },
  };
  sendAll({ t: 'go' });
  try { sessionStorage.setItem('lrs-rts', JSON.stringify(cfg)); } catch { /* */ }
  // (a moment for the message to get out before the connections close)
  setTimeout(() => { leaveQuiet(); location.href = 'rts.html'; }, 400);
}
// the host's game saved by its page (rts/online.js), for "Resume hosting"
export function rtsSaved() {
  try { const s = JSON.parse(localStorage.getItem('lrs-rts-online') || 'null'); return s && Date.now() - s.savedAt < 24 * 3600e3 ? s : null; } catch { return null; }
}
export function resumeRts(s) {
  try { sessionStorage.setItem('lrs-rts', JSON.stringify({ online: { role: 'host', code: s.code, gameId: s.gameId, resume: true } })); } catch { /* */ }
  location.href = 'rts.html';
}

// ---------- joining ----------
export async function join(code) { await joinGame(code); }
const toGame = s => { s.going = true; try { sessionStorage.setItem('lrs-rts', JSON.stringify({ online: { role: 'client', code: s.code } })); } catch { /* */ } };
function fromHost(m) {
  const s = N.s;
  if (m.t === 'reject') { toast(m.msg); leave(); app.showHome?.('online'); return; }
  if (m.t === 'lobby') { s.lobby = m.lobby; s.seat = m.you; app.lobbyChanged?.(); return; }
  // the host started the game: open it (and reconnect there)
  if (m.t === 'go') { toGame(s); setTimeout(() => { leaveQuiet(); location.href = 'rts.html'; }, 900); return; }
  // (rejoining a game that's already going: its host answered with the match itself)
  if (m.t === 'init') { toGame(s); leaveQuiet(); location.href = 'rts.html'; return; }
  if (m.t === 'chat') { addChat(m.line); return; }
  if (m.t === 'chatlog') { setChatLines(m.list); return; }
  if (m.t === 'end') { toast('The host closed the game.'); hostLost(); }
}
function hostLost() {
  if (!N.s || N.s.going) return;
  const code = N.s.code;
  leave();
  toast('Lost the connection to the host.'); showChat(false); app.showHome?.('online', { code });
}
setHooks({ fromHost, hostLost, chat: line => addChat(line), lobbyChanged: () => app.lobbyChanged?.() });
initChat({ say: (text, emote) => sayChat(text, emote), mySeat: () => (N.s?.role === 'host' ? 0 : N.s?.lobby?.seats.findIndex(x => x.clientId === clientId())) });

export function leaveOnline() {
  showChat(false);
  if (N.s) leave();
}
// the most recent game this browser joined (not hosted), if it was in the last few hours: for "Rejoin"
export function lastJoined() {
  const g = recentGames().find(x => !x.host);
  return g && Date.now() - g.at < 6 * 3600e3 ? g : null;
}
export { N };

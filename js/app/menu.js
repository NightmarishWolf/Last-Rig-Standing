// The main menu page: a full-screen title page with its sub-pages. Games themselves run on the game
// page (rts.html); this page sets them up and sends you there.
//   main          Continue, New game, Load game, Online, Commanders, Campaign, Achievements, How to play
//   setup         the new-game settings
//   load          saved games: load, rename, download as a file, delete; import a file
//   online/lobby  hosting or joining an online game (app/online.js, net/session.js)
//   campaign, commanders, achievements, lab (the Balance lab), help (How to play)
import { openMapMaker } from '../maker/maker.js';
import { bindCommanders, commandersPage } from './commanders.js';
import { bindCampaign, campaignPage } from './campaign.js';
import { achievementsPage } from './achievements.js';
import { commanderSelect, commanderTag, profileTable, factionButtons, myProfileId, profileSelect, resolveCommander, rollFaction, seatProfile, seedOf, setup } from './settings.js';
import { activeProfile, getProfile } from './profile.js';
import { COMMANDERS } from '../data/commanders.js';
import { MAP_SIZES, PLAYER_COLORS, MAP_TYPES, MAP_TYPE_ORDER } from '../data/maps.js';
import { VICTORIES } from '../data/victory.js';
import { DIFFICULTY, DIFFICULTY_ORDER, PERSONALITIES, PERSONALITY_ORDER } from '../data/bots.js';
import { EVENTS, EVENT_MODES, EVENT_ORDER } from '../data/events.js';
import { closeOverlay, showConfirm, showOverlay } from '../ui/dialogs.js';
import { toast } from '../ui/toast.js';
import { N, hostLobby, join, leaveOnline, lobbyReady, online, startOnlineGame, teamsOk, rtsSaved, resumeRts } from './online.js';
import { dockChat, showChat, undockChat } from '../ui/chat.js';
import { bindLab, labPage } from '../lab/lab.js';
import { forgetGame, joinLink, myName, normCode, pickMySeat, recentGames, setLobby, setMyName } from '../net/session.js';
import { myRelay, setMyRelay, testConnection, transportName } from '../net/transport.js';
import { RELAYS } from '../net/config.js';
import { muted, play, setMuted, setVolume, soundCheck, volume } from '../ui/sound.js';
import { listSaves, deleteSave, renameSave, exportSave, importSave, latestAuto } from '../rts/saves.js';
import { HELP_HTML } from '../rts/help.js';

const home = () => document.getElementById('home');
// the three fog-of-war settings (older saves and settings used true / false)
export const FOG_MODES = [
  { id: 'on', icon: '🌫️', name: 'On', short: 'see only what your fleet sees now', text: 'You only see what your ships, rigs, bases and platforms can see right now.' },
  { id: 'reveal', icon: '🗺️', name: 'Reveal', short: 'what you\'ve seen stays visible', text: 'Fog of war until you explore: anywhere your fleet has seen once stays visible (live) for the rest of the game. Submerged submarines and mines stay hidden.' },
  { id: 'off', icon: '👁️', name: 'Off', short: 'see everything but subs and mines', text: 'Everyone sees every ship, rig, base and platform on the map, except submerged submarines and mines.' },
];
// Map types: a button each (hover for what it's like), plus Random. (Seeds: settings.js seedOf.)
const mapTypeButtons = (cur, attr, ro = '') => [...MAP_TYPE_ORDER.map(k => [k, MAP_TYPES[k]]), ['random', { name: 'Random', icon: '🎲', desc: 'Any of the map types, picked from the map seed.' }]]
  .map(([k, t]) => `<button data-${attr}="${k}" class="${(cur || 'classic') === k ? 'on' : ''}" ${ro} title="${t.desc}">${t.icon} ${t.name}</button>`).join('');
// World events: Off / Light / Chaotic / Custom (a checkbox per event, hover for what it does, and how often).
// attr = the data- prefix ('ev' on the New game page, 'oev' in the lobby); ro = read-only (lobby guests).
export function eventsPicker(ev, attr, ro = '') {
  const e = ev && typeof ev === 'object' ? ev : { mode: ev || 'off', kinds: [...EVENT_ORDER], pace: 'light' };
  const mode = e.mode || 'off';
  return `<div class="seg wrap">${Object.entries(EVENT_MODES).map(([k, m]) => `<button data-${attr}mode="${k}" class="${mode === k ? 'on' : ''}" ${ro} title="${m.desc}">${m.icon} ${m.name}</button>`).join('')}</div>
    ${mode === 'custom' ? `<div class="event-picks">${EVENT_ORDER.map(k => `<label class="event-pick" title="${EVENTS[k].desc}"><input type="checkbox" data-${attr}kind="${k}" ${(e.kinds || []).includes(k) ? 'checked' : ''} ${ro}> ${EVENTS[k].icon} ${EVENTS[k].name}</label>`).join('')}</div>
      <div class="seg" style="margin-top:6px"><button data-${attr}pace="light" class="${e.pace !== 'chaotic' ? 'on' : ''}" ${ro} title="${EVENT_MODES.light.desc}">Every 2–3 minutes</button><button data-${attr}pace="chaotic" class="${e.pace === 'chaotic' ? 'on' : ''}" ${ro} title="${EVENT_MODES.chaotic.desc}">Every 1–1½ minutes</button></div>`
    : `<div class="muted small" style="margin-top:4px">${EVENT_MODES[mode].desc}${mode !== 'off' ? ' Each one is announced a few seconds before it starts. Hover Custom\'s list to see what they do.' : ''}</div>`}`;
}
// the settings object as the engine wants it
export const eventsOpt = ev => (ev && typeof ev === 'object' ? (ev.mode === 'custom' ? { mode: 'custom', kinds: ev.kinds || [], pace: ev.pace } : ev.mode) : ev || 'off');
export const fogMode = f => (f === false ? 'off' : f === true || f == null ? 'on' : f);
export const homeOpen = () => document.body.classList.contains('at-home');
// a game the player can go back to without loading anything

let homeOpts = {};
export function showHome(view = 'main', opts = {}) {
  homeOpts = opts;
  undockChat();
  closeOverlay();
  document.body.classList.add('at-home');
  home().classList.remove('hidden');
  home().dataset.view = view;
  const body = ({ main: mainPage, setup: setupPage, load: loadPage, online: onlinePage, lobby: lobbyPage, lab: labPage, commanders: commandersPage,
    campaign: campaignPage, achievements: achievementsPage, help: helpPage }[view] || mainPage)();
  home().innerHTML = `
    <div class="home-sea"></div>
    ${RIG_ART}
    <div class="home-inner ${view === 'main' ? '' : 'wide'}">
      <div class="home-brand" ${view === 'main' ? '' : 'data-back title="Back to the main menu"'}>
        <div class="home-title">LAST RIG <span>STANDING</span></div>
        ${view === 'main' ? '<div class="home-sub">A naval war of attrition. Find oil, build rigs, grow your fleet, and outlast everyone else.</div>' : ''}
      </div>
      ${body}
    </div>`;
  bind(view);
  const slot = home().querySelector('[data-chatslot]');
  dockChat(slot);
  if (!slot) { if (N.s && online()) showChat(true); else showChat(false); }
}
export function hideHome() {
  dockChat(null); // (the lobby's chat lives on the page: take it out before clearing it)
  document.body.classList.remove('at-home');
  home().classList.add('hidden');
  home().innerHTML = '';
}
export const showMenu = () => showHome('main');
export const showSetup = () => showHome('setup');

// ---------- main page ----------
const ago = t => {
  const s = (Date.now() - t) / 1000;
  return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(t).toLocaleDateString();
};
const playersLine = e => (e.players || []).map((pl, i) => `<span class="pchip ${pl.out ? 'out' : ''}" style="--c:${PLAYER_COLORS[i]}">${pl.ai ? '🤖 ' : ''}${escapeHtml(pl.name)}</span>`).join('');
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// open a saved game on the game page
const playSave = id => { try { sessionStorage.setItem('lrs-rts', JSON.stringify({ load: id })); } catch { /* */ } location.href = 'rts.html'; };

function mainPage() {
  return `
    <nav class="home-menu">
      ${(() => { const a = latestAuto(); return a ? `<button class="hm primary" data-continue>▶ Continue <small>${escapeHtml(a.name)} · ${clock(a.t)} in · saved ${ago(a.savedAt)}</small></button>` : ''; })()}
      <button class="hm ${latestAuto() ? '' : 'primary'}" data-new>⚓ New game <small>real time with pause · 2–4 players · computer opponents</small></button>
      ${listSaves().length ? '<button class="hm" data-load>💾 Load game <small>your saved games</small></button>' : ''}
      <button class="hm" data-online>🌐 Online <small>play friends over the internet · teams · computer players</small></button>
      <button class="hm" data-commanders>🎖️ Commanders <small>${escapeHtml(activeProfile().name)}'s profile · levels, perks and unlocks</small></button>
      <button class="hm" data-campaign>🗺️ Campaign <small>the Navy's story, Part One · ten missions</small></button>
      <button class="hm" data-achievements>🏅 Achievements <small>${Object.keys(activeProfile().achievements || {}).length} earned · 🪙 ${(activeProfile().dabloons || 0).toLocaleString()} Dabloons</small></button>
      <button class="hm" data-help>📖 How to play</button>
    </nav>
    <div class="home-sound"><label>🔊 Sound <input type="range" min="0" max="1" step="0.05" value="${muted() ? 0 : volume()}" data-volume></label>
      <button class="ghost" data-testsound>Test</button><div class="muted small" data-soundnote></div>
      <div class="home-tools"><button class="ghost" data-lab title="Computer-vs-computer matches for balancing">📊 Balance lab</button><button class="ghost" data-mapmaker title="A design tool for campaign maps (password needed)">🗺️ Map maker 🔒</button></div></div>
    <div class="home-foot muted small">In a game: <b>Space</b> pauses, <b>Esc</b> opens the game menu.</div>`;
}

// ---------- new game ----------
function seatRow(i) {
  const o = setup.seats[i], ai = o.seat === 'ai';
  // (the first seat is you by default; other people sharing the screen start as guests)
  if (!o.profile || (o.profile !== 'guest' && !getProfile(o.profile))) o.profile = i === 0 ? myProfileId() : 'guest';
  return `<div class="seat-row" style="--c:${PLAYER_COLORS[i]}">
    <span class="chip" style="--c:${PLAYER_COLORS[i]}">Player ${i + 1}</span>
    <div class="seg small-seg">
      <button data-seat="${i}:human" class="${ai ? '' : 'on'}" title="You (one person per screen: the others are computers)">🧑 You</button>
      <button data-seat="${i}:ai" class="${ai ? 'on' : ''}">🤖 CPU</button>
    </div>
    ${factionButtons('fac', i, o.faction)}
    ${ai ? '' : profileSelect('prof', i, o)}
    ${commanderSelect('cmd', i, o, o.faction, ai)}
    ${ai ? `<div class="seg small-seg">${DIFFICULTY_ORDER.map(k => `<button data-diff="${i}:${k}" class="${o.difficulty === k ? 'on' : ''}" title="${DIFFICULTY[k].text}">${DIFFICULTY[k].icon} ${DIFFICULTY[k].name}</button>`).join('')}</div>
      <select data-pers="${i}" title="${o.personality === 'random' ? 'A personality is picked at random when the game starts' : PERSONALITIES[o.personality].text}">
        <option value="random" ${o.personality === 'random' ? 'selected' : ''}>🎲 Random personality</option>
        ${PERSONALITY_ORDER.map(k => `<option value="${k}" ${o.personality === k ? 'selected' : ''}>${PERSONALITIES[k].icon} ${PERSONALITIES[k].name}: ${PERSONALITIES[k].text}</option>`).join('')}
      </select>` : ''}
    ${teamButtons('steam', i, o.team || 0, true)}
  </div>`;
}
// teams: seats with the same letter are allies (shared sight, they win together); "No team" = on their own
export const teamButtons = (key, i, team, enabled) => `<div class="seg small-seg team-seg" title="Team: seats on the same team are allies">${[0, 1, 2, 3, 4].map(t => `<button data-${key}="${i}:${t}" class="${team === t ? 'on' : ''}" ${enabled ? '' : 'disabled'}>${t ? 'Team ' + 'ABCD'[t - 1] : 'No team'}</button>`).join('')}</div>`;
const setupTeamsOk = () => { const t = setup.seats.slice(0, setup.players).map((o, i) => o.team || 'solo' + i); return new Set(t).size > 1; };
function seatNote() {
  const humans = setup.seats.slice(0, setup.players).filter(o => o.seat !== 'ai').length;
  if (!humans) return '<b>Spectator mode:</b> every seat is a computer. Sit back and watch the admirals fight it out, with the whole map revealed.';
  return 'You play against the computer, in real time: pause any time with Space (you can still give orders while paused).';
}
function setupPage() {
  const max = MAP_SIZES[setup.size].maxPlayers;
  if (setup.players > max) setup.players = max;
  setup.seats.forEach((o, j) => { if (o.seat !== 'ai' && setup.seats.findIndex(x => x.seat !== 'ai') !== j) o.seat = 'ai'; }); // (one person per screen)
  return `<div class="home-card">
    <h2>New game</h2>
    <div class="setup-cols">
      <div>
        <div class="setup-group">
          <div class="label">Map size</div>
          <div class="seg">${Object.entries(MAP_SIZES).filter(([, m]) => !m.hidden).map(([k, m]) => `
            <button data-size="${k}" class="${setup.size === k ? 'on' : ''}">${m.name}<small>${m.w}×${m.h}${m.maxPlayers < 4 ? ` · up to ${m.maxPlayers} players` : ''}</small></button>`).join('')}
          </div>
        </div>
        <div class="setup-group">
          <div class="label">Map type</div>
          <div class="seg wrap">${mapTypeButtons(setup.mapType, 'maptype')}</div>
          <div class="muted small" style="margin-top:4px">${(MAP_TYPES[setup.mapType] || { desc: 'Any of the map types, picked from the map seed.' }).desc}</div>
        </div>
        <div class="setup-group">
          <div class="label">Map seed <span class="muted small">(optional)</span></div>
          <input class="text-in" data-seed placeholder="blank = a new map" value="${escapeHtml(setup.seed || '')}" maxlength="24" title="The same seed, map size, player count, type and layout always makes the same map. Every game's seed is shown on its results page.">
        </div>
        <div class="setup-group">
          <div class="label">Map layout</div>
          <div class="seg">
            <button data-mirror="1" class="${setup.mirror !== false ? 'on' : ''}" title="Every player's side of the map is a mirror image of the others: same islands, same oil, same distances.">⚖️ Mirrored<small>fair: same side for everyone</small></button>
            <button data-mirror="0" class="${setup.mirror === false ? 'on' : ''}" title="Islands and No Man's Sea oil are placed at random. One side may get luckier.">🎲 Random<small>one side may get lucky</small></button>
          </div>
        </div>
        <div class="setup-group">
          <div class="label">World events</div>
          ${eventsPicker(setup.events, 'ev')}
        </div>
        <div class="setup-group">
          <div class="label">Fog of war</div>
          <div class="seg">${FOG_MODES.map(f => `<button data-fog="${f.id}" class="${fogMode(setup.fog) === f.id ? 'on' : ''}" title="${f.text}">${f.icon} ${f.name}<small>${f.short}</small></button>`).join('')}</div>
        </div>
        <div class="setup-group">
          <div class="label">Commander levels</div>
          <div class="seg">
            <button data-clvl="0" class="${setup.commanderLevel1 ? '' : 'on'}" title="Each player's commander plays at the level their profile has reached (bots by difficulty).">🎖️ Profile levels<small>as levelled up</small></button>
            <button data-clvl="1" class="${setup.commanderLevel1 ? 'on' : ''}" title="Every commander plays at level 1: just the core perk, no exclusive ship.">1️⃣ All level 1<small>an even start</small></button>
          </div>
        </div>
        <div class="setup-group">
          <div class="label">Ways to win</div>
          <div class="seg">${Object.entries(VICTORIES).filter(([k]) => k === 'conquest' || k === 'postoil').map(([k, v]) => `
            <button data-vic="${k}" class="${v.always || setup.victory[k] ? 'on' : ''}" ${v.always ? 'disabled' : ''} title="${v.text}">${v.icon} ${v.name}<small>${v.always ? 'always on' : setup.victory[k] ? 'on' : 'off'}</small></button>`).join('')}
          </div>
          <div class="muted small" style="margin-top:4px">Conquest: destroy every enemy base. Post-Oil: finish a Deep-Sea Fusion Plant at a Hub base.
          </div>
        </div>
      </div>
      <div>
        <div class="setup-group">
          <div class="label">Players</div>
          <div class="seg">${[2, 3, 4].map(n => `
            <button data-players="${n}" class="${setup.players === n ? 'on' : ''}" ${n > max ? 'disabled' : ''}>${n} players</button>`).join('')}
          </div>
          <div class="seats">${Array.from({ length: setup.players }, (_, i) => seatRow(i)).join('')}</div>
        </div>
        <p class="muted small" style="margin-top:14px">${setup.players === 2 ? 'Homes on the left and right, No Man\'s Sea in the middle.' : 'Homes in the corners' + (setup.players === 3 ? ' and bottom middle' : '') + ', No Man\'s Sea in between.'}
        ${seatNote()}</p>
      </div>
    </div>
    <div class="row" style="margin-top:18px">
      <button class="primary big" data-start ${setupTeamsOk() ? '' : 'disabled'}>Start game</button>${setupTeamsOk() ? '' : '<span class="muted small">Everyone is on one team: put someone on another.</span>'}
      <button class="big ghost" data-back>Back</button>
    </div>
  </div>`;
}
function startGame() {
  // random personalities and factions are rolled here; the match itself runs on its own page (rts.html)
  const seats = setup.seats.slice(0, setup.players).map((o, i) => {
    const faction = rollFaction(o.faction);
    if (o.seat === 'ai') return { seat: 'ai', name: `${faction === 'tide' ? 'Free Tide' : 'Navy'} ${['I', 'II', 'III', 'IV'][i]}`, difficulty: o.difficulty, personality: o.personality === 'random' ? PERSONALITY_ORDER[Math.floor(Math.random() * PERSONALITY_ORDER.length)] : o.personality, faction, ...resolveCommander(o, faction, true) };
    const prof = seatProfile(o);
    return { seat: 'human', faction, name: prof?.name || 'You', ...resolveCommander(o, faction, false, setup.commanderLevel1), ...(prof ? { profile: prof.id } : {}) };
  });
  const cfg = { size: setup.size, mapType: setup.mapType, seed: setup.seed ? seedOf(setup.seed) : undefined, mirror: setup.mirror !== false, fog: fogMode(setup.fog), events: eventsOpt(setup.events), victory: { postoil: setup.victory.postoil !== false }, commanderLevel1: !!setup.commanderLevel1, players: seats,
    teams: setup.seats.slice(0, setup.players).map(o => o.team || 0) };
  try { sessionStorage.setItem('lrs-rts', JSON.stringify(cfg)); } catch { /* (private mode: the page falls back to a quick 1-v-1) */ }
  location.href = 'rts.html';
}

// ---------- load ----------
function loadPage() {
  const saves = listSaves();
  const row = e => `<div class="save-row">
      <div class="sv-main">
        <div class="sv-name">${e.kind === 'auto' ? '🔄 ' : '💾 '}${escapeHtml(e.name)} <span class="muted small">· ${clock(e.t || 0)} in${e.mission ? '' : e.size ? ` · ${MAP_SIZES[e.size]?.name || e.size} map` : ''}${e.over ? ' · finished' : ''} · ${ago(e.savedAt)}</span></div>
        <div class="cc-players">${playersLine(e)}</div>
      </div>
      <div class="sv-actions">
        <button class="primary" data-loadid="${e.id}">Load</button>
        ${e.kind === 'manual' ? `<button class="ghost" data-rename="${e.id}" title="Rename">✏️</button>` : ''}
        <button class="ghost" data-export="${e.id}" title="Download as a file">⬇️</button>
        <button class="ghost" data-del="${e.id}" title="Delete">🗑</button>
      </div>
    </div>`;
  return `<div class="home-card">
    <h2>Load game</h2>
    <p class="muted small">🔄 The autosave is the game you were last playing, kept up to date as you play. 💾 Saved games are the ones you saved from a game's Esc menu (up to 10). ⬇️ downloads a save as a file, to keep or move to another device.</p>
    <div class="save-list">${saves.length ? saves.map(row).join('') : '<p class="muted">No saved games yet.</p>'}</div>
    <div class="row" style="margin-top:16px">
      <label class="button-like"><input type="file" accept=".json,application/json" data-import hidden>⬆️ Import a save file</label>
      <button class="big ghost" data-back>Back</button>
    </div>
  </div>`;
}
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- how to play ----------
function helpPage() {
  return `<div class="home-card rules help-page">
    <h2>📖 How to play</h2>
    <p>Two to four admirals, one sea, in real time. Drill the oil, sell it, build a fleet, and destroy every enemy base, or finish a Deep-Sea Fusion Plant first. Pause any time with <b>Space</b> (you can still give orders while paused). New to it? <b>Campaign → Mission 1</b> walks you through the basics.</p>
    ${HELP_HTML.replace('<h2>Controls</h2>', '<h3>Controls</h3>')}
    <div class="row" style="margin-top:16px"><button class="big ghost" data-back>Back</button></div>
  </div>`;
}

// a little box asking for a save name
function askName(title, value, onOk, onCancel) {
  showOverlay(`<h2>${title}</h2>
    <input class="text-in" data-name maxlength="40" value="${escapeHtml(value)}">
    <div class="row" style="margin-top:16px"><button class="primary big" data-ok>Save</button><button class="big ghost" data-no>Cancel</button></div>`,
  (card, close) => {
    const inp = card.querySelector('[data-name]');
    inp.focus(); inp.select();
    const ok = () => { close(); onOk(inp.value.trim() || value); };
    card.querySelector('[data-ok]').onclick = ok;
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); ok(); } };
    card.querySelector('[data-no]').onclick = () => { close(); onCancel?.(); };
  });
}

// ---------- online ----------
function onlinePage() {
  const recent = recentGames();
  return `<div class="home-card online-card">
    <h2>🌐 Online</h2>
    <p class="muted small">Play with friends over the internet: one player hosts and shares a short code, the others join with it. Computer players can fill any seat.${transportName() === 'local' ? ' <b>Same-browser mode</b> (?net=local): games connect between tabs of this browser only.' : ''}</p>
    ${(() => { const sv = rtsSaved(); return sv ? `<div class="home-card inner resume-card"><h3>Your game ${escapeHtml(sv.code)} is still saved</h3><p class="muted small">${sv.names.map(escapeHtml).join(' vs ')} · saved ${ago(sv.savedAt)}. Open it again and everyone else reconnects by themselves.</p><button class="primary big" data-resumerts>▶ Resume hosting ${escapeHtml(sv.code)}</button></div>` : ''; })()}
    <div class="setup-group"><div class="label">Your name</div>
      <input class="text-in" data-myname maxlength="20" placeholder="Admiral" value="${escapeHtml(myName())}"></div>
    <div class="online-cols">
      <div class="home-card inner">
        <h3>Host a game</h3>
        <p class="muted small">You pick the map and seats, get a code to share, and start when everyone's in. Your browser runs the game, so keep it open while you play.</p>
        <button class="primary big" data-host>Host a game</button>
      </div>
      <div class="home-card inner">
        <h3>Join a game</h3>
        <input class="text-in code-in" data-code maxlength="6" placeholder="CODE" value="${escapeHtml(normCode(homeOpts.code || ''))}">
        <button class="primary big" data-join style="margin-top:8px">Join</button>
      </div>
    </div>
    ${recent.length ? `<div class="setup-group"><div class="label">Your recent online games</div>
      ${recent.map(g => `<div class="save-row"><div class="sv-main"><div class="sv-name">${g.code} <span class="muted small">· ${g.host ? 'you hosted' : 'you joined'} · ${ago(g.at)}</span></div></div>
         <div class="sv-actions">${g.host ? '' : `<button class="primary" data-rejoin="${g.code}">Rejoin</button>`}<button class="ghost" data-forget="${g.code}" title="Remove from this list">✕</button></div></div>`).join('')}</div>` : ''}
    ${relaySettings()}
    <div class="row" style="margin-top:16px"><button class="big ghost" data-back>Back</button></div>
  </div>`;
}
function relaySettings() {
  const r = myRelay() || {};
  return `<details class="relay-box" ${homeOpts.relayOpen ? 'open' : ''}>
    <summary>⚙️ Connection settings <span class="muted small">· if players can't connect</span></summary>
    <p class="muted small">Browsers usually connect straight to each other. Behind some routers and firewalls (mobile data, offices, schools) they can't, and need a <b>relay</b> to pass messages along. A free public relay is always tried${RELAYS.length ? `, plus ${RELAYS.length} set up for this site` : ''}. If it's slow or full, add your own here (free tiers exist, e.g. Cloudflare Realtime TURN or Metered.ca's Open Relay). It's kept in this browser; one player having a working relay is usually enough.</p>
    <div class="relay-grid">
      <label>Relay address<input class="text-in" data-relayurls placeholder="turn:relay.example.com:3478" value="${escapeHtml(r.urls || '')}"></label>
      <label>Username<input class="text-in" data-relayuser value="${escapeHtml(r.username || '')}" autocomplete="off"></label>
      <label>Password<input class="text-in" type="password" data-relaypass value="${escapeHtml(r.credential || '')}" autocomplete="off"></label>
    </div>
    <div class="row" style="margin-top:8px">
      <button data-relaysave>Save</button>
      <button class="ghost" data-relaytest>🔍 Test my connection</button>
      ${r.urls ? '<button class="ghost" data-relayclear>Remove</button>' : ''}
    </div>
    <div class="muted small" data-relayresult></div>
  </details>`;
}

function lobbyPage() {
  const s = N.s;
  if (!s) return onlinePage();
  const host = s.role === 'host', L = s.lobby;
  if (!L) return `<div class="home-card"><h2>Joining ${s.code}…</h2><p class="muted">Waiting for the host.</p><div class="row"><button class="big ghost" data-leavelobby>Cancel</button></div></div>`;
  const max = MAP_SIZES[L.size].maxPlayers;
  const seatRowOnline = i => {
    const o = L.seats[i];
    const tag = o.kind === 'host' ? `<span class="seat-tag">⭐ ${escapeHtml(host ? (myName() || 'You') + ' (you, host)' : (L.hostName || 'Host') + ' (host)')}</span>`
      : o.kind === 'online' ? `<span class="seat-tag ${o.clientId ? '' : 'muted'}">${o.clientId ? '🧑 ' + escapeHtml(o.name || 'Admiral') + (!host && i === s.seat ? ' (you)' : '') : '⏳ waiting for a player…'}</span>`
      : `<span class="seat-tag">🤖 ${DIFFICULTY[o.difficulty].name}${o.personality !== 'random' ? ' · ' + PERSONALITIES[o.personality].name : ''}</span>`;
    // factions: the host picks for itself and the CPUs; each online player picks their own
    const mine = host ? o.kind !== 'online' : i === s.seat;
    const fac = factionButtons(host && o.kind !== 'online' ? 'ofac' : 'omyfac', i, o.faction, mine ? '' : 'disabled');
    // commanders: your own seat picks from your profile; CPUs pick to suit; others show what they chose
    const youSeat = host ? o.kind === 'host' : i === s.seat;
    const cmd = youSeat ? commanderSelect(host ? 'ocmd' : 'omycmd', i, { ...o, profile: myProfileId() }, o.faction, false)
      : o.kind === 'ai' ? (host ? commanderSelect('ocmd', i, o, o.faction, true) : `<span class="seat-tag muted">${o.commander === 'none' ? '— No commander' : COMMANDERS[o.commander] ? `${COMMANDERS[o.commander].icon} ${COMMANDERS[o.commander].name}` : '🎲 Commander to suit'}</span>`)
      : o.clientId ? `<span class="seat-tag muted">${commanderTag(o.commander, o.cmds)}</span>` : '';
    const ctrls = host && o.kind !== 'host' ? `<div class="seg small-seg">
        <button data-oseat="${i}:online" class="${o.kind === 'online' ? 'on' : ''}">🌐 Online player</button>
        <button data-oseat="${i}:ai" class="${o.kind === 'ai' ? 'on' : ''}">🤖 CPU</button></div>
      ${o.kind === 'ai' ? `<div class="seg small-seg">${DIFFICULTY_ORDER.map(k => `<button data-odiff="${i}:${k}" class="${o.difficulty === k ? 'on' : ''}">${DIFFICULTY[k].icon} ${DIFFICULTY[k].name}</button>`).join('')}</div>
        <select data-opers="${i}"><option value="random" ${o.personality === 'random' ? 'selected' : ''}>🎲 Random personality</option>${PERSONALITY_ORDER.map(k => `<option value="${k}" ${o.personality === k ? 'selected' : ''}>${PERSONALITIES[k].icon} ${PERSONALITIES[k].name}</option>`).join('')}</select>` : ''}` : '';
    // teams: the host sets them (same letter = allies: shared sight, they win together)
    const team = teamButtons('oteam', i, o.team || 0, host);
    return `<div class="seat-row" style="--c:${PLAYER_COLORS[i]}"><span class="chip" style="--c:${PLAYER_COLORS[i]}">Player ${i + 1}</span>${tag}${fac}${cmd}${team}${ctrls}</div>`;
  };
  const seg = (label, items) => `<div class="setup-group"><div class="label">${label}</div><div class="seg">${items}</div></div>`;
  const ro = !host ? 'disabled' : '';
  return `<div class="home-card">
    <div class="lobby-head">
      <div><h2>Game ${s.code}</h2><div class="muted small">${host ? 'Share the code or the link. Players appear here as they join.' : 'The host is setting up the game. It starts when they press Start.'}</div></div>
      <div class="code-box"><div class="code-big">${s.code}</div>${host ? `<button class="ghost" data-copylink>📋 Copy invite link</button>` : ''}</div>
    </div>
    <div class="setup-cols">
      <div>
        ${seg('Map size', Object.entries(MAP_SIZES).filter(([, m]) => !m.hidden).map(([k, m]) => `<button data-osize="${k}" class="${L.size === k ? 'on' : ''}" ${ro}>${m.name}<small>${m.w}×${m.h}</small></button>`).join(''))}
        ${seg('Map type', `<span class="seg wrap">${mapTypeButtons(L.mapType, 'omaptype', ro)}</span>`)}
        <div class="setup-group"><div class="label">Map seed <span class="muted small">(optional)</span></div><input class="text-in" data-oseed placeholder="blank = a new map" value="${escapeHtml(L.seed || '')}" maxlength="24" ${ro}></div>
        ${seg('Map layout', `<button data-omirror="1" class="${L.mirror !== false ? 'on' : ''}" ${ro}>⚖️ Mirrored</button><button data-omirror="0" class="${L.mirror === false ? 'on' : ''}" ${ro}>🎲 Random</button>`)}
        <div class="setup-group"><div class="label">World events</div>${eventsPicker(L.events, 'oev', ro)}</div>
        ${seg('Fog of war', FOG_MODES.map(f => `<button data-ofog="${f.id}" class="${fogMode(L.fog) === f.id ? 'on' : ''}" ${ro} title="${f.text}">${f.icon} ${f.name}</button>`).join(''))}
        ${seg('Commander levels', `<button data-oclvl="0" class="${L.commanderLevel1 ? '' : 'on'}" ${ro} title="Everyone plays their commander at their profile's level">🎖️ Profile levels</button><button data-oclvl="1" class="${L.commanderLevel1 ? 'on' : ''}" ${ro} title="Every commander plays at level 1">1️⃣ All level 1</button>`)}
        ${seg('Ways to win', Object.entries(VICTORIES).filter(([k]) => k === 'conquest' || k === 'postoil').map(([k, v]) => `<button data-ovic="${k}" class="${v.always || L.victory[k] ? 'on' : ''}" ${v.always || !host ? 'disabled' : ''} title="${v.text}">${v.icon} ${v.name}</button>`).join(''))}
      </div>
      <div>
        ${seg('Players', [2, 3, 4].map(n => `<button data-oplayers="${n}" class="${L.players === n ? 'on' : ''}" ${n > max || !host ? 'disabled' : ''}>${n} players</button>`).join(''))}
        <div class="seats">${Array.from({ length: L.players }, (_, i) => seatRowOnline(i)).join('')}</div>
      </div>
    </div>
    <div class="setup-group"><div class="label">Chat</div><div data-chatslot></div></div>
    <div class="row" style="margin-top:18px">
      ${host ? `<button class="primary big" data-ostart ${lobbyReady(L) && teamsOk(L) ? '' : 'disabled'}>Start game</button>${!lobbyReady(L) ? '<span class="muted small">Waiting for every online seat to fill (or make it a CPU).</span>' : !teamsOk(L) ? '<span class="muted small">Everyone is on one team: put someone on another.</span>' : ''}` : '<span class="muted small">When the host starts, the game opens on its own page and you reconnect there.</span>'}
      <button class="big ghost" data-leavelobby>${host ? 'Close the game' : 'Leave'}</button>
    </div>
  </div>`;
}

function bindOnline(view, h, on) {
  if (view === 'online') {
    const nameIn = h.querySelector('[data-myname]'), codeIn = h.querySelector('[data-code]');
    nameIn.oninput = () => setMyName(nameIn.value.trim());
    codeIn.oninput = () => { codeIn.value = normCode(codeIn.value); };
    codeIn.onkeydown = e => { if (e.key === 'Enter') h.querySelector('[data-join]').click(); };
    const go = async (fn, b) => {
      if (!myName()) setMyName(nameIn.value.trim() || 'Admiral');
      b.disabled = true; b.textContent = 'Connecting…';
      try { await fn(); showHome('lobby'); } catch (err) { toast(err.message); showHome('online', { code: codeIn.value }); }
    };
    on('[data-host]', b => go(() => hostLobby(), b));
    on('[data-resumerts]', () => { const sv = rtsSaved(); if (sv) resumeRts(sv); });
    on('[data-join]', b => { const c = normCode(codeIn.value); if (c.length < 4) { toast('Type the 4-letter code first.'); return; } go(() => join(c), b); });
    on('[data-rejoin]', b => go(() => join(b.dataset.rejoin), b));
    on('[data-forget]', b => { forgetGame(b.dataset.forget); showHome('online'); });
    const relayForm = () => ({ urls: h.querySelector('[data-relayurls]').value.trim(), username: h.querySelector('[data-relayuser]').value.trim(), credential: h.querySelector('[data-relaypass]').value });
    on('[data-relaysave]', () => { const r = relayForm(); setMyRelay(r.urls ? r : null); toast(r.urls ? 'Relay saved.' : 'Relay removed.'); showHome('online', { relayOpen: true }); });
    on('[data-relayclear]', () => { setMyRelay(null); toast('Relay removed.'); showHome('online', { relayOpen: true }); });
    on('[data-relaytest]', async b => {
      const out = h.querySelector('[data-relayresult]');
      b.disabled = true; out.textContent = 'Testing… (a few seconds)';
      try {
        const r = await testConnection();
        out.innerHTML = r.error ? r.error : [
          r.srflx ? '✅ Direct connections: your public address was found.' : '⚠️ Direct connections: couldn\'t find your public address (a firewall may be blocking it).',
          r.relay ? '✅ Relay: answered. Players should be able to connect even through strict routers.' : '❌ Relay: no answer. If players can\'t connect, check the relay address and login (or add one).',
        ].join('<br>');
      } catch (err) { out.textContent = 'Test failed: ' + err.message; }
      b.disabled = false;
    });
  }
  if (view === 'lobby') {
    on('[data-leavelobby]', () => { leaveOnline(); showHome('online'); });
    on('[data-copylink]', () => { navigator.clipboard?.writeText(joinLink(N.s.code)).then(() => toast('Invite link copied.'), () => toast(joinLink(N.s.code))); });
    on('[data-omyfac]', b => pickMySeat({ faction: b.dataset.omyfac.split(':')[1], commander: 'auto', cmds: profileTable(activeProfile()) })); // (online players pick their own faction)
    h.querySelectorAll('[data-omycmd]').forEach(el => el.onchange = () => pickMySeat({ commander: el.value, cmds: profileTable(activeProfile()) }));
    // (tell the host your commander levels once you have a seat, even if you never touch the picker)
    if (N.s?.role !== 'host' && N.s?.lobby && N.s.seat != null && !N.s.sentCmds) { N.s.sentCmds = true; pickMySeat({ cmds: profileTable(activeProfile()) }); }
    if (N.s?.role !== 'host') return;
    const L = N.s.lobby, re = changes => { setLobby(changes); showHome('lobby'); };
    on('[data-osize]', b => { const m = MAP_SIZES[b.dataset.osize]; re({ size: b.dataset.osize, players: Math.min(L.players, m.maxPlayers) }); });
    on('[data-omirror]', b => re({ mirror: b.dataset.omirror === '1' }));
    on('[data-ofog]', b => re({ fog: b.dataset.ofog }));
    on('[data-omaptype]', b => re({ mapType: b.dataset.omaptype }));
    const lev = () => (L.events && typeof L.events === 'object' ? L.events : { mode: L.events || 'off', kinds: [...EVENT_ORDER], pace: 'light' });
    on('[data-oevmode]', b => re({ events: { ...lev(), mode: b.dataset.oevmode } }));
    on('[data-oevpace]', b => re({ events: { ...lev(), pace: b.dataset.oevpace } }));
    h.querySelectorAll('[data-oevkind]').forEach(c => c.onchange = () => {
      const kinds = new Set(lev().kinds || []);
      if (c.checked) kinds.add(c.dataset.oevkind); else kinds.delete(c.dataset.oevkind);
      re({ events: { ...lev(), kinds: EVENT_ORDER.filter(k => kinds.has(k)) } });
    });
    const oseed = h.querySelector('[data-oseed]');
    if (oseed && N.s.role === 'host') oseed.onchange = () => re({ seed: oseed.value.trim() });
    on('[data-oteam]', b => { const [i, t] = b.dataset.oteam.split(':'); const seats = [...L.seats]; seats[i] = { ...seats[i], team: +t }; re({ seats }); });
    on('[data-ovic]', b => re({ victory: { ...L.victory, [b.dataset.ovic]: !L.victory[b.dataset.ovic] } }));
    on('[data-oplayers]', b => re({ players: Number(b.dataset.oplayers) }));
    on('[data-oseat]', b => { const [i, k] = b.dataset.oseat.split(':'); const seats = [...L.seats]; seats[i] = { ...seats[i], kind: k, ...(k === 'ai' ? { clientId: null, name: null } : {}) }; re({ seats }); });
    on('[data-odiff]', b => { const [i, k] = b.dataset.odiff.split(':'); const seats = [...L.seats]; seats[i] = { ...seats[i], difficulty: k }; re({ seats }); });
    h.querySelectorAll('[data-opers]').forEach(sel => sel.onchange = () => { const seats = [...L.seats]; seats[sel.dataset.opers] = { ...seats[sel.dataset.opers], personality: sel.value }; re({ seats }); });
    on('[data-ofac]', b => { const [i, k] = b.dataset.ofac.split(':'); const seats = [...L.seats]; seats[i] = { ...seats[i], faction: k, commander: 'auto' }; re({ seats }); });
    h.querySelectorAll('[data-ocmd]').forEach(el => el.onchange = () => { const seats = [...L.seats]; seats[el.dataset.ocmd] = { ...seats[el.dataset.ocmd], commander: el.value }; re({ seats }); });
    on('[data-oclvl]', b => re({ commanderLevel1: b.dataset.oclvl === '1' }));
    on('[data-ostart]', () => { if (lobbyReady(L) && teamsOk(L)) startOnlineGame(); });
  }
}

// ---------- wiring ----------
function bind(view) {
  const h = home(), on = (sel, fn) => h.querySelectorAll(sel).forEach(b => b.addEventListener('click', e => fn(b, e)));
  on('[data-back]', () => showHome('main'));
  bindOnline(view, h, on);
  if (view === 'main') {
    on('[data-resume]', () => hideHome());
    const vol = h.querySelector('[data-volume]');
    if (vol) { vol.oninput = () => { setMuted(+vol.value === 0); if (+vol.value > 0) setVolume(+vol.value); }; vol.onchange = () => play('gun'); }
    on('[data-testsound]', () => {
      if (muted()) { setMuted(false); if (vol && +vol.value === 0) { vol.value = 0.6; setVolume(0.6); } }
      play('heavy'); play('boom', 0.5);
      setTimeout(() => {
        const c = soundCheck(), note = h.querySelector('[data-soundnote]');
        if (note) note.textContent = c.state === 'running' ? 'If you heard nothing, check your device volume (and the silent switch on a phone).'
          : c.state === 'none' ? 'This browser doesn\'t support web audio.' : `Your browser is holding the sound back (${c.state}): click anywhere on the page, then Test again.`;
      }, 900);
    });
    on('[data-continue]', () => { const a = latestAuto(); if (a) playSave(a.id); });
    on('[data-new]', () => showHome('setup'));
    on('[data-load]', () => showHome('load'));
    on('[data-online]', () => showHome(online() ? 'lobby' : 'online'));
    on('[data-lab]', () => showHome('lab'));
    on('[data-mapmaker]', () => openMapMaker());
    on('[data-commanders]', () => showHome('commanders'));
    on('[data-campaign]', () => showHome('campaign'));
    on('[data-achievements]', () => showHome('achievements'));
    on('[data-help]', () => showHome('help'));
  }
  if (view === 'setup') {
    const re = () => showHome('setup');
    on('[data-size]', b => { setup.size = b.dataset.size; re(); });
    on('[data-maptype]', b => { setup.mapType = b.dataset.maptype; re(); });
    on('[data-evmode]', b => { setup.events = { ...setup.events, mode: b.dataset.evmode }; re(); });
    on('[data-evpace]', b => { setup.events = { ...setup.events, pace: b.dataset.evpace }; re(); });
    h.querySelectorAll('[data-evkind]').forEach(c => c.onchange = () => {
      const kinds = new Set(setup.events.kinds || []);
      if (c.checked) kinds.add(c.dataset.evkind); else kinds.delete(c.dataset.evkind);
      setup.events = { ...setup.events, kinds: EVENT_ORDER.filter(k => kinds.has(k)) };
    });
    const seedIn = h.querySelector('[data-seed]');
    if (seedIn) seedIn.oninput = () => { setup.seed = seedIn.value; };
    on('[data-vic]', b => { setup.victory[b.dataset.vic] = !setup.victory[b.dataset.vic]; re(); });
    on('[data-mirror]', b => { setup.mirror = b.dataset.mirror === '1'; re(); });
    on('[data-fog]', b => { setup.fog = b.dataset.fog; re(); });
    on('[data-players]', b => { setup.players = Number(b.dataset.players); re(); });
    on('[data-seat]', b => { const [i, v] = b.dataset.seat.split(':'); if (v === 'human') setup.seats.forEach((o, j) => { if (j !== +i && o.seat !== 'ai') o.seat = 'ai'; }); setup.seats[i].seat = v; re(); }); // (one person per screen)
    on('[data-diff]', b => { const [i, v] = b.dataset.diff.split(':'); setup.seats[i].difficulty = v; re(); });
    on('[data-fac]', b => { const [i, v] = b.dataset.fac.split(':'); setup.seats[i].faction = v; setup.seats[i].commander = 'auto'; re(); });
    h.querySelectorAll('[data-cmd]').forEach(s => s.onchange = () => { setup.seats[s.dataset.cmd].commander = s.value; re(); });
    h.querySelectorAll('[data-prof]').forEach(s => s.onchange = () => { setup.seats[s.dataset.prof].profile = s.value; setup.seats[s.dataset.prof].commander = 'auto'; re(); });
    on('[data-clvl]', b => { setup.commanderLevel1 = b.dataset.clvl === '1'; re(); });
    h.querySelectorAll('[data-pers]').forEach(sel => sel.onchange = () => { setup.seats[sel.dataset.pers].personality = sel.value; re(); });
    on('[data-start]', () => { if (setupTeamsOk()) startGame(); });
    on('[data-steam]', b => { const [i, t] = b.dataset.steam.split(':'); setup.seats[i].team = +t; re(); });
  }
  if (view === 'campaign' || view === 'achievements') bindCampaign(h, view);
  if (view === 'commanders') bindCommanders(h, () => { const y = home().scrollTop; showHome('commanders'); home().scrollTop = y; }, toast);
  if (view === 'lab') bindLab(h, () => { const y = home().scrollTop; showHome('lab'); home().scrollTop = y; });
  if (view === 'load') {
    on('[data-loadid]', b => playSave(b.dataset.loadid));
    on('[data-export]', b => { if (!exportSave(b.dataset.export)) toast("That save couldn't be read."); });
    on('[data-rename]', b => {
      const e = listSaves().find(x => x.id === b.dataset.rename);
      askName('Rename save', e?.name || '', name => { renameSave(b.dataset.rename, name); showHome('load'); }, () => showHome('load'));
    });
    on('[data-del]', b => {
      const e = listSaves().find(x => x.id === b.dataset.del);
      showConfirm('Delete this save?', `${escapeHtml(e?.name || 'This save')} will be gone for good.`, 'Delete', () => { deleteSave(b.dataset.del); showHome('load'); }, () => showHome('load'));
    });
    const inp = h.querySelector('[data-import]');
    if (inp) inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      let data = null;
      try { data = JSON.parse(await f.text()); } catch { toast("That file isn't a Last Rig Standing save."); return; }
      const r = importSave(data);
      toast(r.ok ? 'Save imported.' : r.why); if (r.ok) showHome('load');
    };
  }
}

// Esc on the menu goes back to the game (or up a page)
document.addEventListener('keydown', e => {
  if (!homeOpen() || !document.getElementById('overlay').classList.contains('hidden')) return;
  if (e.key !== 'Escape') return;
  const view = home().dataset.view;
  if (view !== 'main' && view !== 'lobby') showHome('main');
});

// the background art: the rig from the favicon, big and faint, with a flare
const RIG_ART = `<svg class="home-rig" viewBox="0 0 64 64" aria-hidden="true">
  <path d="M32 6 L22 40 H42 Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M27.5 22 H36.5 M25 31 H39 M28.5 22 L39 31 M35.5 22 L25 31" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
  <rect x="14" y="39" width="36" height="5" rx="1.5" fill="currentColor"/>
  <path d="M18 44 V58 M46 44 V58 M32 44 V58" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M32 6 V1.5 L38 3.5 L32 5.5" fill="currentColor"/>
</svg>`;

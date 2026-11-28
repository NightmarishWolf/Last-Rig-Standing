// ============================================================
// RTS · the campaign on screen: the briefing before a mission, the comms box (whoever is talking, with
// their portrait, or your current orders), the goals card (main goal, progress, time, secondary goals),
// HUD parts a mission keeps hidden until they're taught, and the result (rank, rewards, next mission).
// The missions and their rules are in ./campaign.
// ============================================================
import * as R from './campaign/runner.js';
import { ARCS, MISSIONS } from './campaign/index.js';
import { CHARACTERS, portraitSVG, preloadPortraits } from '../campaign/portraits.js';
import { rankColor } from '../campaign/score.js';
import { COMMANDERS } from '../data/commanders.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { activeProfile, campaignChoices, campaignProgress, dabloons, grantCosmetics, recordMission } from '../app/profile.js';
import { achievementLine, earn } from '../app/achievements.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rankBadge = (r, big) => (r ? `<span class="rank-badge ${big ? 'big' : ''}" style="--rc:${rankColor(r)}">${r}</span>` : '');
export const hidden = (G, part) => !!(G?.camp && R.missionOf(G).hide?.includes(part));

// Enter (or Space while someone is talking) reads the next line
export function campaignKeys(G, e) {
  if (!R.currentLine(G) || R.pendingChoice(G)) return false;
  if (e.key === 'Enter' || (e.key === ' ' && R.talkPause(G))) { e.preventDefault(); R.readLine(G); return true; }
  return false;
}

// ---------- the comms box and the goals card (a few times a second) ----------
let seenAch = 0, commsSig = '', goalsSig = '';
export function campHud(G, V) {
  const M = G.camp, def = R.missionOf(G);
  // achievements earned during the mission pop up right away
  if (M.ach.length > seenAch) { try { earn(activeProfile().id, M.ach.slice(seenAch), def.commander.id); } catch { /* (no profile) */ } seenAch = M.ach.length; }
  const ln = R.currentLine(G), step = R.currentStep(G), who = ln ? ln.who : 'sato', c = CHARACTERS[who];
  let body;
  if (ln) {
    const left = M.queue.length - M.qi;
    body = `<div class="cm-who">${esc(c?.name || who)}${c?.radio ? ' <span class="muted small">· radio</span>' : ''}</div><div class="cm-text">${esc(ln.text)}</div>
      ${ln.choice ? `<div class="cm-act">${ln.choice.options.map(o => `<button class="primary" data-cpick="${esc(o.id)}">${esc(o.label)}</button>`).join('')}</div>`
        : `<div class="cm-act"><button class="primary" data-cnext>${left > 1 ? 'Next ▸' : 'Continue ▸'} <span class="key">Enter</span></button>${left > 2 ? '<button data-cskip>Skip</button>' : ''}${R.talkPause(G) ? '<span class="muted small">The game waits while you read.</span>' : ''}</div>`}`;
  } else if (step?.do && !M.outcome) body = `<div class="cm-who">Orders</div><div class="cm-text orders">▶ ${typeof step.do === 'function' ? step.do(G, M) : step.do}</div>`;
  else body = `<div class="cm-who">Orders</div><div class="cm-text orders">${esc(R.goalsNow(G).main)}.</div>`;
  const html = `<div class="cm-portrait ${ln ? 'talking' : ''}">${portraitSVG(who, ln?.mood || 'neutral', 84)}</div><div class="cm-body">${body}</div>`;
  if (html !== commsSig) { $('#comms').innerHTML = html; commsSig = html; }
  $('#comms').classList.remove('hidden');
  // the goals card
  const g = R.goalsNow(G), sec = R.secondaryNow(G), t = M.wonAt ?? G.t;
  const ghtml = `<div class="gl-title">Mission ${def.n}: ${esc(def.title)}</div>
    <div class="gl-main">◆ ${esc(g.main)}${g.progress ? `<div class="gl-prog">${esc(g.progress)}</div>` : ''}</div>
    <div class="gl-time">⏱ ${R.fmtTime(t)} <span class="muted">· par ${R.fmtTime(def.par)}${g.deadline ? ` · time left ${R.fmtTime(Math.max(0, g.deadline - G.t))}` : ''}</span></div>
    ${sec.map(s => `<div class="gl-sec ${s.ok === false ? 'failed' : ''}" data-tip="${esc(s.desc)}">${s.ok === false ? '✗' : '◇'} ${esc(s.name)}</div>`).join('')}
    <button class="gl-brief" data-cbrief>Briefing</button>`;
  if (ghtml !== goalsSig) { $('#goals').innerHTML = ghtml; goalsSig = ghtml; }
  $('#goals').classList.remove('hidden');
  // the button a step is about: pulse it
  document.querySelectorAll('.pulse-spot').forEach(b => b.classList.remove('pulse-spot'));
  if (step?.spot && !ln) document.querySelectorAll(step.spot).forEach(b => b.classList.add('pulse-spot'));
  void V;
}
document.addEventListener('pointerdown', e => {
  const G = window.__rts?.G; if (!G?.camp) return;
  const b = e.target.closest('[data-cnext],[data-cskip],[data-cpick],[data-cbrief]'); if (!b) return;
  if (b.dataset.cnext !== undefined) R.readLine(G);
  else if (b.dataset.cskip !== undefined) R.skipTalk(G);
  else if (b.dataset.cpick) R.choose(G, b.dataset.cpick);
  else if (b.dataset.cbrief !== undefined) showBriefing(G, null);
  commsSig = '';
});

// ---------- the briefing ----------
const talkRow = l => { const c = CHARACTERS[l.who]; return `<div class="brief-line"><div class="brief-portrait">${portraitSVG(l.who, l.mood, 64)}</div><div><div class="brief-name">${esc(c?.name || l.who)}${c?.radio ? ' <span class="muted small">(radio)</span>' : ''}</div><div>${esc(l.text)}</div></div></div>`; };
export function showBriefing(G, onStart) {
  preloadPortraits();
  const def = R.missionOf(G), cmd = COMMANDERS[def.commander.id], best = campaignProgress(activeProfile())[def.id];
  const el = $('#brief'), wasPaused = G.paused;
  el.innerHTML = `<div class="over-card brief">
    <div class="brief-top"><div><div class="kicker">${esc(ARCS[def.arc].name)} · Mission ${def.n}</div><h2>${esc(def.title)}</h2>
      <div class="muted small">${esc(def.place)} · ${esc(def.date)} · You command: <b>${cmd.icon} ${esc(CHARACTERS[def.commander.id]?.name || cmd.name)}</b></div></div>
      ${best?.best ? `<div class="brief-best">Best ${rankBadge(best.best, true)}<div class="small muted">${best.score} pts</div></div>` : ''}</div>
    <div class="brief-cols">
      <div class="brief-talk">${R.briefingOf(def, G.camp.choices).map(talkRow).join('')}</div>
      <div class="brief-goals">
        <h3>Objective</h3><div class="goal main">◆ ${esc(R.goalsNow(G).main)}</div>
        <h3>Secondary</h3>${R.secondaryNow(G).map(g => `<div class="goal">◇ <b>${esc(g.name)}</b>: ${esc(g.desc)}</div>`).join('')}
        <h3>Failure</h3><div class="goal muted">✕ ${esc(R.goalsNow(G).lose)}</div>
        <div class="small muted" style="margin-top:8px">Par: <b>${R.fmtTime(def.par)}</b> of game time (paused time doesn't count). Ranked F to S+ on speed, losses and secondary goals.</div>
        <div class="teach">${def.teaches.map(t => `<span class="chip-t">${esc(t)}</span>`).join('')}</div>
      </div></div>
    <div class="row">${onStart ? '<button class="primary big" data-bstart>▶ Start mission</button> <a class="btn" href="index.html#campaign">← Campaign</a>' : '<button class="primary big" data-bstart>Back to the mission</button>'}</div>
  </div>`;
  el.classList.remove('hidden'); G.paused = true;
  el.querySelector('[data-bstart]').onclick = () => { el.classList.add('hidden'); if (onStart) onStart(); else G.paused = wasPaused; };
}

// ---------- the result ----------
const nextId = def => { const l = ARCS[def.arc].missions; return l[l.indexOf(def.id) + 1] || null; };
export function showMissionResult(G, { retry }) {
  const def = R.missionOf(G), M = G.camp, prof = activeProfile(), el = $('#result');
  const go = (id, choices) => { sessionStorage.setItem('lrs-rts', JSON.stringify({ mission: id, choices })); location.reload(); };
  if (M.outcome === 'lost') {
    el.innerHTML = `<div class="over-card result fail"><div class="kicker">Mission ${def.n}: ${esc(def.title)}</div><h2 class="bad">Mission failed</h2>
      <p class="muted">${esc(R.goalsNow(G).lose)}.</p>
      <div class="row"><button class="primary big" data-retry>↻ Retry</button> <a class="btn" href="index.html#campaign">Campaign</a></div></div>`;
    el.classList.remove('hidden');
    el.querySelector('[data-retry]').onclick = () => { el.classList.add('hidden'); retry(); };
    return;
  }
  const res = R.missionResult(G);
  if (!M.awarded) {
    M.awarded = { reward: recordMission(prof.id, def.id, res, def.commander.id) };
    const ids = [def.clearAchievement, ...(res.rank === 'S+' ? ['by-the-book'] : [])].filter(Boolean);
    M.awarded.ach = earn(prof.id, ids, def.commander.id);
    M.awarded.cos = grantCosmetics(prof.id, typeof def.cosmetics === 'function' ? def.cosmetics(G, M) : def.cosmetics);
  }
  const { reward, ach, cos } = M.awarded, cmd = COMMANDERS[def.commander.id], nx = nextId(def);
  const part = (name, v, max, note) => `<div class="score-row"><span>${name}</span><span class="muted small">${note}</span><b>${v} / ${max}</b></div>`;
  el.innerHTML = `<div class="over-card result">
    <div class="kicker">Mission ${def.n}: ${esc(def.title)} · complete</div>
    <div class="result-top">${rankBadge(res.rank, true)}<div><h2 style="margin:0">${res.score} points</h2>
      <div class="muted small">${reward.newBest ? (reward.prevBest ? `New best! (was ${reward.prevBest})` : 'First clear!') : `Best so far: ${campaignProgress(activeProfile())[def.id].best}`}</div>${res.rankNote ? `<div class="small" style="color:#ffd666">${esc(res.rankNote)}</div>` : ''}</div></div>
    <div class="score-box">
      ${part('Speed', res.parts.speed, 40, `${R.fmtTime(res.time)} (par ${R.fmtTime(res.par)})`)}
      ${part('Losses', res.parts.losses, 30, `${Math.round(res.keptShare * 100)}% of hull kept${res.shipsLost ? `, ${res.shipsLost} ship${res.shipsLost > 1 ? 's' : ''} lost` : ''}`)}
      ${part('Secondary goals', res.parts.secondary, 30, res.secondary.map(g => `${g.done ? '✓' : '✗'} ${esc(g.name)}`).join(' · '))}
    </div>
    <div class="reward-row">${cmd.icon} ${esc(CHARACTERS[def.commander.id]?.short || cmd.name)} <b>+${reward.xp} XP</b>${reward.level && reward.level.after > reward.level.before ? ` · ⭐ level ${reward.level.after}!` : ''}
      · <b>+${reward.dabloons} 🪙</b> <span class="muted small">(${dabloons(activeProfile()).toLocaleString()} total)</span></div>
    ${(cos || []).map(c => `<div class="reward-row">${c.icon} Unlocked: <b>${esc(c.name)}</b> <span class="muted small">${esc(c.desc)}</span></div>`).join('')}
    ${achievementLine([...(ach || []), ...M.ach.filter(id => !(ach || []).some(a => a.id === id)).map(id => ({ id, ...ACHIEVEMENTS[id] }))])}
    <p class="muted small">Rank: S+ is 100 points and 15% under par · S 90 · A 80 · B 65 · C 50 · D 35 · F below. Rewards pay out when you beat your best rank.</p>
    <div class="row">${nx && MISSIONS[nx] ? `<button class="primary big" data-next>Next: ${esc(MISSIONS[nx].title)} ▸</button>` : `<button class="primary big" disabled>Next mission (being converted)</button>`}
      <button class="big" data-retry>↻ Replay</button> <a class="btn" href="index.html#campaign">Campaign</a> <button data-stay>View map</button></div>
  </div>`;
  el.classList.remove('hidden');
  el.querySelector('[data-next]')?.addEventListener('click', () => go(nx, campaignChoices(activeProfile())));
  el.querySelector('[data-retry]').onclick = () => { el.classList.add('hidden'); retry(); };
  el.querySelector('[data-stay]').onclick = () => el.classList.add('hidden');
}

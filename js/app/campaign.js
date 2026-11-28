// ============================================================
// The campaign page: the arcs and their missions, with your best ranks. A mission opens on the game
// page (rts.html), which shows its briefing, plays it and shows the result (js/rts/campaign,
// js/rts/campaignUI.js).
// ============================================================
import { ARCS, MISSIONS, missionOpen } from '../rts/campaign/index.js';
import { preloadPortraits } from '../campaign/portraits.js';
import { rankColor } from '../campaign/score.js';
import { showHome } from './menu.js';
import { activeProfile, campaignChoices, campaignProgress, dabloons } from './profile.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const rankBadge = (r, big = false) => (r ? `<span class="rank-badge ${big ? 'big' : ''}" style="--rc:${rankColor(r)}">${r}</span>` : '');

// ---------- the campaign page ----------
export function campaignPage() {
  preloadPortraits();
  const prof = activeProfile(), prog = campaignProgress(prof);
  const arcs = Object.entries(ARCS).map(([k, arc]) => {
    const slots = [];
    for (let i = 0; i < arc.planned; i++) {
      const id = arc.missions[i], def = id && MISSIONS[id];
      if (!def) { slots.push(`<div class="mission-card soon"><span class="m-num">${i + 1}</span><div><b>${esc(arc.titles?.[i] || 'Coming soon')}</b><div class="small muted">Being converted to real time</div></div><div class="m-side">${prog[id]?.best ? rankBadge(prog[id].best) : '⏳'}</div></div>`); continue; }
      const open = missionOpen(prog, id), best = prog[id]?.best;
      slots.push(`<button class="mission-card ${open ? '' : 'locked'}" ${open ? `data-mission="${id}"` : 'disabled'}>
        <span class="m-num">${def.n}</span>
        <div class="m-text"><b>${esc(def.title)}</b><div class="small muted">${esc(def.place)} · ${esc(def.date)}</div><div class="small">${esc(def.summary)}</div></div>
        <div class="m-side">${best ? rankBadge(best) : open ? '<span class="small m-new">New</span>' : '🔒'}</div>
      </button>`);
    }
    return `<div class="arc">
      <div class="arc-head"><div><div class="arc-kicker">${esc(arc.subtitle)}</div><h2>⚓ ${esc(arc.name)}</h2></div>
        <div class="small muted arc-count">${arc.missions.filter(id => prog[id]?.best).length} / ${arc.planned} complete</div></div>
      <p class="muted">${esc(arc.blurb)}</p>
      <div class="mission-list">${slots.join('')}</div>
    </div>`;
  }).join('');
  return `<div class="home-card campaign-page">
    <div class="ach-head"><h2 style="margin:0">🎖 Campaign</h2><span class="dabloons" title="Dabloons: for cosmetics in the shop (coming soon)">🪙 ${dabloons(prof).toLocaleString()}</span></div>
    <p class="muted small">2061. The land fields are dry and the last oil lies under the sea. The campaign introduces the factions and teaches the game as you go; each mission is ranked F to S+. Your ranks from the turn-based missions are kept.</p>
    ${arcs}
    <div class="arc soon-arc"><h3>🏴 Free Tide</h3><p class="muted small">The other side of the war. After the Navy's Part One.</p></div>
    <div class="row" style="margin-top:14px"><button class="big ghost" data-back>← Back</button></div>
  </div>`;
}

export function bindCampaign(h, view) {
  // (missions run on the game page, which shows the briefing first)
  h.querySelectorAll('[data-mission]').forEach(b => b.onclick = () => {
    try { sessionStorage.setItem('lrs-rts', JSON.stringify({ mission: b.dataset.mission, choices: campaignChoices(activeProfile()) })); } catch { /* (private mode) */ }
    location.href = 'rts.html?mission=' + encodeURIComponent(b.dataset.mission);
  });
  h.querySelectorAll('[data-back]').forEach(b => b.onclick = () => showHome('main'));
}

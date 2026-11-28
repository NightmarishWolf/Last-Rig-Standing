// The Balance lab's results: tiles, win-rate bars and the ship table (click a column to sort it).
import { COMMANDERS } from '../data/commanders.js';
import { FACTIONS } from '../data/factions.js';
import { UNITS } from '../rts/data.js';

const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let sortBy = 'built';
function bars(obj, name) {
  const rows = Object.entries(obj).sort((a, b) => b[1].games - a[1].games);
  if (!rows.length) return '<p class="muted small">No games yet.</p>';
  return `<div class="lab-bars">${rows.map(([k, v]) => `<div class="lab-bar"><span>${esc(name(k))}</span>
    <div class="lab-trade" style="width:100%"><i style="width:${pct(v.wins, v.games)}%;background:${pct(v.wins, v.games) >= 60 ? '#e8705a' : pct(v.wins, v.games) <= 40 && v.games > 2 ? '#8ecbff' : '#7fd17a'}"></i></div>
    <span>${pct(v.wins, v.games)}% <span class="muted">of ${v.games}</span></span></div>`).join('')}</div>`;
}
export function renderDashboard(A) {
  if (!A.games) return '<p class="muted small">Run some games to see results here.</p>';
  const ships = Object.entries(A.ships).sort((a, b) => (sortBy === 'win' ? pct(b[1].wins, b[1].games) - pct(a[1].wins, a[1].games) : sortBy === 'lost' ? b[1].lost - a[1].lost : b[1].built - a[1].built));
  const col = (k, label, title) => `<th data-lsort="${k}" class="${sortBy === k ? 'on' : ''}" title="${title}">${label}</th>`;
  return `<div class="lab-tiles">
      <div class="lab-tile"><div class="muted small">Games</div><div class="lab-big">${A.games}</div></div>
      <div class="lab-tile"><div class="muted small">Average length</div><div class="lab-big">${A.avgMinutes.toFixed(1)} min</div></div>
      <div class="lab-tile"><div class="muted small">Ended by</div><div class="small">⚔️ Conquest ${A.how.conquest || 0} · ⚛️ Post-Oil ${A.how.postoil || 0} · ⏱ Time limit ${A.how.time || 0}</div></div>
      <div class="lab-tile"><div class="muted small">Ships built per game</div><div class="lab-big">${Math.round(Object.values(A.ships).reduce((t, s) => t + s.built, 0) / A.games)}</div></div>
    </div>
    <div class="lab-grid3">
      <div><h4>Wins by faction</h4>${bars(A.faction, k => FACTIONS[k]?.name || k)}</div>
      <div><h4>Wins by commander</h4>${bars(A.commander, k => (COMMANDERS[k] ? `${COMMANDERS[k].icon} ${COMMANDERS[k].name}` : 'No commander'))}</div>
      <div><h4>Wins by seat (and map position)</h4>${bars(A.seat, k => k)}${bars(A.pos, k => k)}</div>
    </div>
    <h3>Ships</h3>
    <p class="muted small">Built and lost: totals over all games. Side won: of the games where a side built that ship, how often that side won.</p>
    <div class="lab-table-wrap"><table class="lab-table"><thead><tr><th>Ship</th>${col('built', 'Built', 'Total built')}${col('lost', 'Lost', 'Total sunk')}<th>Per game</th>${col('win', 'Side won', 'How often a side that built it won')}</tr></thead>
      <tbody>${ships.map(([t, s]) => `<tr><td>${esc(UNITS[t]?.name || t)}</td><td>${s.built}</td><td>${s.lost}</td><td>${(s.built / A.games).toFixed(1)}</td><td>${pct(s.wins, s.games)}% <span class="muted">of ${s.games}</span></td></tr>`).join('')}</tbody></table></div>`;
}
export function bindDashboard(el, redraw) {
  el.querySelectorAll('[data-lsort]').forEach(th => th.onclick = () => { sortBy = th.dataset.lsort; redraw(); });
}

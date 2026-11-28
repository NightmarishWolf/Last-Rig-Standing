// ============================================================
// Mission props for the real-time map: things on a hand-made map that aren't pieces (a dark, stripped
// rig; a fishing village; the Allocation Terminal; raft towns). Each prop is { kind, x, y (its middle, in
// squares), size (squares across, default 3), label, ... }. The pictures are the turn-based game's, drawn
// at prop size instead of one square.
// ============================================================
export function drawProps(g, list, sx, sy, cell) {
  for (const p of list) {
    const S = (p.size || 3) * cell, x0 = sx(p.x) - S / 2, y0 = sy(p.y) - S / 2, u = S / 10;
    g.save();
    if (p.kind === 'village') {
      for (let [dx, dy, col] of [[-0.9, -0.1, '#a8413a'], [0.1, -0.45, '#6d5847'], [0.7, 0.25, '#8e2f2a'], [-0.3, 0.55, '#6d5847']]) {
        const hx = x0 + S * (0.5 + dx * 0.6), hy = y0 + S * (0.5 + dy * 0.6);
        g.fillStyle = p.burnt ? '#3a332e' : '#d8cfc0'; g.fillRect(hx - u * 1.6, hy - u * 0.6, u * 3.2, u * 2.2);
        if (p.burnt) col = '#1d1916';
        g.fillStyle = col; g.beginPath(); g.moveTo(hx - u * 2, hy - u * 0.4); g.lineTo(hx, hy - u * 2.2); g.lineTo(hx + u * 2, hy - u * 0.4); g.closePath(); g.fill();
        g.fillStyle = '#3a2f28'; g.fillRect(hx - u * 0.35, hy + u * 0.5, u * 0.7, u * 1.1);
        if (p.burnt) { g.fillStyle = 'rgba(70,70,74,.55)'; g.beginPath(); g.arc(hx + u * 0.6, hy - u * 3, u * 1.3, 0, 7); g.arc(hx + u * 1.4, hy - u * 4.6, u * 1.7, 0, 7); g.fill(); }
      }
    } else if (p.kind === 'boats') {
      for (const [dx, dy, col] of [[2, 3, '#c9a227'], [5.5, 5, '#2f6fb0'], [3, 7, '#a8413a']]) {
        g.fillStyle = col; g.beginPath(); g.ellipse(x0 + u * dx + u * 1.3, y0 + u * dy, u * 1.6, u * 0.6, -0.3, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#2a1a14'; g.lineWidth = 1; g.stroke();
      }
    } else if (p.kind === 'terminal') {
      for (const [dx, col] of [[0.2, '#d9dde2'], [0.5, '#c9ced4'], [0.8, '#d9dde2']]) {
        g.fillStyle = col; g.beginPath(); g.arc(x0 + S * dx, y0 + S * 0.3, S * 0.13, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#5a6470'; g.lineWidth = 1.2; g.stroke();
        g.strokeStyle = '#8a949e'; g.beginPath(); g.arc(x0 + S * dx, y0 + S * 0.3, S * 0.07, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = '#6b5a48'; g.fillRect(x0 + S * 0.47, y0 + S * 0.42, S * 0.06, S * 0.58); // (the jetty)
    } else if (p.kind === 'rafttown') {
      const n = p.n || 10;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + (i % 2) * 0.3, r = S * (0.22 + (i % 3) * 0.09), x = x0 + S / 2 + Math.cos(a) * r, y = y0 + S / 2 + Math.sin(a) * r, h = i % 3;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = p.burnt ? '#2a2420' : ['#8a6a4a', '#7a5e44', '#9a7650'][h]; g.fillRect(-u * 1.4, -u * 0.6, u * 2.8, u * 1.2);
        g.fillStyle = p.burnt ? '#1a1512' : p.hospital ? '#ece8e0' : ['#5d7d8a', '#8a4e3a', '#6b7a4a'][h]; g.fillRect(-u * 0.7, -u * 0.45, u * 1.4, u * 0.9);
        if (p.hospital && !p.burnt) { g.fillStyle = '#c8262c'; g.fillRect(-u * 0.12, -u * 0.35, u * 0.24, u * 0.7); g.fillRect(-u * 0.32, -u * 0.12, u * 0.64, u * 0.24); }
        g.restore();
      }
    } else if (p.kind === 'derelictRig') {
      g.fillStyle = '#0d151d'; g.fillRect(x0 + u * 1, y0 + u * 1, S - u * 2, S - u * 2);
      g.strokeStyle = '#5d6873'; g.lineWidth = 2; g.setLineDash([4, 4]); g.strokeRect(x0 + u * 1, y0 + u * 1, S - u * 2, S - u * 2); g.setLineDash([]);
      g.strokeStyle = '#8a949e'; g.lineWidth = Math.max(1.5, u * 0.5); g.beginPath();
      g.moveTo(x0 + u * 2, y0 + u * 7); g.lineTo(x0 + u * 8, y0 + u * 7);
      g.moveTo(x0 + u * 3, y0 + u * 7); g.lineTo(x0 + u * 3, y0 + u * 8.5); g.moveTo(x0 + u * 7, y0 + u * 7); g.lineTo(x0 + u * 7, y0 + u * 8.5);
      g.moveTo(x0 + u * 3.6, y0 + u * 7); g.lineTo(x0 + u * 5.4, y0 + u * 2.2); g.lineTo(x0 + u * 6.4, y0 + u * 7);
      g.moveTo(x0 + u * 4.1, y0 + u * 5.4); g.lineTo(x0 + u * 6.0, y0 + u * 5.4);
      g.stroke();
      if (p.flag) {
        g.strokeStyle = '#2b2b2b'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + u * 5.4, y0 + u * 2.2); g.lineTo(x0 + u * 5.4, y0 + u * 0.6); g.stroke();
        g.fillStyle = '#2f6fb0'; g.fillRect(x0 + u * 5.4, y0 + u * 0.6, u * 2.6, u * 1.6);
        g.strokeStyle = '#f4f1ea'; g.lineWidth = Math.max(1, u * 0.35); g.beginPath(); g.moveTo(x0 + u * 5.6, y0 + u * 1.6); g.quadraticCurveTo(x0 + u * 6.4, y0 + u * 0.8, x0 + u * 7.8, y0 + u * 1.5); g.stroke();
      }
    }
    if (p.label && cell >= 6) {
      g.font = `600 ${Math.max(11, Math.min(16, cell * 0.5))}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'top';
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(p.label, x0 + S / 2 + 1, y0 + S + 3);
      g.fillStyle = '#f4e9d4'; g.fillText(p.label, x0 + S / 2, y0 + S + 2);
    }
    g.restore();
  }
}

// mission markers: glowing rings or boxes with a label. { x, y, r } or { x0, y0, x1, y1 }, + label
export function drawMarkers(g, list, sx, sy, cell) {
  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 260);
  for (const m of list) {
    g.save();
    g.strokeStyle = `rgba(255,214,102,${pulse})`; g.lineWidth = 3;
    let lx, ly;
    if (m.r !== undefined) { g.beginPath(); g.arc(sx(m.x), sy(m.y), m.r * cell, 0, Math.PI * 2); g.stroke(); lx = sx(m.x); ly = sy(m.y) - m.r * cell - 6; }
    else { const x = sx(m.x0), y = sy(m.y0), w = (m.x1 - m.x0) * cell, h = (m.y1 - m.y0) * cell; g.strokeRect(x, y, w, h); lx = x + w / 2; ly = y - 6; }
    if (m.label) {
      g.font = `bold ${Math.max(12, Math.min(16, cell * 0.45))}px system-ui`;
      const tw = g.measureText(m.label).width + 14, th = 20;
      g.fillStyle = '#ffd666'; g.fillRect(lx - tw / 2, ly - th, tw, th);
      g.fillStyle = '#2a1e00'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.label, lx, ly - th / 2 + 1);
    }
    g.restore();
  }
}

// ============================================================
// THE CAMPAIGN (real time): the missions converted so far, in order. Mission ids are the same as the
// turn-based ones, so your progress, ranks and choices carry over. The story is in docs/LORE.md.
// ============================================================
import m01 from './missions/m01.js';
import m02 from './missions/m02.js';
import m03 from './missions/m03.js';
import m04 from './missions/m04.js';
import m05 from './missions/m05.js';
import m06 from './missions/m06.js';
import m07 from './missions/m07.js';
import m08 from './missions/m08.js';
import m09 from './missions/m09.js';
import m10 from './missions/m10.js';

export const MISSIONS = Object.fromEntries([m01, m02, m03, m04, m05, m06, m07, m08, m09, m10].map(m => [m.id, m]));

export const ARCS = {
  navy: {
    name: 'Coalition Navy', subtitle: 'Part One: The Allocation',
    blurb: 'The last oil on Earth lies under the sea, and the Coalition Navy keeps it. Serve the Accords, and see what they cost.',
    missions: ['navy-1', 'navy-2', 'navy-3', 'navy-4', 'navy-5', 'navy-6', 'navy-7', 'navy-8', 'navy-9', 'navy-10'],
    titles: ['First Watch', 'The Quota', 'Convoy', 'Driftwood', 'Reprisal', 'Clean Sweep', 'Bracken', 'The Terminal', 'Open Water', 'The Allocation'],
    planned: 10,
  },
};

// A mission is open once the one before it in its arc has been won (and it's been converted).
export function missionOpen(prog, id) {
  if (!MISSIONS[id]) return false;
  for (const arc of Object.values(ARCS)) {
    const i = arc.missions.indexOf(id);
    if (i === 0) return true;
    if (i > 0) return !!prog?.[arc.missions[i - 1]]?.best;
  }
  return false;
}

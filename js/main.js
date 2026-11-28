// ============================================================
// LAST RIG STANDING: the menu page. Games run on the game page (rts.html); this page sets them up:
// New game, Load game, Online lobby, Campaign, Commanders, Achievements, How to play, the Balance lab and
// the Map maker. See README.md for the file map.
// ============================================================
import { showHome, showMenu } from './app/menu.js';
import { initOnline } from './app/online.js';

initOnline({
  showHome,
  lobbyChanged: () => { if (document.getElementById('home').dataset.view === 'lobby') showHome('lobby'); },
});

// an invite link (?join=CODE) opens the online page with the code filled in
const joinCode = new URLSearchParams(location.search).get('join');
if (joinCode) showHome('online', { code: joinCode });
else if (location.hash === '#campaign') showHome('campaign'); // (back from a mission)
else showMenu();

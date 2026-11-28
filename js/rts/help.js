// The controls and rules: the game page's help (? / F1) and the menu's How to play page.
export const HELP_HTML = `
    <h2>Controls</h2>
    <p><b>Left-click / drag</b> select · <b>Shift</b> adds · <b>double-click</b>: every one of that kind on screen</p>
    <p><b>Right-click</b> move · on an enemy: attack · workers on a free oil deposit: drill it (a new base, or a Wellhead inside a claim) · a yard selected: rally point</p>
    <p><b>Shift + right-click</b> (or Shift + attack-move): add a checkpoint: they finish what they're doing, then go on to it, one after another</p>
    <p><b>A</b> + click attack-move · <b>S</b> stop · <b>H</b> hold · <b>F</b> the selection's ability (scans, missile strikes, recon flights)</p>
    <p><b>Workers:</b> <b>B</b> build menu, then <b>O</b> oil rig or a platform's letter · <b>Shift-click</b> to queue several: they build them one after another · every selected worker builds it together (faster) · <b>.</b> next idle worker</p>
    <p><b>Admiralty / Dry Dock / Brood Raft:</b> each ship's letter queues it · <b>G</b> switches between Warships and Support ships · <b>Bases:</b> <b>U</b> upgrade (bigger claim, more platform slots)</p>
    <p><b>Tab</b> research (the tech tree) · <b>N</b>, <b>M</b> your commander's two powers</p>
    <p><b>Ctrl+1–9</b> make a group, <b>1–9</b> select it (twice: jump to it) · <b>Home</b> your Admiralty</p>
    <p><b>Space</b> pause (orders still work) · <b>Esc</b> cancel / menu · <b>wheel</b> zoom · <b>arrows</b>, screen edges or <b>middle-drag</b> scroll · minimap: click to look, right-click to send ships</p>
    <p><b>Oil:</b> rigs pump it into storage; sell it on the market for money (the price moves every 10s, sometimes up, sometimes down: sell high). Ships cost money and oil; ships and platforms cost upkeep.</p>
    <p><b>Supply:</b> every ship costs supply. Your cap is 10 from the Admiralty, +5 per Crew Quarters, up to 100.</p>
    <p><b>Research:</b> points come in every second (the Admiralty, Research Labs, and funding you pay for). Techs unlock ships, platforms and base levels, and make everything better. Crew Quarters, bigger claims and most warships need research first.</p>
    <p><b>Winning:</b> destroy every enemy base, or finish a Deep-Sea Fusion Plant.</p>
    <p><b>Online:</b> <b>Enter</b> chat to everyone · only the host pauses and sets the speed · the dots by the code at the top are the players (hollow: offline, the computer is playing for them) · teammates share what they see and win together.</p>`;

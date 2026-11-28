# Last Rig Standing

A real-time naval strategy game of attrition: drill the oil under the sea, sell it, build a fleet and
bases, and outlast everyone else. 2–4 players (you against computer players, or friends online), on
generated worlds of continents, islands and open ocean, or the Navy's ten-mission campaign.

| Map | Size |
|---|---|
| Small | 150×100 |
| Standard | 200×130 |
| Large | 260×170 |
| Huge | 320×210 |

**Ways to win:** ⚔️ **Conquest** (destroy every enemy base) or ⚛️ **Post-Oil** (finish a Deep-Sea Fusion Plant).
Pause any time with **Space**; you can still give orders while paused. The menu's **How to play** page has
the controls and rules (the same text as the in-game help).

- **Oil and money.** Workers (Survey Ships, Prospectors) found rigs on oil deposits; rigs pump oil into storage;
  you sell it on a shared market (the price moves every 10 s, up or down, so sell high). Ships cost money and oil,
  ships and platforms cost upkeep, and supply (Crew Quarters) caps your fleet.
- **Bases.** Each rig claims the water round it for platforms (Wellheads, Storage, Crew Quarters, Gun Platforms,
  Radar, Pumps, Refineries, Labs, Dry Docks, AA, Helipads, Missile and Cruise Batteries, Airbases, the Fusion
  Plant) and levels up from Outpost to Hub.
- **Two factions** (the Coalition Navy and the Free Tide), each with its own ships, research and commanders.
  The yard card has two tabs, Warships and Support (minelayers, jammers, salvage tenders, mobile rigs, marines,
  boarding skiffs...).
- **Research:** a tech tree of about 100 techs (**Tab**). **Commanders** level up with your profile; each has
  perks, two powers (**N**, **M**) and, from level 3, a ship of their own.
- **Computer players:** Easy, Normal, Hard or Admiral+, with a personality that picks their commander. Make every seat a
  computer to spectate.

## Put it on GitHub Pages

1. Create a new repository on GitHub (for example `last-rig-standing`).
2. Upload everything in this folder to the repository root.
   On the repo page: **Add file → Upload files**, drag the files in, commit.
3. Go to **Settings → Pages**. Under "Build and deployment", set Source to **Deploy from a branch**,
   pick **main** and **/ (root)**, then **Save**.
4. After a minute, your game is live at `https://YOUR-USERNAME.github.io/last-rig-standing/`.

To test on your own computer, the browser needs a local server (modules don't load from `file://`):
`python -m http.server` in this folder, then open http://localhost:8000.

## Where things live

Start in `js/data/` for balance changes: the real-time game converts those numbers with one set of
factors (`js/rts/data.js`: one old "turn" is 6 seconds, HP ×40...), so a change there carries over.

```
index.html               the menu page (New game, Load game, Online, Campaign, Commanders, ...)
rts.html                 the game page: every match and mission runs here
assets/portraits/        character portraits, {who}-{mood}.png (64×64)
css/
  base.css, home.css, dialogs.css, campaign.css, maker.css, responsive.css   the menu page
  rts.css, rts-campaign.css, research.css, campaign.css                      the game page
js/
  main.js                the menu page's start-up
  data/                  ALL BALANCE NUMBERS (edit these to tune the game)
    ships.js             every ship: stats, abilities, passives
    economy.js           oil deposits, the market, upkeep, oil cap
    bases.js             base levels and every platform type
    research.js          THE TECH TREE: every tech, its cost, prerequisites, effects, doctrines
    commanders.js        commanders: perks per level, powers, exclusive ships, XP, unlocks
    factions.js          faction numbers (the Tide's growth, boarding threshold...)
    events.js            world events: storms, fog banks, calm seas, price shocks, rich fields, blowouts, pirates
    maps.js              map sizes, map types, player colours
    bots.js, victory.js, achievements.js, cosmetics.js
  engine/                the rules shared with the data files
    mapgen.js            a new map: homes, islands (terrain.js, maptypes.js), oil deposits, commanders
    research.js          what's open to research, what a tech unlocks
    modifiers.js         every ship/weapon/player number with research and commander perks applied
    geometry.js, pathfind.js, rng.js, util.js   helpers
  rts/                   the game
    main.js              the game page: camera, selection, orders, the HUD, the loop
    world.js             a new match (or a mission's scenario) on a generated map
    sim.js               the simulation: ships, bases, oil, combat, fog of war, winning
    ships5.js            the special ships: mines, jamming, wrecks and salvage, mobile rigs, marines,
                         boarding, siphoning, raft docks, decoys
    data.js              the data files' numbers in seconds and squares; each side's ships (two tabs)
    tech.js, research.js research and commanders' numbers; the research screen
    powers.js, events.js commanders' powers; world events
    ai.js                computer players
    render.js, map.js, path.js   drawing; the map's open water; ship routes
    saves.js             saved games (autosave + up to 10 named saves)
    online.js, netsync.js   online play (see below)
    help.js              the controls and rules text
    campaign/            the campaign: index.js (missions in order), runner.js (steps, triggers, result),
                         missions/m01–m10.js (map, setup, dialogue, goals), kit.js, props.js, upscale.js
    campaignUI.js        briefing, comms box, goals, mission result
  app/                   the menu page's pages
    menu.js              main menu, New game, Load game, Online and lobby, How to play
    online.js            the online lobby: hosting, joining, seats and teams, Start
    campaign.js, commanders.js, achievements.js, profile.js, settings.js
  campaign/              shared by the campaign: mapfile.js (text maps), score.js (ranks), portraits.js
  lab/                   the Balance lab: lab.js (the page), match.js (one computer-vs-computer match),
                         worker.js (runs them in the background), stats.js, dashboard.js
  maker/maker.js         the Map maker (campaign maps; behind a password)
  net/                   transport.js (PeerJS peer-to-peer, or same-browser tabs with ?net=local),
                         session.js (the lobby), config.js (relay servers)
  ui/                    chat.js (lobby chat), sound.js, dialogs.js, toast.js; board/ has the ship,
                         platform and land art
tools/
  simulate.mjs           computer-vs-computer matches from the command line (Node.js 18+):
                         node tools/simulate.mjs games=20 size=standard players=4 factions=navy,tide
docs/                    FACTIONS.md (design notes), LORE.md (the story)
```

### Commanders and profiles

`js/data/commanders.js` has each commander's perks per level (in the research effect format), powers,
exclusive ship, the XP curve and unlock rules. Profiles (name, commander XP, mastery, campaign bests,
achievements, Dabloons; export/import) are in `js/app/profile.js`; the Commanders page is
`js/app/commanders.js`. A match only sees `players[i].cmd = { id, level, mastery }` (or null).

### Map types

`js/data/maps.js` has each type's name and description; `js/engine/maptypes.js` SHAPES has how it's made
(noise mix, land share, where the oil gathers, a deposit multiplier). Every map can be mirrored, keeps open
water round the homes and guarantees a warship lane between every home. The same seed, size, player count,
type and layout always makes the same map.

### Common edits

- **Balance a ship:** its numbers in `js/data/ships.js` (`build` = old turns: ×6 seconds).
- **Economy:** `js/data/economy.js`; the real-time factors (how long a turn is, upkeep, reserves) at the top of `js/rts/data.js`.
- **A tech:** `js/data/research.js` (the header explains every effect you can use).
- **A platform or base level:** `js/data/bases.js`.
- **Which ships each side's yard offers, and on which tab:** `ROSTER` and `SUPPORT` in `js/rts/data.js`.
- **A mission's wording, map, goals or numbers:** `js/rts/campaign/missions/`. Ranks and rewards: `js/campaign/score.js`.
- **Achievements:** `js/data/achievements.js`.

## Online play

Menu → 🌐 Online. One player hosts and shares a 4-letter code; the others join with it. In the lobby
the host picks the map and settings, fills seats with online players or computer players, and puts
seats on **teams** (allies share what they see and win together). On Start, every browser opens the
game page (`rts.html`) and reconnects there under the same code.

**The host's browser runs the one real game** (`js/rts/online.js`, `js/rts/netsync.js`): ten times
a second it sends each player a snapshot of what their side can see (only what changed since the
last one; a few KB a second). A player's screen draws the snapshots and glides ships between them;
it runs nothing itself. Their commands (orders, builds, research, powers, oil sales...) are tried on
their own copy for an instant answer and sent to the host, which checks they're about that player's
own things before carrying them out. Enemy ships out of sight and other players' money and research
never reach a player's browser.

Only the host pauses and sets the speed. **Enter** opens the chat. A player who drops is played by
the computer until they're back (the dots by the code show who's online); a reload rejoins the same
seat. The host's browser **saves the game every 5 seconds**: if its page closes, reopening the game
(or Online → Resume hosting) carries on with the same code and everyone reconnects by themselves; the
others wait up to 5 minutes for the host. At the start the host waits for every player to connect
(up to 45 seconds, or "Start without them").

To try it on one computer, open the page with `?net=local` in two tabs: they connect to each other
without the internet. Peer-to-peer goes through PeerJS (loaded from unpkg.com when you go online; its
free public server only introduces the browsers); a Cloudflare server can replace
`js/net/transport.js` later without changing the rest.

If players can't connect (strict routers, mobile data, offices), they need a **relay** (TURN server).
PeerJS's free public relay is always tried; for reliable games add your own in `js/net/config.js`
(used by every player of your copy) or under Online → Connection settings (one browser). Free tiers
exist, e.g. Cloudflare Realtime TURN or Metered.ca's Open Relay. "Test my connection" there shows
whether direct connections and the relay work from that network.

After any game, **⬇️ Download game data** on the results page saves the settings, every player's
totals (per ship class too), the round-by-round history, every move and any out-of-sync reports, for
balancing: add these files to the Balance lab.

## Saved games

Offline games and campaign missions save in the browser: an **autosave** of the game you were last
playing (every 30 seconds and when the page closes; **Continue** on the main menu) and up to **10 named
saves** from a game's Esc menu (**💾 Save game**). Main menu → **Load game** loads, renames, deletes,
downloads a save as a file and imports one. Online games are saved by the host's browser instead.

## Balance lab

Main menu → 📊 Balance lab plays computer-vs-computer real-time matches in the background (map size and
type, events, fog, a time limit, and each seat's faction, commander, level and difficulty) and shows win
rates by faction, commander and seat, how games end and how long they last, and every ship type: how many
were built and lost, and how often the side that built it won. Seats move round the map positions from
game to game. Download the results to compare before and after a change, and add them back in later.
The same matches from the command line: `node tools/simulate.mjs` (options in the file's header).

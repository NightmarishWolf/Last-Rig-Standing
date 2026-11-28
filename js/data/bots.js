// ============================================================
// COMPUTER PLAYERS: difficulty levels and personalities.
//
// Bots play by exactly the same rules as people and never see through the fog:
// they only read what their own view shows them. Difficulty changes how well they
// think; only Admiral+ gets an economic head start.
// ============================================================

// skill:      0–1, how often the bot makes the sensible choice instead of a sloppy one
// expanders:  how many ships at once may be off founding new rig bases
// scouts:     how many ships it keeps exploring
// guards:     ships it keeps on guard at each base (the rest join the main fleet)
// funding:    share of spare money it spends buying extra research points
// platforms:  how many platforms it starts per turn
// (real time: these `start` and `bonus` fields aren't used; the real-time bonus is AI_BONUS in rts/data.js)
// start:      a head start (Hard and Admiral+): extra Survey Ships, extra money, and extra rig bases
//             (a second base on one of its own home deposits)
// bonus:      Admiral+ only: every pumping rig gives `pump` extra oil a turn (free: the deposit doesn't drain faster), `rp` free research points a turn,
//             and every ship builds `build` turns faster (never under 1)
export const DIFFICULTY = {
  easy: { name: 'Easy', icon: '🙂', skill: 0.45, expanders: 1, scouts: 1, guards: 0, funding: 0, platforms: 1,
    text: 'Slow and sloppy: expands late, wastes money, barely defends.' },
  normal: { name: 'Normal', icon: '⚓', skill: 0.75, expanders: 2, scouts: 2, guards: 1, funding: 0.15, platforms: 2,
    text: 'A sensible admiral who still makes the odd mistake.' },
  hard: { name: 'Hard', icon: '🎖️', skill: 0.95, expanders: 3, scouts: 2, guards: 1, funding: 0.3, platforms: 3,
    start: { survey: 2, money: 200, bases: 1 },
    text: 'Plays tight: thinks fast and attacks often. No head start.' },
  admiral: { name: 'Admiral+', icon: '👑', skill: 1, expanders: 4, scouts: 3, guards: 2, funding: 0.35, platforms: 4,
    start: { survey: 2, money: 200, bases: 1 },
    bonus: { pump: 1, rp: 2, build: 1 },
    text: "Thinks fastest and attacks most often, and cheats: +$300 at the start, 15% more oil, 20% more research and ships build 15% faster. Still never sees through fog." },
};
export const DIFFICULTY_ORDER = ['easy', 'normal', 'hard', 'admiral'];

// Personalities: what a bot likes to build and research, and how it plays.
//   ships:    how much it likes each ship (higher = picked more often when it builds warships)
//   research: techs it works toward, in order (the queue fills in whatever they need first)
//   fleetShare: share of its spending that goes to warships rather than economy
//   aggression: 0–1, how eagerly it attacks
//   bases:    how many bases it wants before it switches from expanding to building up and fighting
//   platforms: which platforms it builds first
//   tide:     overrides (ships, research) when the bot plays the Free Tide
export const PERSONALITIES = {
  admiral: {
    name: 'Admiral', icon: '⚓', text: 'Balanced: a bit of everything.',
    ships: { patrol: 1, corvette: 2, destroyer: 4, submarine: 2, frigate: 2, cruiser: 3, missileboat: 2, battleship: 2, carrier: 1, repair: 1 },
    research: ['research_labs', 'destroyer_program', 'storage_tanks', 'crew_quarters', 'pump_stations', 'deep_drilling', 'quality', 'forward_bases',
      'guided_missiles', 'cruise_missiles', 'gun_platforms', 'dry_docks', 'helipads', 'base_complex', 'refineries', 'battleship_program', 'mega_hub', 'fusion_engineering'],
    fleetShare: 0.45, aggression: 0.5, bases: 6,
    platforms: ['wellhead', 'lab', 'storage', 'quarters', 'pump', 'gun', 'helipad', 'cruise', 'drydock', 'refinery', 'radar', 'aa', 'airbase'],
    // (as the Free Tide: the same style with the Tide's ships and research)
    tide: {
      ships: { skiff: 1, gunboat: 2, brig: 4, smuggler: 2, rocketjunk: 2, qship: 2, leviathan: 2, mothership: 1, fireship: 1, boarder: 1 },
      research: ['research_labs', 'brig_yards', 'storage_tanks', 'raft_lashing', 'crew_quarters', 'pump_stations', 'deep_drilling', 'tide_healers', 'floating_docks',
        'rocket_racks', 'scrap_guns', 'gun_platforms', 'dry_docks', 'long_rockets', 'helipads', 'base_complex', 'refineries', 'leviathans', 'mega_hub', 'fusion_engineering'],
    },
  },
  tycoon: {
    name: 'Tycoon', icon: '💰', text: 'Builds a rich, well-defended economy and aims for Post-Oil or Last Rig.',
    ships: { patrol: 1, corvette: 2, destroyer: 3, frigate: 3, cruiser: 2, repair: 2, drillship: 1 },
    research: ['research_labs', 'seismic', 'storage_tanks', 'trading', 'pump_stations', 'deep_drilling', 'crew_quarters', 'refining', 'improved_pumps', 'gun_platforms',
      'destroyer_program', 'base_complex', 'refineries', 'deep_water', 'ultra_deep', 'aa_platforms', 'helipads', 'cruise_missiles', 'mega_hub', 'satellites', 'fusion_engineering'],
    fleetShare: 0.3, aggression: 0.2, bases: 9,
    platforms: ['wellhead', 'lab', 'storage', 'pump', 'quarters', 'gun', 'refinery', 'aa', 'helipad', 'cruise', 'radar', 'drydock', 'missile'],
    tide: {
      ships: { gunboat: 2, brig: 3, qship: 2, rocketjunk: 2, rigraft: 1, leviathan: 1 },
      research: ['research_labs', 'seismic', 'storage_tanks', 'trading', 'raft_lashing', 'pump_stations', 'deep_drilling', 'crew_quarters', 'refining', 'scrap_guns', 'improved_pumps',
        'gun_platforms', 'brig_yards', 'base_complex', 'refineries', 'tide_healers', 'flak_rafts', 'deep_water', 'ultra_deep', 'aa_platforms', 'helipads', 'long_rockets', 'mega_hub', 'satellites', 'fusion_engineering'],
    },
  },
  raider: {
    name: 'Raider', icon: '🦈', text: 'Wolf packs of submarines and fast boats that hunt lightly defended rigs, then slip home to heal.',
    ships: { corvette: 1, hydrofoil: 2, submarine: 5, missileboat: 4, minelayer: 1, nuclearsub: 4, destroyer: 2 },
    research: ['research_labs', 'torpedoes2', 'storage_tanks', 'ballast', 'crew_quarters', 'deep_drilling', 'snorkel', 'guided_missiles', 'hydrofoils', 'cruise_missiles',
      'stealth_doc', 'dry_docks', 'wake_homing', 'silent_service', 'mine_warfare', 'nuclear_prop', 'ballistic_missiles', 'wolf_packs'],
    fleetShare: 0.45, aggression: 0.65, bases: 7,
    platforms: ['wellhead', 'lab', 'storage', 'quarters', 'pump', 'gun', 'drydock', 'radar', 'cruise'],
    tide: {
      ships: { lancer: 3, smuggler: 5, rocketjunk: 3, minejunk: 1, fireship: 2, boarder: 2, brig: 2 },
      research: ['research_labs', 'smuggler_subs', 'storage_tanks', 'cutthroats', 'fireships', 'crew_quarters', 'deep_drilling', 'boarding_parties', 'rocket_racks', 'raft_lashing',
        'hydrofoils', 'black_market', 'brig_yards', 'dry_docks', 'mine_junks', 'grappling_hooks', 'q_ships', 'stealth_doc', 'sea_wolves'],
    },
  },
  conqueror: {
    name: 'Conqueror', icon: '⚔️', text: 'Big guns and big fleets: goes for Conquest and Domination.',
    ships: { corvette: 1, destroyer: 4, frigate: 2, cruiser: 4, battleship: 5, dreadnought: 5, carrier: 2, command: 1, repair: 1 },
    research: ['research_labs', 'destroyer_program', 'artillery', 'deep_drilling', 'guided_missiles', 'cruise_missiles', 'steel_hulls', 'storage_tanks', 'quality', 'big_guns', 'crew_quarters',
      'dry_docks', 'helipads', 'battleship_program', 'battle_fleets', 'base_complex', 'naval_aviation', 'strategic_bombers', 'dreadnought_program'],
    fleetShare: 0.6, aggression: 0.9, bases: 5,
    platforms: ['wellhead', 'storage', 'lab', 'quarters', 'helipad', 'cruise', 'drydock', 'airbase', 'gun', 'pump', 'radar'],
    tide: {
      ships: { gunboat: 1, brig: 4, fireship: 2, qship: 3, leviathan: 5, mothership: 2, queen: 1, boarder: 1 },
      research: ['research_labs', 'brig_yards', 'scrap_guns', 'deep_drilling', 'raft_lashing', 'tide_healers', 'rocket_racks', 'storage_tanks', 'tough_hulls', 'crew_quarters',
        'fireships', 'dry_docks', 'leviathans', 'long_rockets', 'helipads', 'base_complex', 'tide_queen', 'drone_swarms', 'living_tide', 'war_rafts'],
    },
  },
};
export const PERSONALITY_ORDER = ['admiral', 'tycoon', 'raider', 'conqueror'];

// Bot names shown in the game (replaces "Player 2" etc. for computer seats).
export const BOT_NAMES = ['Adm. Vance', 'Adm. Okafor', 'Adm. Lindqvist', 'Adm. Moreau', 'Adm. Tanaka', 'Adm. Reyes', 'Adm. Kowalski', 'Adm. Haddad'];

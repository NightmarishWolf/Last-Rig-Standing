// World events (optional, picked when a game is set up: Off, Light, Chaotic or Custom) and oil spills.
// Each event is announced to everyone about 12 seconds before it starts. The rules live in js/rts/events.js.
// (Times below are in "rounds" of 12 seconds: js/rts/data.js ROUND.)

export const EVENTS = {
  storm:   { name: 'Storm front',      icon: '🌩️', cat: 'Weather', desc: 'A storm drifts across the map for about 50 seconds. Ships inside it sail at half speed, and nothing flies in or out of it (carrier strikes, missiles, recon flights).' },
  fogbank: { name: 'Fog bank',         icon: '🌫️', cat: 'Weather', desc: 'A thick fog settles on part of the map for about 35 seconds: inside it, nothing sees further than a square or so. In games without fog of war, the fog comes back in that patch.' },
  calm:    { name: 'Calm seas',        icon: '🌤️', cat: 'Weather', desc: 'Flat calm for about 20 seconds: every ship sails faster.' },
  shock:   { name: 'Oil shock',        icon: '📈', cat: 'Economy', desc: 'Sudden news jolts the oil market: the price jumps (or crashes), then drifts back to normal over the next minute or so. Good timing for whoever stockpiled, or sold early.' },
  field:   { name: 'Super-rich field', icon: '💎', cat: 'Economy', desc: 'Geologists report a super-rich oil field somewhere inside a marked area of No Man\'s Sea. Everyone sees the area, but the exact spot must be surveyed. It holds about three times the oil of a rich deposit, and pumps faster.' },
  blowout: { name: 'Well blowout',     icon: '🔥', cat: 'Economy', desc: 'One rig blows out and stops pumping for about 25 seconds, unless its owner pays to fix it. The biggest producers are the most likely to be hit.' },
  pirates: { name: 'Pirates',          icon: '🏴‍☠️', cat: 'Threats', desc: 'A pirate flotilla appears near the richest player\'s rigs and raids whatever looks weak: unguarded rigs and lone ships. They leave after about 2½ minutes. Sinking a pirate ship pays a bounty.' },
  rogue:   { name: 'Rogue submarine',  icon: '🦈', cat: 'Threats', desc: 'A rogue submarine hunts one region of No Man\'s Sea for about 3 minutes, torpedoing any ship it finds. It is hard to spot (sonar helps) and carries a big bounty.' },
};
export const EVENT_ORDER = ['storm', 'fogbank', 'calm', 'shock', 'field', 'blowout', 'pirates', 'rogue'];

// How often events happen: rounds between one event and the next (random within the range).
export const EVENT_MODES = {
  off:     { name: 'Off',     icon: '⛔', desc: 'No world events.' },
  light:   { name: 'Light',   icon: '🌤️', desc: 'An event every 2 to 3 minutes.', gap: [10, 15] },
  chaotic: { name: 'Chaotic', icon: '🌪️', desc: 'An event every 1 to 1½ minutes.', gap: [5, 8] },
  custom:  { name: 'Custom',  icon: '🎛️', desc: 'Pick which events can happen, and how often.' },
};
export const FIRST_EVENT_ROUND = 8;

export const EVENT_TUNING = {
  storm:   { r: 7, rounds: 4, step: 4 },
  fogbank: { r: 8, rounds: 3 },
  shock:   { up: 1.7, down: 0.55 },
  field:   { r: 7, reserves: [700, 900], rate: 8 }, // a 'super' deposit (DEPOSITS.super)
  blowout: { rounds: 2, fixCost: 60 },
  pirates: { rounds: 12, ships: ['hydrofoil', 'hydrofoil', 'corvette'], bounty: 140 },
  rogue:   { rounds: 15, r: 14, hp: 6, bounty: 450 },
};

// Oil spills: when a rig is destroyed or a Tanker sinks. Nobody can build a rig on a deposit inside a
// slick; sailing through one costs double oil. Slicks fade by themselves, or cleanup ships speed it up.
export const SPILLS = {
  rig: { r: 2, rounds: 12 },
  tanker: { r: 1, rounds: 8 },
  fire: { r: 1, rounds: 3 },   // burning oil from an Incendiary Junk: hurts enemy ships starting a turn in it
  scorched: { r: 1, rounds: 4 }, // extra size for rigs Kade the Burner destroys
  clean: { money: 30, rounds: 4, range: 2 }, // the Clean Up action (Drillship, Repair Ship): rounds taken off
};

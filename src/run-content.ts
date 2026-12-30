// Every relic, curse and boss: its name, and its whole effect in words. The effects themselves are in run.ts.

interface Entry { name: string; text: string }
const entries = <K extends string>(x: Record<K, Entry>) => x;

/** Kept for the whole run. */
export const RELICS = entries({
  openDoor: { name: 'Open Door', text: 'Any card can move to an empty column, not just a king.' },
  paintedHearts: { name: 'Painted Hearts', text: 'Hearts count as both red and black in columns.' },
  paintedSpades: { name: 'Painted Spades', text: 'Spades count as both red and black in columns.' },
  missingStep: { name: 'Missing Step', text: 'In columns, red cards can skip a rank, such as a red 6 on a black 8.' },
  handful: { name: 'Handful', text: 'Each draw turns over three cards, not one. The first time you turn the stock over gives 8 draws.' },
  sleight: { name: 'Sleight of Hand', text: 'You can play either of the top two waste cards.' },
  freeRefill: { name: 'Free Refill', text: 'Your first draw after sending a card home costs nothing.' },
  longBreath: { name: 'Long Breath', text: 'Drawing lowers your streak by one instead of ending it.' },
  highWire: { name: 'High Wire', text: 'Your streak starts at ×2 and can reach ×10, not ×5.' },
  dominoes: { name: 'Dominoes', text: 'Turning over a face-down card adds one to your streak.' },
  favourite: { name: 'Favourite', text: 'The suit of the first card you send home scores double for that deal.' },
  quartet: { name: 'Quartet', text: 'Sending home all four cards of a rank gives 2 draws and 50 points.' },
  cleanSweep: { name: 'Clean Sweep', text: 'Emptying a column gives 2 draws, once per column in each deal.' },
  headStart: { name: 'Head Start', text: 'The most deeply buried ace starts each deal already home.' },
  peephole: { name: 'Peephole', text: 'You can see the next face-down card in every column, and the next card in the stock.' },
  blackCat: { name: 'Black Cat', text: 'Sending a cursed card home gives 2 draws.' },
  rainyDay: { name: 'Rainy Day', text: 'Up to 10 unused draws carry over to your next deal.' },
});
export type RelicId = keyof typeof RELICS;
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];

/** Fixed to one card for the rest of the run: a drawback, and a reason to want it. */
export const CURSES = entries({
  leaden: { name: 'Leaden', text: 'It can only move on its own, not with other cards. Scores triple.' },
  thorny: { name: 'Thorny', text: 'Nothing can be placed on it in a column. Scores triple.' },
  thirsty: { name: 'Thirsty', text: 'Turning it over costs 2 draws. Sending it home gives 6.' },
  jealous: { name: 'Jealous', text: 'Sending it home ends your streak. Scores 60 extra.' },
  haunted: { name: 'Haunted', text: 'While it’s face up and not home, your streak can’t pass ×2. Scores 60 extra.' },
});
export type CurseId = keyof typeof CURSES;
export const CURSE_IDS = Object.keys(CURSES) as CurseId[];

/** One changed rule, for one deal. */
export const BOSSES = entries({
  miser: { name: 'The Miser', text: 'The stock can’t be turned over. You go through it once.' },
  gatekeeper: { name: 'The Gatekeeper', text: 'Nothing can move to an empty column.' },
  dyer: { name: 'The Dyer', text: 'Columns are built in matching colours, not alternating ones.' },
  heckler: { name: 'The Heckler', text: 'Your streak can’t pass ×2.' },
  tollkeeper: { name: 'The Tollkeeper', text: 'Moving cards between columns costs 1 draw each time.' },
  jailer: { name: 'The Jailer', text: 'One suit can’t go home until 8 other cards have.' },
});
export type BossId = keyof typeof BOSSES;
export const BOSS_IDS = Object.keys(BOSSES) as BossId[];

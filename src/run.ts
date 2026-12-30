// The roguelike's rules. Pure functions only: no DOM, no clocks, and no chance beyond the run's own seed.
import {
  cardName, cardsIn, deal as dealCards, isRed, isValidGame, isWon, rankOf, rng, suitOf, SUITS,
  type Card, type Game, type Move, type Pile,
} from './engine';
import {
  BOSS_IDS, BOSSES, CURSE_IDS, CURSES, RELIC_IDS, RELICS, type BossId, type CurseId, type RelicId,
} from './run-content';

export interface Cursed { card: Card; curse: CurseId }

export interface Deal {
  game: Game; // game.score is the score for this deal
  target: number;
  boss: BossId | null;
  jailed: number; // the suit the Jailer would hold
  draws: number;
  freeDraw: boolean;
  /** Cards sent home since the last draw. streakLevel turns this into a multiplier. */
  streak: number;
  favourite: number | null;
  /** Cards that have been home, so taking one back and returning it earns nothing. */
  scored: Card[];
  /** Once-per-deal effects that have already happened. */
  used: string[];
}

export interface Run {
  version: 1;
  seed: number;
  day: string | null; // the local date of a daily run
  number: number; // the current deal, from 1
  attempt: number; // redeals spent on this deal
  redeals: number;
  relics: RelicId[];
  curses: Cursed[];
  bosses: BossId[];
  points: number; // banked from finished deals
  carried: number; // extra draws brought into this deal
  phase: 'deal' | 'reward' | 'lost' | 'won';
  deal: Deal;
  offer: { relics: RelicId[]; curses: Cursed[] } | null;
}

export type RunEvent =
  | { type: 'home'; card: Card; points: number; level: number }
  | { type: 'flip'; card: Card; points: number }
  | { type: 'bonus'; points: number; why: RelicId }
  | { type: 'draws'; amount: number; why: RelicId | CurseId | BossId };

export interface Step {
  run: Run;
  events: RunEvent[];
  /** Cards were turned over, so the move can't be undone. */
  revealed: boolean;
}

export const DEALS = 9;
/** Draws for each deal, falling after each boss. */
const DRAWS = [30, 30, 30, 25, 25, 25, 18, 18, 18];
/** Added to the run's points for each draw left when a deal is passed. */
export const SPARE_DRAW = 10;
const TARGETS = [100, 170, 250, 350, 480, 620, 900, 1200, 1500];
/** How much of the target each boss asks for, at the first, second and third boss deal. Set from simulated runs. */
const BOSS_EASE: Record<BossId, [number, number, number]> = {
  miser: [0.8, 0.85, 0.9],
  gatekeeper: [0.65, 0.65, 0.65],
  dyer: [1.1, 1.1, 1.1],
  heckler: [1, 0.75, 0.6],
  tollkeeper: [0.6, 0.5, 0.45],
  jailer: [0.8, 0.85, 0.9],
};
/**
 * Deals where the automatic player, with no relics, scores less than this are thrown away. Changing this, or how
 * `suggest` plays, changes the cards in every daily run.
 */
const FAIR = 150;

const has = (run: Run, relic: RelicId) => run.relics.includes(relic);
const last = <T>(xs: T[]): T | undefined => xs[xs.length - 1];
export const curseOf = (run: Run, c: Card): CurseId | null => run.curses.find((x) => x.card === c)?.curse ?? null;
export const bossOf = (run: Run, number: number): BossId | null => (number % 3 === 0 ? run.bosses[number / 3 - 1] : null);

// ---------- chance ----------

function mix(...parts: number[]): number {
  let h = 0x9e3779b9;
  for (const p of parts) {
    h = Math.imul(h ^ p, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}
const shuffled = <T>(xs: readonly T[], seed: number): T[] => {
  const out = [...xs];
  const random = rng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** The local date as 2026-12-30. Everyone playing on that date gets the same run. */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daySeed = (day: string) => mix(...[...day].map((c) => c.charCodeAt(0)));

// ---------- starting ----------

export function startRun(seed: number, day: string | null = null): Run {
  const run: Run = {
    version: 1, seed, day, number: 1, attempt: 0, redeals: 1, relics: [], curses: [],
    bosses: shuffled(BOSS_IDS, mix(seed, 1)).slice(0, DEALS / 3), points: 0, carried: 0,
    phase: 'deal', deal: null as unknown as Deal, offer: null,
  };
  return { ...run, deal: newDeal(run, fairSeed(run)) };
}

/** What a deal asks for, and the draws it gives. */
export function terms(run: Run, number: number): { target: number; draws: number } {
  const boss = bossOf(run, number);
  const target = TARGETS[number - 1] * (boss ? BOSS_EASE[boss][number / 3 - 1] : 1);
  return { target: Math.round(target / 10) * 10, draws: DRAWS[number - 1] };
}

function newDeal(run: Run, seed: number): Deal {
  const boss = bossOf(run, run.number);
  const game = dealCards(seed, has(run, 'handful') ? 3 : 1);
  const scored = has(run, 'headStart') ? [sendDeepestAce(game)] : [];
  const { target, draws } = terms(run, run.number);
  return {
    game, target, boss, jailed: mix(run.seed, run.number, 2) % 4, draws: draws + run.carried,
    freeDraw: false, streak: 0, favourite: null, scored, used: [],
  };
}

/** Moves an ace to its foundation: the face-down one with most cards on it, or else the one furthest down the stock. */
function sendDeepestAce(g: Game): Card {
  const piles = [
    ...g.tableau.map((col) => ({ cards: col.cards, col })),
    { cards: g.stock, col: null },
  ];
  const aces = piles.flatMap(({ cards, col }) => cards.flatMap((c, i) => {
    if (rankOf(c) !== 1 || (col && i >= col.down)) return [];
    return [{ c, i, cards, col, depth: cards.length - i - (col ? 0 : 100) }];
  })).sort((a, b) => b.depth - a.depth);
  const ace = aces[0];
  // Every ace is already face up, about one deal in 8,000. The first of them will do.
  if (!ace) {
    const col = g.tableau.find((x) => rankOf(last(x.cards)!) === 1)!;
    const c = col.cards.pop()!;
    col.down = Math.max(0, col.down - 1);
    g.foundations[suitOf(c)].push(c);
    return c;
  }
  ace.cards.splice(ace.i, 1);
  if (ace.col) ace.col.down--;
  g.foundations[suitOf(ace.c)].push(ace.c);
  return ace.c;
}

/** What the automatic player scores on a deal with no relics, curses or boss. */
export function bareScore(seed: number): number {
  let run: Run = {
    version: 1, seed, day: null, number: 1, attempt: 0, redeals: 0, relics: [], curses: [], bosses: [], points: 0,
    carried: 0, phase: 'deal', deal: null as unknown as Deal, offer: null,
  };
  run.deal = { ...newDeal(run, seed), target: Infinity };
  for (let m = suggest(run, true); m && run.phase === 'deal'; m = suggest(run, true)) run = step(run, m)!.run;
  return run.deal.game.score;
}

function fairSeed(run: Run): number {
  for (let k = 0; ; k++) {
    const seed = mix(run.seed, run.number, run.attempt, 3, k);
    if (k === 50 || bareScore(seed) >= FAIR) return seed;
  }
}

// ---------- moving ----------

/** How many waste cards are spread out to be seen. */
export const wasteFan = (run: Run) => (run.deal.game.draw === 3 ? 3 : has(run, 'sleight') ? 2 : 1);

/** How far into a pile you can reach. For the waste, a count of 2 means the second card alone. */
export function liftable(run: Run, p: Pile): number {
  const g = run.deal.game;
  if (p === 's') return 0;
  if (p[0] === 't') return g.tableau[Number(p[1])].cards.length - g.tableau[Number(p[1])].down;
  return Math.min(p === 'w' && has(run, 'sleight') ? 2 : 1, cardsIn(g, p).length);
}

/** The cards a move would pick up. */
export function lifted(run: Run, from: Pile, count: number): Card[] {
  const cards = cardsIn(run.deal.game, from);
  return from === 'w' ? cards.slice(cards.length - count, cards.length - count + 1) : cards.slice(-count);
}

function fits(run: Run, card: Card, onto: Card): boolean {
  const gap = rankOf(onto) - rankOf(card);
  if (gap !== 1 && !(gap === 2 && isRed(card) && has(run, 'missingStep'))) return false;
  const eitherColour = (c: Card) =>
    (suitOf(c) === 1 && has(run, 'paintedHearts')) || (suitOf(c) === 0 && has(run, 'paintedSpades'));
  if (eitherColour(card) || eitherColour(onto)) return true;
  return (isRed(card) !== isRed(onto)) !== (run.deal.boss === 'dyer');
}

/** True while the Jailer is still holding a suit. */
export const isJailed = (run: Run, suit: number) =>
  run.deal.boss === 'jailer' && suit === run.deal.jailed &&
  run.deal.game.foundations.reduce((n, f, s) => n + (s === suit ? 0 : f.length), 0) < 8;

/** For moves the ordinary rules don't allow either. */
export const PLAIN_NO = 'That card can’t go there';

/** Why a move isn't allowed, in words, or null if it is. */
export function problem(run: Run, m: Move): string | null {
  const { deal: d } = run;
  const g = d.game;
  if (run.phase !== 'deal') return 'This deal is over';
  if (m.type === 'draw') {
    if (g.stock.length > 0) return d.draws > 0 || d.freeDraw ? null : 'You have no draws left';
    if (g.waste.length === 0) return 'The stock is empty';
    return d.boss === 'miser' ? 'The Miser won’t let you turn the stock over' : null;
  }
  const { from, to, count } = m;
  if (from === to || to === 's' || to === 'w') return PLAIN_NO;
  if (!Number.isInteger(count) || count < 1 || count > liftable(run, from)) return PLAIN_NO;
  const source = cardsIn(g, from);
  const card = source[source.length - count];
  const alone = count === 1 || from === 'w';
  const target = cardsIn(g, to);
  if (to[0] === 'f') {
    const suit = suitOf(card);
    if (!alone || suit !== Number(to[1]) || rankOf(card) !== target.length + 1) return PLAIN_NO;
    return isJailed(run, suit) ? `The Jailer is holding the ${SUITS[suit]} until 8 other cards are home` : null;
  }
  const onto = last(target);
  if (onto === undefined) {
    if (d.boss === 'gatekeeper') return 'The Gatekeeper won’t let anything into an empty column';
    if (rankOf(card) !== 13 && !has(run, 'openDoor')) return 'Only a king can go in an empty column';
  } else {
    if (!fits(run, card, onto)) return PLAIN_NO;
    if (curseOf(run, onto) === 'thorny') return `The ${cardName(onto)} is Thorny, so nothing can go on it`;
  }
  const heavy = alone ? undefined : source.slice(-count).find((c) => curseOf(run, c) === 'leaden');
  if (heavy !== undefined) return `The ${cardName(heavy)} is Leaden, so it only moves on its own`;
  if (d.boss === 'tollkeeper' && from[0] === 't' && d.draws === 0) return 'The Tollkeeper wants a draw, and you have none';
  return null;
}

/** True when no more cards can come from the stock. */
export function isDry(run: Run): boolean {
  const { game: g, draws, freeDraw, boss } = run.deal;
  if (draws === 0 && !freeDraw) return true;
  return g.stock.length === 0 && (g.waste.length === 0 || boss === 'miser');
}

const streakCap = (run: Run) => (has(run, 'highWire') ? 10 : 5);
const streakStart = (run: Run) => (has(run, 'highWire') ? 2 : 1);

/** A Haunted card that is face up and not home. */
const isHaunted = (run: Run) => run.curses.some(({ card, curse }) => {
  const g = run.deal.game;
  return curse === 'haunted' && (g.waste.includes(card) || g.tableau.some((col) => col.cards.includes(card, col.down)));
});

/** What the next card sent home will be multiplied by. */
export const streakLevel = (run: Run) =>
  Math.min(run.deal.streak + streakStart(run), run.deal.boss === 'heckler' || isHaunted(run) ? 2 : streakCap(run));

const copy = (run: Run): Run => {
  const { deal: d } = run;
  const g = d.game;
  return {
    ...run,
    deal: {
      ...d,
      scored: [...d.scored],
      used: [...d.used],
      game: {
        ...g,
        stock: [...g.stock],
        waste: [...g.waste],
        foundations: g.foundations.map((f) => [...f]),
        tableau: g.tableau.map((c) => ({ cards: [...c.cards], down: c.down })),
      },
    },
  };
};

/** Plays a move, or returns null if it isn't allowed. Never changes `run`. */
export function step(run: Run, m: Move): Step | null {
  if (problem(run, m) !== null) return null;
  const n = copy(run);
  const d = n.deal;
  const g = d.game;
  const events: RunEvent[] = [];
  let revealed = false;

  const giveDraws = (amount: number, why: RelicId | CurseId | BossId) => {
    const change = Math.max(-d.draws, amount);
    if (change === 0) return;
    d.draws += change;
    events.push({ type: 'draws', amount: change, why });
  };
  /** True the first time it is asked about something in each deal. */
  const once = (what: string) => !d.used.includes(what) && d.used.push(what) > 0;
  const lengthenStreak = () => (d.streak = Math.min(d.streak + 1, streakCap(n) - streakStart(n)));
  const turnUp = (c: Card) => {
    revealed = true;
    if (curseOf(n, c) === 'thirsty' && once(`thirsty ${c}`)) giveDraws(-2, 'thirsty');
  };

  g.moves++;
  if (m.type === 'draw') {
    if (g.stock.length === 0) {
      g.stock = g.waste.reverse();
      g.waste = [];
      if (has(n, 'handful') && once('handful')) giveDraws(8, 'handful');
      return { run: n, events, revealed };
    }
    if (d.freeDraw) d.freeDraw = false;
    else d.draws--;
    d.streak = has(n, 'longBreath') ? Math.max(0, d.streak - 1) : 0;
    const drawn = g.stock.splice(-g.draw).reverse();
    g.waste.push(...drawn);
    drawn.forEach(turnUp);
    return { run: n, events, revealed };
  }

  const { from, to, count } = m;
  const cards = lifted(n, from, count);
  const source = cardsIn(g, from);
  source.splice(source.length - count, cards.length);
  cardsIn(g, to).push(...cards);
  if (d.boss === 'tollkeeper' && from[0] === 't' && to[0] === 't') giveDraws(-1, 'tollkeeper');

  if (to[0] === 'f' && !d.scored.includes(cards[0])) {
    const card = cards[0];
    const curse = curseOf(n, card);
    const level = streakLevel(n);
    d.favourite ??= suitOf(card);
    d.scored.push(card);
    let points = 10 * level * (curse === 'leaden' || curse === 'thorny' ? 3 : 1);
    if (curse === 'jealous' || curse === 'haunted') points += 60;
    if (has(n, 'favourite') && suitOf(card) === d.favourite) points *= 2;
    g.score += points;
    events.push({ type: 'home', card, points, level });
    if (curse === 'jealous') d.streak = 0;
    else lengthenStreak();
    if (curse === 'thirsty') giveDraws(6, 'thirsty');
    if (curse && has(n, 'blackCat')) giveDraws(2, 'blackCat');
    if (has(n, 'freeRefill')) d.freeDraw = true;
    if (has(n, 'quartet') && [0, 1, 2, 3].every((s) => d.scored.includes(s * 13 + (card % 13)))) {
      g.score += 50;
      events.push({ type: 'bonus', points: 50, why: 'quartet' });
      giveDraws(2, 'quartet');
    }
  }

  if (from[0] === 't') {
    const col = g.tableau[Number(from[1])];
    if (col.cards.length === 0) {
      if (has(n, 'cleanSweep') && once(`emptied ${from}`)) giveDraws(2, 'cleanSweep');
    } else if (col.down === col.cards.length) {
      col.down--;
      g.score += 5;
      const card = last(col.cards)!;
      events.push({ type: 'flip', card, points: 5 });
      if (has(n, 'dominoes')) lengthenStreak();
      turnUp(card);
    }
  }

  if (g.score >= d.target || isWon(g)) {
    n.points += g.score + d.draws * SPARE_DRAW;
    n.phase = n.number === DEALS ? 'won' : 'reward';
    if (n.phase === 'reward') n.offer = makeOffer(n);
  }
  return { run: n, events, revealed };
}

// ---------- between deals ----------

/** Low cards would shrug these off, and a Haunted king would never leave. */
const canCarry = (curse: CurseId, c: Card) =>
  curse === 'leaden' || curse === 'thorny' ? rankOf(c) >= 4 : curse === 'haunted' ? rankOf(c) <= 9 : true;

function makeOffer(run: Run): Run['offer'] {
  const relics = shuffled(RELIC_IDS, mix(run.seed, run.number, 4)).filter((r) => !has(run, r)).slice(0, 3);
  if (run.deal.boss) return { relics, curses: [] };
  const deck = shuffled(Array.from({ length: 52 }, (_, i) => i), mix(run.seed, run.number, 5)).filter((c) => !curseOf(run, c));
  const curses = shuffled(CURSE_IDS, mix(run.seed, run.number, 6)).slice(0, 2).map((curse, i) => {
    const card = deck.find((c) => canCarry(curse, c) && c % 2 === i)!; // even and odd, so never the same card
    return { card, curse };
  });
  return { relics, curses };
}

/** Takes one relic and, unless a boss was just beaten, one curse. Then deals again. */
export function choose(run: Run, relic: RelicId, curse: number | null): Run | null {
  const { offer } = run;
  if (run.phase !== 'reward' || !offer?.relics.includes(relic)) return null;
  if (offer.curses.length > 0 && !offer.curses[curse ?? -1]) return null;
  const n: Run = {
    ...run,
    number: run.number + 1,
    attempt: 0,
    redeals: run.redeals + (run.deal.boss ? 1 : 0),
    relics: [...run.relics, relic],
    curses: offer.curses.length > 0 ? [...run.curses, offer.curses[curse!]] : run.curses,
    phase: 'deal',
    offer: null,
  };
  n.carried = has(n, 'rainyDay') ? Math.min(10, run.deal.draws) : 0;
  return { ...n, deal: newDeal(n, fairSeed(n)) };
}

/** Swaps the current deal for a new one, if any redeals are left. */
export function redeal(run: Run): Run | null {
  if (run.phase !== 'deal' || run.redeals === 0) return null;
  const n = { ...run, redeals: run.redeals - 1, attempt: run.attempt + 1 };
  return { ...n, deal: newDeal(n, fairSeed(n)) };
}

export const giveUp = (run: Run): Run =>
  run.phase === 'deal' ? { ...run, phase: 'lost', points: run.points + run.deal.game.score } : run;

/** Structural check for saved runs, so a damaged save can't break the app. */
export function isValidRun(x: unknown): x is Run {
  try {
    const r = x as Run;
    const d = r.deal;
    const counts = [r.seed, r.attempt, r.redeals, r.points, r.carried, d.draws, d.streak, d.target];
    const isCard = (c: unknown) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 52;
    const isCursed = (c: Cursed) => isCard(c.card) && c.curse in CURSES;
    return (
      r.version === 1 &&
      (r.day === null || /^\d{4}-\d{2}-\d{2}$/.test(r.day)) &&
      counts.every((n) => Number.isInteger(n) && n >= 0) &&
      Number.isInteger(r.number) && r.number >= 1 && r.number <= DEALS &&
      r.relics.every((id) => id in RELICS) && new Set(r.relics).size === r.relics.length &&
      r.curses.every(isCursed) &&
      r.bosses.length === DEALS / 3 && r.bosses.every((id) => id in BOSSES) &&
      isValidGame(d.game) &&
      (d.boss === null || d.boss in BOSSES) &&
      [0, 1, 2, 3].includes(d.jailed) && [null, 0, 1, 2, 3].includes(d.favourite) &&
      typeof d.freeDraw === 'boolean' &&
      d.scored.every(isCard) && d.used.every((u) => typeof u === 'string') &&
      (r.phase === 'reward'
        ? r.offer!.relics.length > 0 && r.offer!.relics.every((id) => id in RELICS) && r.offer!.curses.every(isCursed)
        : ['deal', 'lost', 'won'].includes(r.phase))
    );
  } catch {
    return false;
  }
}

// ---------- suggestions ----------

const COLUMNS: Pile[] = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const FOUNDATIONS: Pile[] = ['f0', 'f1', 'f2', 'f3'];
const allowed = (run: Run, m: Move) => problem(run, m) === null;

/** The move that sends a card to its foundation, if it's allowed. */
export function homeMove(run: Run, from: Pile, count = 1): Move | null {
  if (from === 's' || from[0] === 'f' || count > liftable(run, from)) return null;
  const card = lifted(run, from, count)[0];
  const m: Move = { type: 'move', from, to: FOUNDATIONS[suitOf(card)], count };
  return allowed(run, m) ? m : null;
}

/** A move on the table that clearly makes progress, ignoring the stock. Each kind can only happen so often, so these never go in circles. */
function tableMove(run: Run): Move | null {
  const { tableau } = run.deal.game;
  const reach = liftable(run, 'w');
  const byDepth = COLUMNS.filter((p) => tableau[Number(p[1])].cards.length > 0)
    .sort((a, b) => tableau[Number(b[1])].down - tableau[Number(a[1])].down);
  const onto = [...COLUMNS].sort((a, b) => Number(!tableau[Number(a[1])].cards.length) - Number(!tableau[Number(b[1])].cards.length));

  // Turn over face-down cards, preferring to keep empty columns empty.
  for (const from of byDepth) {
    if (tableau[Number(from[1])].down === 0) continue;
    if (liftable(run, from) === 1) {
      const m = homeMove(run, from);
      if (m) return m;
    }
    for (const to of onto) {
      const m: Move = { type: 'move', from, to, count: liftable(run, from) };
      if (allowed(run, m)) return m;
    }
  }
  for (const from of byDepth) {
    const m = homeMove(run, from);
    if (m) return m;
  }
  for (let count = 1; count <= reach; count++) {
    const m = homeMove(run, 'w', count);
    if (m) return m;
  }
  for (const to of onto) {
    for (let count = 1; count <= reach; count++) {
      const m: Move = { type: 'move', from: 'w', to, count };
      if (allowed(run, m)) return m;
    }
  }
  // Moves that pay off next turn: splitting a run to free a card, or emptying a column for a king.
  for (const from of byDepth) {
    const { cards } = tableau[Number(from[1])];
    for (let count = 1; count <= liftable(run, from); count++) {
      const empties = count === cards.length;
      const under = cards[cards.length - count - 1];
      if (!empties && rankOf(under) !== run.deal.game.foundations[suitOf(under)].length + 1) continue;
      for (const to of onto) {
        if (empties && tableau[Number(to[1])].cards.length === 0) continue;
        const m: Move = { type: 'move', from, to, count };
        const next = allowed(run, m) && step(run, m)?.run;
        if (!next || next.phase !== 'deal') continue;
        if (!empties && homeMove(next, from)) return m;
        if (empties && [...byDepth, 'w' as Pile].some((p) => {
          const n = liftable(next, p);
          return (p === 'w' || next.deal.game.tableau[Number(p[1])].down > 0) && n > 0 &&
            allowed(next, { type: 'move', from: p, to: from, count: n });
        })) return m;
      }
    }
  }
  return null;
}

/**
 * A suggested move, or null when nothing useful is left. As in the ordinary game, it only says to draw when
 * the draws you have would reach something. `blind` draws without checking.
 */
export function suggest(run: Run, blind = false): Move | null {
  const now = tableMove(run);
  if (now) return now;
  if (!allowed(run, { type: 'draw' })) return null;
  if (blind) return run.deal.game.stock.length + run.deal.draws > 0 ? { type: 'draw' } : null;
  let sim: Run | undefined = run;
  for (let i = 0; i < 60 && sim; i++) {
    sim = step(sim, { type: 'draw' })?.run;
    if (sim && tableMove(sim)) return { type: 'draw' };
  }
  return null;
}

/** True when nothing is hidden and nothing is left to draw, so the rest can be played out mechanically. */
export function canFinish(run: Run): boolean {
  const g = run.deal.game;
  return run.phase === 'deal' && g.stock.length + g.waste.length === 0 && g.tableau.every((c) => c.down === 0) &&
    COLUMNS.some((p) => homeMove(run, p));
}

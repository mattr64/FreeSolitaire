// Klondike rules. Pure functions only: no DOM, no clocks, no hidden state.

/** A card is 0..51: suit = floor(id / 13), rank = id % 13 + 1. */
export type Card = number;
export type DrawCount = 1 | 3;
/** s = stock, w = waste, f0-f3 = foundations (one per suit), t0-t6 = tableau. */
export type Pile = 's' | 'w' | `f${number}` | `t${number}`;

export const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'] as const;
const RANK_NAMES = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];

export const suitOf = (c: Card) => Math.floor(c / 13);
export const rankOf = (c: Card) => (c % 13) + 1;
export const isRed = (c: Card) => suitOf(c) % 2 === 1;
export const cardName = (c: Card) => `${RANK_NAMES[rankOf(c) - 1]} of ${SUITS[suitOf(c)]}`;

export interface Column {
  cards: Card[];
  /** How many cards at the start of `cards` are face down. */
  down: number;
}

export interface Game {
  seed: number;
  draw: DrawCount;
  stock: Card[]; // last card is the top
  waste: Card[]; // last card is the top
  foundations: Card[][];
  tableau: Column[];
  score: number;
  moves: number;
}

export type Move = { type: 'draw' } | { type: 'move'; from: Pile; to: Pile; count: number };

export function rng(seed: number): () => number {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deal(seed: number, draw: DrawCount): Game {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  const random = rng(seed);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau = Array.from({ length: 7 }, (_, i) => ({ cards: deck.splice(0, i + 1), down: i }));
  return { seed, draw, stock: deck, waste: [], foundations: [[], [], [], []], tableau, score: 0, moves: 0 };
}

const indexOf = (p: Pile) => Number(p[1]);

export function cardsIn(g: Game, p: Pile): Card[] {
  if (p === 's') return g.stock;
  if (p === 'w') return g.waste;
  return p[0] === 'f' ? g.foundations[indexOf(p)] : g.tableau[indexOf(p)].cards;
}

/** How many cards can be lifted from the end of a pile. */
export function liftable(g: Game, p: Pile): number {
  if (p === 's') return 0;
  if (p[0] === 't') {
    const col = g.tableau[indexOf(p)];
    return col.cards.length - col.down;
  }
  return Math.min(1, cardsIn(g, p).length);
}

export function isLegal(g: Game, m: Move): boolean {
  if (m.type === 'draw') return g.stock.length + g.waste.length > 0;
  const { from, to, count } = m;
  if (from === to || to === 's' || to === 'w') return false;
  if (!Number.isInteger(count) || count < 1 || count > liftable(g, from)) return false;
  const source = cardsIn(g, from);
  const card = source[source.length - count];
  const target = cardsIn(g, to);
  if (to[0] === 'f') {
    return count === 1 && suitOf(card) === indexOf(to) && rankOf(card) === target.length + 1;
  }
  if (target.length === 0) return rankOf(card) === 13;
  const top = target[target.length - 1];
  return isRed(top) !== isRed(card) && rankOf(top) === rankOf(card) + 1;
}

/** Returns the next state, or null if the move is illegal. Never mutates `g`. */
export function play(g: Game, m: Move): Game | null {
  if (!isLegal(g, m)) return null;
  const n: Game = structuredClone(g);
  n.moves++;
  if (m.type === 'draw') {
    if (n.stock.length > 0) {
      n.waste.push(...n.stock.splice(-n.draw).reverse());
    } else {
      n.stock = n.waste.reverse();
      n.waste = [];
      if (n.draw === 1) n.score = Math.max(0, n.score - 100);
    }
    return n;
  }
  const { from, to, count } = m;
  const source = cardsIn(n, from);
  cardsIn(n, to).push(...source.splice(-count));
  if (to[0] === 'f' && from[0] !== 'f') n.score += 10;
  if (to[0] === 't' && from === 'w') n.score += 5;
  if (to[0] === 't' && from[0] === 'f') n.score = Math.max(0, n.score - 15);
  if (from[0] === 't') {
    const col = n.tableau[indexOf(from)];
    if (col.down > 0 && col.down === col.cards.length) {
      col.down--;
      n.score += 5;
    }
  }
  return n;
}

export const isWon = (g: Game) => g.foundations.every((f) => f.length === 13);

/** The move that sends the top card of a pile to its foundation, if legal. */
export function homeMove(g: Game, from: Pile): Move | null {
  const cards = cardsIn(g, from);
  if (from[0] === 'f' || from === 's' || cards.length === 0) return null;
  const m: Move = { type: 'move', from, to: `f${suitOf(cards[cards.length - 1])}`, count: 1 };
  return isLegal(g, m) ? m : null;
}

const COLUMNS: Pile[] = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];

/** True if a card that would make progress is waiting to be put on this column. */
function wanted(g: Game, to: Pile): boolean {
  if (!homeMove(g, 'w') && isLegal(g, { type: 'move', from: 'w', to, count: 1 })) return true;
  return COLUMNS.some((from) => {
    const { down } = g.tableau[indexOf(from)];
    const count = liftable(g, from);
    if (down === 0 || (count === 1 && homeMove(g, from))) return false;
    return isLegal(g, { type: 'move', from, to, count });
  });
}

/** A move on the table that clearly makes progress, ignoring the stock. */
function usefulMove(g: Game): Move | null {
  for (const from of [...COLUMNS, 'w'] as Pile[]) {
    const m = homeMove(g, from);
    // Leave a card where it is while something useful can be built on it.
    if (m && (from === 'w' || !wanted(g, from))) return m;
  }
  const kingWaiting =
    (g.waste.length > 0 && rankOf(g.waste[g.waste.length - 1]) === 13) ||
    g.tableau.some((c) => c.down > 0 && rankOf(c.cards[c.down]) === 13);
  // Biggest face-down stacks first.
  const byDepth = [...COLUMNS].sort((a, b) => g.tableau[indexOf(b)].down - g.tableau[indexOf(a)].down);
  for (const from of byDepth) {
    const col = g.tableau[indexOf(from)];
    if (col.cards.length === 0 || (col.down === 0 && !kingWaiting)) continue;
    for (const to of COLUMNS) {
      // Moving a whole column onto an empty one achieves nothing.
      if (col.down === 0 && g.tableau[indexOf(to)].cards.length === 0) continue;
      const m: Move = { type: 'move', from, to, count: col.cards.length - col.down };
      if (isLegal(g, m)) return m;
    }
  }
  for (const to of COLUMNS) {
    const m: Move = { type: 'move', from: 'w', to, count: 1 };
    if (isLegal(g, m)) return m;
  }
  return null;
}

/** Moves that only pay off next turn: splitting a run, or taking a card back off a foundation. */
function setupMove(g: Game): Move | null {
  for (const from of COLUMNS) {
    const cards = cardsIn(g, from);
    for (let count = 1; count < liftable(g, from); count++) {
      const under = cards[cards.length - count - 1];
      if (rankOf(under) !== g.foundations[suitOf(under)].length + 1) continue;
      for (const to of COLUMNS) {
        const m: Move = { type: 'move', from, to, count };
        if (isLegal(g, m)) return m;
      }
    }
  }
  for (const from of ['f0', 'f1', 'f2', 'f3'] as Pile[]) {
    for (const to of COLUMNS) {
      const m: Move = { type: 'move', from, to, count: 1 };
      const next = play(g, m);
      if (next && wanted(next, to)) return m;
    }
  }
  return null;
}

/** A suggested move, or null when even a full trip through the stock offers nothing. */
export function hint(g: Game): Move | null {
  const steps = 2 * (Math.ceil((g.stock.length + g.waste.length) / g.draw) + 2);
  for (const find of [usefulMove, setupMove]) {
    const now = find(g);
    if (now) return now;
    let sim: Game | null = g;
    for (let i = 0; i < steps && sim; i++) {
      sim = play(sim, { type: 'draw' });
      if (sim && find(sim)) return { type: 'draw' };
    }
  }
  return null;
}

/** True when the rest of the game can be played out mechanically. */
export function canFinish(g: Game): boolean {
  if (isWon(g) || g.tableau.some((c) => c.down > 0)) return false;
  return g.draw === 1 || g.stock.length + g.waste.length === 0;
}

export function finishStep(g: Game): Move {
  for (const from of ['w', ...COLUMNS] as Pile[]) {
    const m = homeMove(g, from);
    if (m) return m;
  }
  return { type: 'draw' };
}

/** Structural check for saved games, so a damaged save can't break the app. */
export function isValidGame(x: unknown): x is Game {
  try {
    const g = x as Game;
    const all = [...g.stock, ...g.waste, ...g.foundations.flat(), ...g.tableau.flatMap((c) => c.cards)];
    return (
      (g.draw === 1 || g.draw === 3) &&
      [g.seed, g.score, g.moves].every(Number.isFinite) &&
      g.foundations.length === 4 &&
      g.foundations.every((f, s) => f.every((c, i) => c === s * 13 + i)) &&
      g.tableau.length === 7 &&
      g.tableau.every(
        (c) => Number.isInteger(c.down) && c.down >= 0 && (c.cards.length === 0 ? c.down === 0 : c.down < c.cards.length),
      ) &&
      all.length === 52 &&
      new Set(all).size === 52 &&
      all.every((c) => Number.isInteger(c) && c >= 0 && c < 52)
    );
  } catch {
    return false;
  }
}

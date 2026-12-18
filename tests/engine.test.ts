import { describe, expect, it } from 'vitest';
import {
  canFinish, cardsIn, deal, finishStep, hint, isLegal, isValidGame, isWon, liftable, play,
  type Game, type Move, type Pile,
} from '../src/engine';

const S = 0, H = 13, C = 26;
const card = (suit: number, rank: number) => suit + rank - 1;

/** A deliberately partial position: only the piles given hold cards. */
function position(p: Partial<Game>): Game {
  return {
    seed: 1, draw: 1, stock: [], waste: [], foundations: [[], [], [], []],
    tableau: Array.from({ length: 7 }, () => ({ cards: [], down: 0 })), score: 0, moves: 0, ...p,
  };
}
const cols = (...cs: [number[], number][]) =>
  Array.from({ length: 7 }, (_, i) => ({ cards: cs[i]?.[0] ?? [], down: cs[i]?.[1] ?? 0 }));
const mv = (from: Pile, to: Pile, count = 1): Move => ({ type: 'move', from, to, count });

describe('deal', () => {
  it('lays out 28 tableau cards and 24 in the stock', () => {
    const g = deal(42, 1);
    expect(g.tableau.map((c) => c.cards.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(g.tableau.map((c) => c.down)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(g.stock).toHaveLength(24);
    expect(isValidGame(g)).toBe(true);
  });
  it('is repeatable by seed and varies between seeds', () => {
    expect(deal(7, 1)).toEqual(deal(7, 1));
    expect(deal(7, 1).stock).not.toEqual(deal(8, 1).stock);
  });
});

describe('stock', () => {
  it('draws one or three, and recycles in the original order', () => {
    for (const draw of [1, 3] as const) {
      const start = deal(5, draw);
      let g = play(start, { type: 'draw' })!;
      expect(g.waste).toEqual(start.stock.slice(-draw).reverse());
      while (g.stock.length) g = play(g, { type: 'draw' })!;
      g = play(g, { type: 'draw' })!;
      expect(g.stock).toEqual(start.stock);
      expect(g.waste).toEqual([]);
    }
  });
  it('draws what is left when fewer than three remain', () => {
    const g = play(position({ draw: 3, stock: [1, 2] }), { type: 'draw' })!;
    expect(g.waste).toEqual([2, 1]);
  });
  it('cannot draw when stock and waste are both empty', () => {
    expect(play(position({}), { type: 'draw' })).toBeNull();
  });
});

describe('moves', () => {
  it('builds the tableau down in alternating colours', () => {
    const g = position({ tableau: cols([[card(S, 8)], 0], [[card(H, 7)], 0], [[card(C, 7)], 0], [[card(H, 6)], 0]) });
    expect(isLegal(g, mv('t1', 't0'))).toBe(true);
    expect(isLegal(g, mv('t2', 't0'))).toBe(false); // same colour
    expect(isLegal(g, mv('t3', 't0'))).toBe(false); // wrong rank
    expect(isLegal(g, mv('t0', 't1'))).toBe(false); // wrong direction
  });
  it('moves a run together and turns over the card beneath', () => {
    const g = position({ tableau: cols([[card(C, 2), card(H, 7), card(S, 6)], 1], [[card(S, 8)], 0]) });
    expect(isLegal(g, mv('t0', 't1', 3))).toBe(false); // includes a face-down card
    const n = play(g, mv('t0', 't1', 2))!;
    expect(n.tableau[1].cards).toEqual([card(S, 8), card(H, 7), card(S, 6)]);
    expect(n.tableau[0]).toEqual({ cards: [card(C, 2)], down: 0 });
    expect(n.score).toBe(5);
  });
  it('only allows kings on empty columns', () => {
    const g = position({ tableau: cols([[card(H, 13)], 0], [[card(H, 12)], 0]) });
    expect(isLegal(g, mv('t0', 't5'))).toBe(true);
    expect(isLegal(g, mv('t1', 't5'))).toBe(false);
  });
  it('builds foundations up by suit from the ace', () => {
    const g = position({ waste: [card(H, 2)], tableau: cols([[card(H, 1)], 0]) });
    expect(isLegal(g, mv('w', 'f1'))).toBe(false);
    expect(isLegal(g, mv('t0', 'f0'))).toBe(false);
    const n = play(play(g, mv('t0', 'f1'))!, mv('w', 'f1'))!;
    expect(n.foundations[1]).toEqual([card(H, 1), card(H, 2)]);
    expect(n.score).toBe(20);
  });
  it('never changes the state it was given', () => {
    const g = deal(3, 3);
    const before = structuredClone(g);
    play(g, { type: 'draw' });
    expect(g).toEqual(before);
  });
});

describe('hints and finishing', () => {
  it('says so when a full trip through the stock offers nothing', () => {
    expect(hint(position({ stock: [card(S, 9), card(C, 9)] }))).toBeNull();
  });
  it('suggests drawing when a useful card is further down the stock', () => {
    expect(hint(position({ stock: [card(S, 1), card(C, 9)] }))).toEqual({ type: 'draw' });
  });
  it('suggests splitting a run to free a card for its foundation', () => {
    const g = position({
      foundations: [[], [card(H, 1), card(H, 2), card(H, 3), card(H, 4), card(H, 5), card(H, 6)], [], []],
      tableau: cols([[card(H, 7), card(S, 6)], 0], [[card(C, 2), card(39, 7)], 1]),
    });
    expect(hint(g)).toEqual(mv('t0', 't1'));
  });
  it('suggests taking a card back when that lets another be uncovered', () => {
    const spades = [card(S, 1), card(S, 2), card(S, 3), card(S, 4), card(S, 5), card(S, 6), card(S, 7), card(S, 8)];
    const g = position({
      foundations: [spades, [], [], []],
      tableau: cols([[card(H, 9)], 0], [[card(C, 2), card(H, 7)], 1]),
    });
    expect(hint(g)).toEqual(mv('f0', 't0'));
    const n = play(g, hint(g)!)!;
    expect(hint(n)).toEqual(mv('t1', 't0')); // not straight back to the foundation
  });
  it('does not offer to finish while cards are face down', () => {
    expect(canFinish(deal(1, 1))).toBe(false);
  });
});

it('keeps every invariant over 400 hint-led games, and finishes all it offers to', () => {
  let wins = 0;
  for (let seed = 0; seed < 400; seed++) {
    let g = deal(seed, seed % 2 ? 1 : 3);
    const seen = new Set<string>();
    for (let i = 0; i < 600 && !isWon(g); i++) {
      const finishing = canFinish(g);
      const m = finishing ? finishStep(g) : hint(g);
      if (!m) break;
      const position = JSON.stringify([g.stock, g.waste, g.foundations, g.tableau]);
      expect(seen.has(position), `hints go in circles on seed ${seed}`).toBe(false);
      seen.add(position);
      const n = play(g, m);
      expect(n, `illegal suggestion on seed ${seed}`).not.toBeNull();
      g = n!;
      if (!isValidGame(g)) throw new Error(`invalid state on seed ${seed}`);
      for (let t = 0; t < 7; t++) {
        const p: Pile = `t${t}`;
        expect(liftable(g, p) > 0).toBe(cardsIn(g, p).length > 0);
      }
      if (finishing) expect(canFinish(g) || isWon(g)).toBe(true);
    }
    if (canFinish(g)) throw new Error(`could not finish seed ${seed}`);
    if (isWon(g)) wins++;
  }
  expect(wins).toBeGreaterThan(20);
});

it('rejects damaged saves', () => {
  const g = deal(1, 1);
  for (const bad of [null, {}, 'x', { ...g, stock: g.stock.slice(1) }, { ...g, draw: 2 }]) {
    expect(isValidGame(bad)).toBe(false);
  }
});

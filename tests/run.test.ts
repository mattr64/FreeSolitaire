import { describe, expect, it } from 'vitest';
import { playRun } from '../scripts/players';
import { isValidGame, isWon, type Card, type Column, type Game, type Move, type Pile } from '../src/engine';
import {
  bareScore, canFinish, choose, dayKey, daySeed, DEALS, giveUp, isDry, isJailed, isValidRun, liftable, problem, redeal,
  startRun, step, streakLevel, suggest, terms, type Deal, type Run,
} from '../src/run';
import { BOSS_IDS, CURSE_IDS, RELIC_IDS, type BossId, type CurseId, type RelicId } from '../src/run-content';

const S = 0, H = 13, C = 26, D = 39;
const card = (suit: number, rank: number) => suit + rank - 1;
const upTo = (suit: number, rank: number) => Array.from({ length: rank }, (_, i) => suit + i);
const cols = (...cs: [Card[], number?][]): Column[] =>
  Array.from({ length: 7 }, (_, i) => ({ cards: cs[i]?.[0] ?? [], down: cs[i]?.[1] ?? 0 }));
const mv = (from: Pile, to: Pile, count = 1): Move => ({ type: 'move', from, to, count });
const DRAW: Move = { type: 'draw' };

/** A partial position: only the piles given hold cards, and the target is out of reach. */
function position(
  game: Partial<Game>,
  { relics = [], curses = [], ...deal }: Partial<Deal> & { relics?: RelicId[]; curses?: [Card, CurseId][] } = {},
): Run {
  const run = startRun(1);
  return {
    ...run, relics, curses: curses.map(([c, curse]) => ({ card: c, curse })),
    deal: {
      ...run.deal, target: 100_000, draws: 10, ...deal,
      game: { ...run.deal.game, stock: [], waste: [], foundations: [[], [], [], []], tableau: cols(), score: 0, ...game },
    },
  };
}
const go = (run: Run, ...moves: Move[]) => moves.reduce((r, m) => {
  const next = step(r, m);
  if (!next) throw new Error(`${JSON.stringify(m)}: ${problem(r, m)}`);
  return next.run;
}, run);
const boss = (id: BossId) => ({ boss: id });

describe('a run', () => {
  it('is the same for the same seed, and different for another', () => {
    expect(startRun(7)).toEqual(startRun(7));
    expect(startRun(7).deal.game).not.toEqual(startRun(8).deal.game);
  });
  it('takes the daily seed from the local date alone', () => {
    expect(dayKey(new Date(2026, 11, 30, 0, 1))).toBe('2026-12-30');
    expect(dayKey(new Date(2026, 11, 30, 23, 59))).toBe('2026-12-30');
    expect(daySeed('2026-12-30')).toBe(daySeed('2026-12-30'));
    const seeds = Array.from({ length: 365 }, (_, i) => daySeed(dayKey(new Date(2027, 0, 1 + i))));
    expect(new Set(seeds).size).toBe(365);
  });
  it('meets three different bosses, at every third deal', () => {
    const run = startRun(3);
    expect(new Set(run.bosses).size).toBe(3);
    expect(run.deal.boss).toBeNull();
    expect(terms(run, 9).target).toBeGreaterThan(terms(run, 1).target);
  });
  it('throws out hopeless deals', () => {
    for (let seed = 0; seed < 60; seed++) expect(bareScore(startRun(seed).deal.game.seed)).toBeGreaterThanOrEqual(150);
  });
});

describe('scoring', () => {
  const aces = () => position({ stock: [card(C, 9)], tableau: cols([[card(S, 2), card(S, 1)]], [[card(H, 1)]]) });
  it('pays 10 more for each card sent home in a row, up to 50', () => {
    let run = position({ tableau: cols([upTo(S, 7).reverse()]) });
    const scores = Array.from({ length: 7 }, () => (run = go(run, mv('t0', 'f0'))).deal.game.score);
    expect(scores).toEqual([10, 30, 60, 100, 150, 200, 250]);
  });
  it('ends the streak on a draw', () => {
    const run = go(aces(), mv('t0', 'f0'), mv('t0', 'f0'), DRAW, mv('t1', 'f1'));
    expect(run.deal.game.score).toBe(10 + 20 + 10);
  });
  it('pays 5 for turning over a face-down card', () => {
    expect(go(position({ tableau: cols([[card(C, 4), card(S, 1)], 1]) }), mv('t0', 'f0')).deal.game.score).toBe(15);
  });
  it('pays nothing for sending the same card home twice', () => {
    const run = position({ foundations: [[], [card(H, 1)], [], []], tableau: cols([[card(S, 3)]], [[card(H, 2)]]) });
    const there = go(run, mv('t1', 'f1'));
    const again = go(there, mv('f1', 't0'), mv('t0', 'f1'));
    expect(again.deal.game.score).toBe(there.deal.game.score);
    expect(again.deal.streak).toBe(there.deal.streak);
  });
  it('spends a draw per draw, stops at none, and turns the stock over free', () => {
    let run = position({ stock: [card(C, 9), card(C, 10)] }, { draws: 2 });
    run = go(run, DRAW, DRAW, DRAW);
    expect(run.deal).toMatchObject({ draws: 0 });
    expect(run.deal.game.stock).toHaveLength(2);
    expect(problem(run, DRAW)).toMatch(/no draws left/);
    expect(isDry(run)).toBe(true);
  });
  it('marks draws and turned cards as not to be undone, and nothing else', () => {
    const run = aces();
    expect(step(run, DRAW)!.revealed).toBe(true);
    expect(step(run, mv('t0', 'f0'))!.revealed).toBe(false);
    expect(step(position({ tableau: cols([[card(C, 4), card(S, 1)], 1]) }), mv('t0', 'f0'))!.revealed).toBe(true);
  });
  it('never changes the run it was given', () => {
    const run = startRun(4);
    const before = structuredClone(run);
    step(run, DRAW);
    suggest(run);
    expect(run).toEqual(before);
  });
});

describe('relics', () => {
  it('Open Door lets anything into an empty column', () => {
    const at = (relics: RelicId[]) => problem(position({ tableau: cols([[card(S, 9), card(H, 5)], 1]) }, { relics }), mv('t0', 't3'));
    expect(at([])).toMatch(/Only a king/);
    expect(at(['openDoor'])).toBeNull();
  });
  it('painted suits go on either colour, and take either colour', () => {
    const run = (relics: RelicId[]) => position({ tableau: cols([[card(H, 7)]], [[card(D, 8)]], [[card(D, 6)]], [[card(S, 7)]], [[card(C, 8)]]) }, { relics });
    expect(problem(run([]), mv('t0', 't1'))).not.toBeNull();
    expect(problem(run(['paintedHearts']), mv('t0', 't1'))).toBeNull();
    expect(problem(run(['paintedHearts']), mv('t2', 't0'))).toBeNull();
    expect(problem(run(['paintedHearts']), mv('t3', 't4'))).not.toBeNull();
    expect(problem(run(['paintedSpades']), mv('t3', 't4'))).toBeNull();
  });
  it('Missing Step lets red cards skip one rank', () => {
    const run = position({ tableau: cols([[card(H, 6)]], [[card(S, 8)]], [[card(S, 9)]], [[card(C, 6)]], [[card(D, 8)]]) }, { relics: ['missingStep'] });
    expect(problem(run, mv('t0', 't1'))).toBeNull();
    expect(problem(run, mv('t0', 't2'))).not.toBeNull();
    expect(problem(run, mv('t3', 't4'))).not.toBeNull();
  });
  it('Handful draws three, and pays back once for turning the stock over', () => {
    const run = choose(ready(['handful']), 'handful', null)!;
    expect(run.deal.game.draw).toBe(3);
    const after = go(run, ...Array<Move>(9).fill(DRAW));
    expect(after.deal.draws).toBe(run.deal.draws - 8 + 8);
    expect(go(after, ...Array<Move>(9).fill(DRAW)).deal.draws).toBe(after.deal.draws - 8);
  });
  it('Sleight of Hand reaches the second waste card, and only that one moves', () => {
    const game = { waste: [card(C, 9), card(S, 1), card(D, 9)] };
    expect(liftable(position(game), 'w')).toBe(1);
    const run = go(position(game, { relics: ['sleight'] }), mv('w', 'f0', 2));
    expect(run.deal.game.waste).toEqual([card(C, 9), card(D, 9)]);
    expect(run.deal.game.foundations[0]).toEqual([card(S, 1)]);
  });
  it('Free Refill makes one draw free, even with none left', () => {
    const run = go(position({ stock: [1, 2], tableau: cols([[card(H, 1)]]) }, { relics: ['freeRefill'], draws: 0 }), mv('t0', 'f1'));
    expect(isDry(run)).toBe(false);
    const after = go(run, DRAW);
    expect(after.deal.draws).toBe(0);
    expect(problem(after, DRAW)).not.toBeNull();
  });
  it('Long Breath lowers the streak by one', () => {
    const run = go(position({ stock: [card(C, 9)], tableau: cols([upTo(S, 3).reverse()]) }, { relics: ['longBreath'] }), mv('t0', 'f0'), mv('t0', 'f0'));
    expect(streakLevel(run)).toBe(3);
    expect(streakLevel(go(run, DRAW))).toBe(2);
  });
  it('High Wire runs from ×2 to ×10', () => {
    let run = position({ tableau: cols([upTo(S, 13).reverse()]) }, { relics: ['highWire'] });
    expect(streakLevel(run)).toBe(2);
    for (let i = 0; i < 12; i++) run = go(run, mv('t0', 'f0'));
    expect(streakLevel(run)).toBe(10);
  });
  it('Dominoes counts turned cards towards the streak', () => {
    const run = position({ tableau: cols([[card(D, 9), card(H, 7)], 1], [[card(S, 8)]]) }, { relics: ['dominoes'] });
    expect(streakLevel(go(run, mv('t0', 't1')))).toBe(2);
  });
  it('Favourite doubles the first suit sent home', () => {
    const run = go(position({ tableau: cols([[card(H, 1)]], [[card(S, 1)]]) }, { relics: ['favourite'] }), mv('t0', 'f1'), mv('t1', 'f0'));
    expect(run.deal.game.score).toBe(20 + 20);
  });
  it('Quartet pays when a rank is complete', () => {
    const aces = position({ tableau: cols([[S]], [[H]], [[C]], [[D]]) }, { relics: ['quartet'] });
    const run = go(aces, mv('t0', 'f0'), mv('t1', 'f1'), mv('t2', 'f2'), mv('t3', 'f3'));
    expect(run.deal).toMatchObject({ draws: 12 });
    expect(run.deal.game.score).toBe(100 + 50);
  });
  it('Clean Sweep pays once for each column', () => {
    const run = position({ tableau: cols([[card(H, 13)]]) }, { relics: ['cleanSweep'] });
    const once = go(run, mv('t0', 't1'));
    expect(once.deal.draws).toBe(12);
    expect(go(once, mv('t1', 't0'), mv('t0', 't1'), mv('t1', 't0')).deal.draws).toBe(14);
  });
  it('Head Start sends one ace home, for no points, whatever the deal', () => {
    for (let seed = 0; seed < 300; seed++) {
      const { game, scored } = choose({ ...ready(['headStart']), seed }, 'headStart', null)!.deal;
      expect(game.foundations.flat()).toEqual(scored);
      expect(scored).toHaveLength(1);
      expect(game.score).toBe(0);
      expect(isValidGame(game)).toBe(true);
    }
  });
  it('Black Cat pays for cursed cards only', () => {
    const run = position({ tableau: cols([[S]], [[H]]) }, { relics: ['blackCat'], curses: [[S, 'jealous']] });
    expect(go(run, mv('t0', 'f0')).deal.draws).toBe(12);
    expect(go(run, mv('t1', 'f1')).deal.draws).toBe(10);
  });
  it('Rainy Day carries up to 10 draws over, and through a redeal', () => {
    const base = terms(startRun(1), 2).draws;
    const next = (draws: number) => choose({ ...ready(['rainyDay']), deal: { ...startRun(1).deal, draws } }, 'rainyDay', null)!;
    expect(next(4).deal.draws).toBe(base + 4);
    expect(next(25).deal.draws).toBe(base + 10);
    expect(redeal(next(4))!.deal.draws).toBe(base + 4);
  });
});

describe('curses', () => {
  it('Leaden cards move alone, for triple points', () => {
    const run = position({ tableau: cols([[card(S, 9), card(H, 8)]], [[card(D, 10)]]) }, { curses: [[card(S, 9), 'leaden']] });
    expect(problem(run, mv('t0', 't1', 2))).toMatch(/9 of spades is Leaden/);
    expect(go(position({ tableau: cols([[S]]) }, { curses: [[S, 'leaden']] }), mv('t0', 'f0')).deal.game.score).toBe(30);
  });
  it('Thorny cards take nothing on top, for triple points', () => {
    const run = position({ tableau: cols([[card(S, 9)]], [[card(H, 8)]]) }, { curses: [[card(S, 9), 'thorny']] });
    expect(problem(run, mv('t1', 't0'))).toMatch(/9 of spades is Thorny/);
    expect(go(position({ tableau: cols([[S]]) }, { curses: [[S, 'thorny']] }), mv('t0', 'f0')).deal.game.score).toBe(30);
  });
  it('Thirsty cards cost 2 draws once, never more than you have, and give 6 back', () => {
    const run = position({ stock: [S] }, { curses: [[S, 'thirsty']] });
    const drawn = go(run, DRAW);
    expect(drawn.deal.draws).toBe(10 - 1 - 2);
    expect(go(drawn, DRAW, DRAW).deal.draws).toBe(7 - 1);
    expect(go(drawn, mv('w', 'f0')).deal.draws).toBe(13);
    expect(go({ ...run, deal: { ...run.deal, draws: 2 } }, DRAW).deal.draws).toBe(0);
  });
  it('Jealous cards end the streak for 60 extra', () => {
    const run = go(position({ tableau: cols([[S]], [[H]]) }, { curses: [[H, 'jealous']] }), mv('t0', 'f0'), mv('t1', 'f1'));
    expect(run.deal.game.score).toBe(10 + 20 + 60);
    expect(streakLevel(run)).toBe(1);
  });
  it('Haunted cards hold the streak at ×2 until they go home or face down', () => {
    const game = { tableau: cols([upTo(S, 4).reverse()], [[card(C, 9), card(H, 1)]]) };
    const run = go(position(game, { curses: [[H, 'haunted']] }), mv('t0', 'f0'), mv('t0', 'f0'), mv('t0', 'f0'));
    expect(streakLevel(run)).toBe(2);
    const home = go(run, mv('t1', 'f1'));
    expect(home.deal.game.score).toBe(10 + 20 + 20 + 40 + 60); // it has left by the time it scores
    expect(streakLevel(home)).toBe(5);
    const hidden = position({ tableau: cols([[H, S], 1]) }, { curses: [[H, 'haunted']], streak: 3 });
    expect(streakLevel(hidden)).toBe(4);
  });
});

describe('bosses', () => {
  const king = { tableau: cols([[card(C, 4), card(H, 13)], 1]) };
  it('the Miser allows one trip through the stock', () => {
    const run = go(position({ stock: [5] }, boss('miser')), DRAW);
    expect(problem(run, DRAW)).toMatch(/Miser/);
    expect(isDry(run)).toBe(true);
  });
  it('the Gatekeeper shuts empty columns, even to kings with the Open Door', () => {
    expect(problem(position(king), mv('t0', 't1'))).toBeNull();
    expect(problem(position(king, { ...boss('gatekeeper'), relics: ['openDoor'] }), mv('t0', 't1'))).toMatch(/Gatekeeper/);
  });
  it('the Dyer wants matching colours', () => {
    const run = position({ tableau: cols([[card(H, 7)]], [[card(D, 8)]], [[card(S, 8)]]) }, boss('dyer'));
    expect(problem(run, mv('t0', 't1'))).toBeNull();
    expect(problem(run, mv('t0', 't2'))).not.toBeNull();
  });
  it('the Heckler holds the streak at ×2', () => {
    expect(streakLevel(position({}, { ...boss('heckler'), streak: 4, relics: ['highWire'] }))).toBe(2);
  });
  it('the Tollkeeper charges for moves between columns only', () => {
    const run = position({ waste: [card(D, 7)], tableau: cols([[card(H, 7)]], [[card(S, 8)]], [[card(C, 8)]], [[S]]) }, { ...boss('tollkeeper'), draws: 1 });
    expect(go(run, mv('t3', 'f0'), mv('w', 't2')).deal.draws).toBe(1);
    const paid = go(run, mv('t0', 't1'));
    expect(paid.deal.draws).toBe(0);
    expect(problem(paid, mv('t1', 't2'))).toMatch(/Tollkeeper/);
  });
  it('the Jailer holds one suit until 8 other cards are home', () => {
    const run = position({ waste: [H], foundations: [upTo(S, 7), [], [], []], tableau: cols([[C]]) }, { ...boss('jailer'), jailed: 1 });
    expect(problem(run, mv('w', 'f1'))).toMatch(/Jailer is holding the hearts/);
    const freed = go(run, mv('t0', 'f2'));
    expect(isJailed(freed, 1)).toBe(false);
    expect(problem(freed, mv('w', 'f1'))).toBeNull();
  });
});

/** A run that has just passed deal 1, about to be offered these relics. */
function ready(relics: RelicId[], extra: Partial<Run> = {}): Run {
  return { ...startRun(1), phase: 'reward', offer: { relics, curses: [] }, ...extra };
}

describe('between deals', () => {
  const nearly = (number: number): Run => {
    const run = position({ tableau: cols([[S]], [[H, D]]) }, { target: 10, draws: 4 });
    return { ...run, number, deal: { ...run.deal, boss: number % 3 ? null : run.bosses[number / 3 - 1] === 'jailer' ? 'miser' : run.bosses[number / 3 - 1] } };
  };
  it('passes the moment the target is reached, and banks spare draws', () => {
    const run = go(nearly(1), mv('t0', 'f0'));
    expect(run).toMatchObject({ phase: 'reward', points: 10 + 40 });
    expect(problem(run, DRAW)).toBe('This deal is over');
    expect(run.offer!.relics).toHaveLength(3);
    expect(run.offer!.curses).toHaveLength(2);
  });
  it('passes when the board is cleared, whatever the target', () => {
    const run = position({ foundations: [upTo(S, 12), upTo(H, 13), upTo(C, 13), upTo(D, 13)], tableau: cols([[card(S, 13)]]) });
    expect(go(run, mv('t0', 'f0')).phase).toBe('reward');
  });
  it('needs a relic and a curse, and gives a new deal', () => {
    const run = go(nearly(1), mv('t0', 'f0'));
    const [relic] = run.offer!.relics;
    expect(choose(run, relic, null)).toBeNull();
    expect(choose(run, RELIC_IDS.find((r) => !run.offer!.relics.includes(r))!, 0)).toBeNull();
    const next = choose(run, relic, 1)!;
    expect(next).toMatchObject({ number: 2, phase: 'deal', relics: [relic], curses: [run.offer!.curses[1]], redeals: 1 });
    expect(isValidGame(next.deal.game)).toBe(true);
  });
  it('gives a redeal for a boss, and no curse', () => {
    const run = go(nearly(3), mv('t0', 'f0'));
    expect(run.offer!.curses).toEqual([]);
    expect(choose(run, run.offer!.relics[0], null)).toMatchObject({ number: 4, redeals: 2, curses: [] });
  });
  it('is won at the last deal', () => {
    expect(go(nearly(DEALS), mv('t0', 'f0'))).toMatchObject({ phase: 'won', offer: null });
  });
  it('is lost by giving up, keeping the points scored', () => {
    const run = position({ score: 35 });
    expect(giveUp({ ...run, points: 100 })).toMatchObject({ phase: 'lost', points: 135 });
  });
  it('redeals the same deal number with other cards, while any are left', () => {
    const run = startRun(2);
    const again = redeal(run)!;
    expect(again).toMatchObject({ number: 1, redeals: 0 });
    expect(again.deal.game.seed).not.toBe(run.deal.game.seed);
    expect(redeal(again)).toBeNull();
  });
  it('only offers relics you lack, and curses on two different clean cards', () => {
    for (let seed = 0; seed < 200; seed++) {
      let run: Run = { ...startRun(seed), relics: RELIC_IDS.slice(0, 7), curses: [{ card: seed % 52, curse: 'jealous' }] };
      run = go({ ...nearly(1), seed, relics: run.relics, curses: run.curses }, mv('t0', 'f0'));
      const { relics, curses } = run.offer!;
      expect(new Set([...relics, ...run.relics]).size).toBe(10);
      expect(new Set([seed % 52, curses[0].card, curses[1].card]).size).toBe(3);
      expect(curses[0].curse).not.toBe(curses[1].curse);
    }
  });
});

describe('finishing', () => {
  it('is offered only when nothing is hidden or left to draw, and always completes', () => {
    const run = position({ tableau: cols([upTo(S, 13).reverse()], [upTo(H, 13).reverse()], [upTo(C, 13).reverse()], [upTo(D, 13).reverse()]) });
    expect(canFinish(run)).toBe(true);
    let r = run;
    for (let m = suggest(r); m && r.phase === 'deal'; m = suggest(r)) r = go(r, m);
    expect(isWon(r.deal.game)).toBe(true);
    expect(canFinish(startRun(1))).toBe(false);
  });
});

it('plays 400 runs without breaking a rule, and wins some but not most', () => {
  const relics = new Set<string>();
  const bosses = new Set<string | null>();
  let won = 0;
  for (let seed = 0; seed < 400; seed++) {
    const result = playRun(seed, 'simple');
    if (result.won) won++;
    result.relics.forEach((r) => relics.add(r));
    result.deals.forEach((d) => bosses.add(d.boss));
  }
  expect(relics.size).toBe(RELIC_IDS.length);
  expect(bosses.size).toBe(BOSS_IDS.length + 1);
  // The simple player picks relics at random and never plans ahead. See npm run simulate.
  expect(won / 400).toBeGreaterThan(0.04);
  expect(won / 400).toBeLessThan(0.3);
}, 30_000);

it('survives saving at every move, with every relic and curse', () => {
  for (let seed = 0; seed < 40; seed++) {
    let run = startRun(seed, seed % 2 ? '2026-12-30' : null);
    for (let moves = 0; moves < 1500 && run.phase !== 'won' && run.phase !== 'lost'; moves++) {
      const copy = JSON.parse(JSON.stringify(run));
      expect(isValidRun(copy)).toBe(true);
      expect(copy).toEqual(run);
      if (run.phase === 'reward') {
        run = choose(run, run.offer!.relics[seed % 3], run.offer!.curses.length ? seed % 2 : null)!;
        continue;
      }
      const m = suggest(run, true);
      run = m ? go(run, m) : (redeal(run) ?? giveUp(run));
      if (!isValidGame(run.deal.game)) throw new Error(`invalid state on seed ${seed}`);
    }
  }
});

it('rejects damaged saves', () => {
  const run = startRun(1);
  const bad: unknown[] = [
    null, 'x', {}, { ...run, version: 2 }, { ...run, number: 10 }, { ...run, relics: ['nonsense'] }, { ...run, phase: 'reward' },
    { ...run, relics: ['handful', 'handful'] }, { ...run, curses: [{ card: 60, curse: 'thorny' }] }, { ...run, day: 'yesterday' },
    { ...run, deal: { ...run.deal, draws: -1 } }, { ...run, deal: { ...run.deal, game: { ...run.deal.game, stock: [] } } },
  ];
  for (const x of bad) expect(isValidRun(x)).toBe(false);
  expect(CURSE_IDS.length).toBeGreaterThan(0);
});

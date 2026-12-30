// Automatic players for the roguelike, used by the simulation and the tests.
//
// simple   plays the first useful move it sees, draws when there isn't one, and picks relics and curses at random.
// careful  never sees hidden cards. For every choice it imagines several ways they might lie, lets the simple
//          player finish each one, and leaves the simple player's move only for one that passes clearly more often.
//          It picks relics and curses the same way, on imaginary next deals.
import { rng, type Card, type Move, type Pile } from '../src/engine';
import {
  choose, giveUp, homeMove, liftable, problem, redeal, startRun, step, suggest, type Run,
} from '../src/run';
import type { RelicId } from '../src/run-content';

export type Player = 'simple' | 'careful';
export interface Result {
  won: boolean;
  reached: number;
  points: number;
  relics: string[];
  redealsUsed: number;
  deals: { number: number; boss: string | null; passed: boolean; score: number; target: number; left: number; moves: number }[];
}

const COLUMNS: Pile[] = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const known = new Set<Card>(); // cards the careful player has seen in this deal

function rollOut(run: Run): Run {
  let r = run;
  for (let m = suggest(r, true); m && r.phase === 'deal'; m = suggest(r, true)) r = step(r, m)!.run;
  return r;
}
const worth = (r: Run) => (r.phase === 'reward' || r.phase === 'won' ? 1 + r.deal.draws / 1000 : Math.min(0.5, (r.deal.game.score / r.deal.target) * 0.3));

/** The same position with every card the player hasn't seen shuffled. */
function imagine(run: Run, random: () => number): Run {
  const g = structuredClone(run.deal.game);
  const spots: [Card[], number][] = [];
  g.stock.forEach((c, i) => known.has(c) || spots.push([g.stock, i]));
  g.tableau.forEach((col) => col.cards.slice(0, col.down).forEach((c, i) => known.has(c) || spots.push([col.cards, i])));
  for (let i = spots.length - 1; i > 0; i--) {
    const [a, x] = spots[i];
    const [b, y] = spots[Math.floor(random() * (i + 1))];
    [a[x], b[y]] = [b[y], a[x]];
  }
  return { ...run, deal: { ...run.deal, game: g } };
}

function options(run: Run): Move[] {
  const out: Move[] = [];
  const g = run.deal.game;
  if (problem(run, { type: 'draw' }) === null && g.stock.length + run.deal.draws > 0) out.push({ type: 'draw' });
  for (const from of [...COLUMNS, 'w'] as Pile[]) {
    for (let count = 1; count <= liftable(run, from); count++) {
      const home = homeMove(run, from, count);
      if (home && (from === 'w' || count === 1)) out.push(home);
      for (const to of COLUMNS) {
        const m: Move = { type: 'move', from, to, count };
        if (problem(run, m) !== null) continue;
        // Swapping one whole column for another empty one changes nothing.
        if (from !== 'w' && count === g.tableau[Number(from[1])].cards.length && g.tableau[Number(to[1])].cards.length === 0) continue;
        out.push(m);
      }
    }
  }
  return out;
}

const picture = (r: Run) => JSON.stringify([r.deal.game.stock.length, r.deal.game.waste, r.deal.game.tableau, r.deal.draws]);

export function playDeal(start: Run, player: Player, random: () => number): Run {
  let run = start;
  if (player === 'simple') return rollOut(run);
  known.clear();
  const see = () => {
    run.deal.game.waste.forEach((c) => known.add(c));
    run.deal.game.tableau.forEach((col) => col.cards.slice(col.down).forEach((c) => known.add(c)));
  };
  see();
  const seen = new Set<string>();
  const WORLDS = 16;
  for (let usual = suggest(run, true); run.phase === 'deal'; usual = suggest(run, true)) {
    seen.add(picture(run));
    const tries = options(run).map((m) => ({ m, next: step(run, m)!.run, total: 0 })).filter((x) => !seen.has(picture(x.next)));
    // Without a usual move there are no draws left. Look for a way out, but don't shuffle cards about for ever.
    if (tries.length === 0 || (!usual && run.deal.game.moves > 200)) break;
    if (tries.length > 1 || !usual) {
      for (let k = 0; k < WORLDS; k++) {
        const world = imagine(run, random);
        for (const t of tries) t.total += worth(rollOut(step(world, t.m)!.run));
      }
    }
    const best = tries.reduce((a, b) => (b.total > a.total ? b : a));
    const plain = tries.find((t) => JSON.stringify(t.m) === JSON.stringify(usual));
    if (!usual && best.total < 1) break;
    run = (plain && best.total < plain.total + WORLDS * 0.07 ? plain : best).next;
    see();
  }
  return run;
}

export function playRun(seed: number, player: Player): Result {
  const random = rng(seed ^ 0x5eed);
  let run = startRun(seed);
  let redealsUsed = 0;
  const deals: Result['deals'] = [];
  while (run.phase === 'deal') {
    run = playDeal(run, player, random);
    const { boss, target, game, draws } = run.deal;
    deals.push({ number: run.number, boss, passed: run.phase !== 'deal', score: game.score, target, left: draws, moves: game.moves });
    if (run.phase === 'deal') {
      if (run.redeals > 0) redealsUsed++;
      run = redeal(run) ?? giveUp(run);
    } else if (run.phase === 'reward') {
      run = pick(run, player, random);
    }
  }
  return { won: run.phase === 'won', reached: run.number, points: run.points, relics: run.relics, redealsUsed, deals };
}

function pick(run: Run, player: Player, random: () => number): Run {
  const { relics, curses } = run.offer!;
  const picks: (number | null)[] = curses.length ? curses.map((_, i) => i) : [null];
  const choices: { r: RelicId; i: number | null }[] = relics.flatMap((r) => picks.map((i) => ({ r, i })));
  if (player === 'simple') {
    const c = choices[Math.floor(random() * choices.length)];
    return choose(run, c.r, c.i)!;
  }
  const scored = choices.map((c) => {
    let total = 0;
    // A different seed gives a different next deal, with the same relics, curses and boss.
    for (let k = 0; k < 60; k++) total += worth(rollOut(choose({ ...run, seed: k * 7919 + 1 }, c.r, c.i)!));
    return { c, total };
  });
  const best = scored.reduce((a, b) => (b.total > a.total ? b : a)).c;
  return choose(run, best.r, best.i)!;
}

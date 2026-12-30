// Plays whole roguelike runs automatically, to check that they are neither trivial nor hopeless.
//
//   npm run simulate                      500 runs by the simple player
//   npm run simulate -- careful 40        40 runs by the careful player (slow: up to a minute a run)
//   npm run simulate -- careful 40 1000   the same, starting from seed 1000
//
// The players are described in players.ts.
import { DEALS } from '../src/run';
import { playRun, type Result } from './players';

function report(results: Result[]) {
  const n = results.length;
  const pct = (x: number, of: number) => (of ? `${Math.round((100 * x) / of)}%` : '-').padStart(5);
  const mid = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
  const deals = results.flatMap((r) => r.deals);
  console.log(`\n${n} runs: won ${results.filter((r) => r.won).length} (${pct(results.filter((r) => r.won).length, n).trim()})`);
  console.log(`median points ${mid(results.map((r) => r.points))}, redeals used per run ${(results.reduce((a, r) => a + r.redealsUsed, 0) / n).toFixed(1)}`);
  console.log('\ndeal  reached  passed  target  draws left  moves');
  for (let d = 1; d <= DEALS; d++) {
    const here = deals.filter((x) => x.number === d);
    const won = here.filter((x) => x.passed);
    console.log(
      `${String(d).padStart(4)} ${pct(results.filter((r) => r.reached >= d).length, n)}   ${pct(won.length, here.length)}   ${String(mid(here.map((x) => x.target))).padStart(5)}` +
      `  ${String(mid(won.map((x) => x.left))).padStart(10)}  ${String(mid(here.map((x) => x.moves))).padStart(5)}`,
    );
  }
  console.log('\nboss         met  passed');
  for (const boss of [...new Set(deals.map((x) => x.boss))].filter((b) => b !== null).sort()) {
    const here = deals.filter((x) => x.boss === boss);
    console.log(`${boss.padEnd(11)} ${String(here.length).padStart(4)}   ${pct(here.filter((x) => x.passed).length, here.length)}`);
  }
}

const [player = 'simple', runs = player === 'careful' ? '20' : '500', from = '0', format = 'table'] = process.argv.slice(2);
if (player !== 'simple' && player !== 'careful') throw new Error(`Unknown player "${player}": use simple or careful`);
const results = Array.from({ length: Number(runs) }, (_, i) => playRun(Number(from) + i, player));
if (format === 'json') console.log(JSON.stringify(results));
else report(results);

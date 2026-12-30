import { expect, test, type Page } from '@playwright/test';
import { deal } from '../src/engine';
import { choose, daySeed, startRun, type Run } from '../src/run';
import type { BossId, RelicId } from '../src/run-content';

const load = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`freesolitaire.${k}`) ?? 'null'), key);
const run = async (page: Page, kind = 'free') => (await load(page, `run.${kind}`)).run as Run;
const card = (page: Page, id: number) => page.locator(`[data-card="${id}"]`);
const message = (page: Page) => page.locator('#message');

/** Opens the app as if it had been closed in the middle of this run. */
async function open(page: Page, saved: Run) {
  await page.addInitScript((r) => {
    if (localStorage.getItem('freesolitaire.mode')) return;
    localStorage.setItem('freesolitaire.mode', '"free"');
    localStorage.setItem('freesolitaire.run.free', JSON.stringify({ run: r, history: [] }));
  }, saved);
  await page.goto('/');
}
async function drag(page: Page, from: number, to: string) {
  await page.waitForTimeout(300); // let the cards settle
  const a = (await card(page, from).boundingBox())!;
  const b = (await page.locator(to).boundingBox())!;
  await page.mouse.move(a.x + 10, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 12, b.y + 14, { steps: 6 });
  await page.mouse.up();
}

/** One suit in each of the first four columns, so any ace can go home. */
const suits = (): Run['deal']['game']['tableau'] =>
  Array.from({ length: 7 }, (_, i) => ({ cards: i < 4 ? Array.from({ length: 13 }, (_, r) => i * 13 + 12 - r) : [], down: 0 }));
function easy(change: Partial<Run> = {}, dealt: Partial<Run['deal']> = {}): Run {
  const r = startRun(5);
  return { ...r, ...change, deal: { ...r.deal, ...dealt, game: { ...r.deal.game, stock: [], tableau: suits(), ...dealt.game } } };
}
function atBoss(boss: BossId, relics: RelicId[] = [], dealt: Partial<Run['deal']> = {}): Run {
  const others = (['miser', 'dyer', 'heckler'] as BossId[]).filter((b) => b !== boss);
  return easy({ number: 3, bosses: [boss, others[0], others[1]], relics }, { boss, ...dealt });
}

let problems: string[];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:4173|data:|blob:)/.test(r.url())) problems.push(`outside request: ${r.url()}`);
  });
});
test.afterEach(() => expect(problems).toEqual([]));

test('a run and the Klondike game are kept apart', async ({ page }) => {
  const g = deal(42, 3);
  await page.addInitScript((game) => {
    if (!localStorage.getItem('freesolitaire.game')) {
      localStorage.setItem('freesolitaire.game', JSON.stringify({ game, history: [], elapsed: 60, counted: false }));
    }
  }, g);
  await page.goto('/');
  await card(page, g.stock[23]).click();
  await page.locator('#mode').click();
  await page.getByRole('button', { name: 'New run' }).click();
  await expect(page.locator('#run-boss')).toContainText('Deal 1 of 9');
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await expect(page.locator('#run-draws')).toHaveText('28');

  await page.locator('#mode').click();
  await page.getByRole('button', { name: 'Back to Klondike' }).click();
  await expect(page.locator('#moves')).toHaveText('1');
  await expect(page.locator('#run-bar')).toBeHidden();
  expect((await load(page, 'game')).game).toMatchObject({ seed: 42, draw: 3, moves: 1 });
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#moves')).toHaveText('0');
  await page.reload();
  await expect(page.locator('#run-bar')).toBeHidden();
  expect(await load(page, 'stats')).toMatchObject({ played: 1, won: 0 });

  await page.locator('#mode').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('#run-draws')).toHaveText('28');
});

test('passing a deal gives a relic and a curse, then deals again', async ({ page }) => {
  await open(page, easy({}, { target: 30 }));
  await card(page, 0).dblclick();
  await expect(page.locator('#run-score')).toHaveText('10 / 30');
  await expect(page.locator('#run-streak')).toHaveText('×2');
  await drag(page, 13, '.slot[data-pile="f1"]');
  await expect(page.locator('#reward-title')).toHaveText('Deal 1 passed');
  const { relics, curses } = (await run(page)).offer!;
  const take = page.locator('#take');
  await expect(take).toHaveText('Choose a relic and a curse');
  await expect(take).toBeDisabled();
  await page.locator('#relic-picks .pick').nth(2).click();
  await expect(take).toHaveText('Choose a curse');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await expect(take).toBeVisible(); // there's nothing to go back to
  await page.reload(); // closing the app here loses nothing but the ticks
  await page.locator('#relic-picks .pick').nth(2).click();
  await page.locator('#curse-picks .pick').nth(1).click();
  await take.click();
  await expect(page.locator('#reward-dialog')).toBeHidden();
  await expect(page.locator('#run-boss')).toContainText('Deal 2 of 9');
  expect(await run(page)).toMatchObject({ number: 2, phase: 'deal', relics: [relics[2]], curses: [curses[1]] });
  await expect(card(page, curses[1].card)).toHaveClass(/cursed/);
  await expect(page.locator('#run-relics button')).toHaveCount(1);
});

test('undo stops at a draw', async ({ page }) => {
  const r = easy();
  r.deal.game.stock = [26];
  r.deal.game.tableau[2].cards.pop();
  await open(page, r);
  const undo = page.getByRole('button', { name: 'Undo' });
  await card(page, 0).dblclick();
  await undo.click();
  await expect(page.locator('#run-score')).toHaveText('0 / 100');
  await expect(undo).toBeDisabled();
  await card(page, 0).dblclick();
  await card(page, 26).click();
  await expect(page.locator('#run-draws')).toHaveText('29');
  await expect(undo).toBeDisabled();
});

test('a boss is announced, and says why a move is refused', async ({ page }) => {
  await open(page, atBoss('gatekeeper'));
  await expect(page.locator('#run-boss')).toContainText('Deal 3 of 9. The Gatekeeper: Nothing can move to an empty column.');
  const r = await run(page);
  expect(r.deal.game.tableau[0].cards[0]).toBe(12);
  await drag(page, 12, '.slot[data-pile="t5"]');
  await expect(message(page)).toHaveText('The Gatekeeper won’t let anything into an empty column');
  expect((await run(page)).deal.game.moves).toBe(0);
});

test('beating a boss earns a redeal instead of a curse', async ({ page }) => {
  await open(page, atBoss('miser', [], { target: 10 }));
  await card(page, 0).dblclick();
  await expect(page.locator('#reward-title')).toHaveText('You beat the Miser');
  await expect(page.locator('#curse-field')).toBeHidden();
  await page.locator('#relic-picks .pick').first().click();
  await page.locator('#take').click();
  await expect(page.locator('#redeal')).toHaveText('Redeal (2)');
});

test('running dry offers a redeal, and then ends the run and records it', async ({ page }) => {
  // One draw left, which turns over the 9 of spades, and nothing for it to go on.
  const tableau = [12, 25, 38, 51, 23, 36, 49].map((id) => ({ cards: [id], down: 0 }));
  const rest = Array.from({ length: 52 }, (_, id) => id).filter((id) => id !== 8 && !tableau.some((t) => t.cards[0] === id));
  const stuck = easy({ number: 2, points: 400 }, { draws: 1, target: 170 });
  Object.assign(stuck.deal.game, { stock: [...rest, 8], tableau });
  await open(page, stuck);
  await page.keyboard.press('d');
  await expect(page.locator('#deal-title')).toHaveText('No draws left');
  await page.keyboard.press('Enter'); // a stray key must not end the run
  await expect(page.locator('#deal-dialog')).toBeHidden();
  await expect(page.locator('#over-dialog')).toBeHidden();
  await page.keyboard.press('d');
  await expect(message(page)).toHaveText('You have no draws left');
  await page.getByRole('button', { name: 'End deal' }).click();
  await page.locator('#deal-redeal').click();
  await expect(page.locator('#redeal')).toHaveText('Redeal (0)');
  expect(await run(page)).toMatchObject({ number: 2, attempt: 1, redeals: 0, phase: 'deal' });

  await page.locator('#run-boss').click();
  await page.getByRole('button', { name: 'Give up this run' }).click();
  await page.getByRole('button', { name: 'End the run' }).click();
  await expect(page.locator('#over-title')).toHaveText('Run over');
  await expect(page.locator('#over-text')).toContainText('You passed 1 deal and scored 400 points.');
  expect(await load(page, 'run.records')).toMatchObject({ finished: 1, won: 0, passed: 1, points: 400 });
  // It's over: reopening the app must not bring it back or count it again.
  await page.reload();
  await expect(page.locator('#run-bar')).toBeHidden();
  expect(await load(page, 'run.records')).toMatchObject({ finished: 1 });
  expect(await load(page, 'stats')).toBeNull();
  await page.locator('#mode').click();
  await expect(page.getByRole('button', { name: 'New run' })).toBeVisible();
});

test('passing the ninth deal wins the run', async ({ page }) => {
  await open(page, easy({ number: 9, bosses: ['miser', 'dyer', 'heckler'] }, { boss: 'heckler', target: 10 }));
  await card(page, 0).dblclick();
  await expect(page.locator('#over-title')).toHaveText('You won the run', { timeout: 10_000 });
  expect(await load(page, 'run.records')).toMatchObject({ finished: 1, won: 1, passed: 9 });
  await page.getByRole('button', { name: 'New run' }).click();
  await expect(page.locator('#run-boss')).toContainText('Deal 1 of 9');
});

test('the daily run depends only on the date, and keeps your best', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 6, 4, 21, 30));
  await page.goto('/');
  await page.locator('#mode').click();
  await expect(page.locator('#daily-note')).toContainText('4 July');
  await page.getByRole('button', { name: 'Play today’s run' }).click();
  await expect(page.locator('#run-boss')).toContainText('Daily run, deal 1 of 9');
  expect(await run(page, 'daily')).toEqual(startRun(daySeed('2027-07-04'), '2027-07-04'));
  // The next day, yesterday's run can still be finished.
  await page.clock.setFixedTime(new Date(2027, 6, 5, 9, 0));
  await page.reload();
  await page.locator('#mode').click();
  await expect(page.locator('#daily-note')).toContainText('4 July’s run is unfinished, on deal 1 of 9. Starting today’s ends it.');
  await page.getByRole('button', { name: 'Play today’s run' }).click();
  expect((await run(page, 'daily')).day).toBe('2027-07-05');
  expect((await load(page, 'run.records')).days).toEqual({ '2027-07-04': { tries: 1, passed: 0, points: 0 } });
});

test('a whole deal can be played from the keyboard', async ({ page }) => {
  const r = easy({ relics: ['sleight'] }, { target: 30 });
  r.deal.game.tableau[0].cards.pop();
  r.deal.game.tableau[1].cards.pop();
  r.deal.game.stock = [13, 0]; // the ace of spades is drawn first, then covered
  await open(page, r);
  await page.keyboard.press('d');
  await page.keyboard.press('d');
  await page.keyboard.press('ArrowDown'); // shows the cursor on column 1
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(key); // round to the waste
  await expect(message(page)).toContainText('Waste: ace of hearts');
  await page.keyboard.press('ArrowUp');
  await expect(message(page)).toContainText('Waste: ace of spades');
  await page.keyboard.press('f');
  expect((await run(page)).deal.game.foundations[0]).toEqual([0]);
  expect((await run(page)).deal.game.waste).toEqual([13]);
  await page.keyboard.press('Enter'); // picks up what's left, and puts it home by hand
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('#reward-dialog')).toBeVisible();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(page.locator('#run-boss')).toContainText('Deal 2 of 9');
  await page.keyboard.press('i');
  await expect(page.locator('#run-dialog')).toContainText('Sleight of Hand');
});

test('works without motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, easy({ number: 9, relics: ['quartet'] }, { target: 150, boss: null }));
  for (const id of [0, 13, 26, 39]) await card(page, id).dblclick();
  await expect(page.locator('#over-title')).toHaveText('You won the run');
});

test('every relic fits and explains itself in a small window', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  let r = startRun(11);
  const relics: RelicId[] = ['openDoor', 'handful', 'sleight', 'missingStep', 'blackCat', 'rainyDay', 'quartet', 'peephole'];
  r = choose({ ...r, number: 8, phase: 'reward', relics: relics.slice(0, 7), offer: { relics: ['peephole'], curses: [] } }, 'peephole', null)!;
  await open(page, r);
  await expect(page.locator('#run-relics button')).toHaveCount(8);
  for (const chip of await page.locator('#run-relics button').all()) {
    await chip.click();
    const tip = (await page.locator('#relic-tip').boundingBox())!;
    expect(tip.x).toBeGreaterThanOrEqual(0);
    expect(tip.x + tip.width).toBeLessThanOrEqual(390);
  }
  await expect(page.locator('.peek')).toHaveCount(7); // six columns and the stock
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('a damaged run is ignored', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('freesolitaire.mode', '"free"');
    localStorage.setItem('freesolitaire.run.free', '{"run":{"version":1},"history":[]}');
    localStorage.setItem('freesolitaire.run.records', '{"finished":"lots"}');
  });
  await page.goto('/');
  await expect(page.locator('#run-bar')).toBeHidden();
  await page.locator('#mode').click();
  await expect(page.getByRole('button', { name: 'New run' })).toBeVisible();
});

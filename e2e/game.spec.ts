import { expect, test, type Page } from '@playwright/test';
import { deal, type Game } from '../src/engine';

const read = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('freesolitaire.game')!)) as Promise<{ game: Game; history: Game[] }>;

async function open(page: Page, game: Game) {
  await page.addInitScript((g) => {
    if (!localStorage.getItem('freesolitaire.game')) {
      localStorage.setItem('freesolitaire.game', JSON.stringify({ game: g, history: [], elapsed: 60, counted: false }));
    }
  }, game);
  await page.goto('/');
}

const suit = (s: number, n = 13) => Array.from({ length: n }, (_, i) => s * 13 + i);
/** One move from winning: only the king of spades is off its foundation. */
const nearlyWon = (): Game => ({
  seed: 1, draw: 1, stock: [], waste: [], score: 0, moves: 100,
  foundations: [suit(0, 12), suit(1), suit(2), suit(3)],
  tableau: Array.from({ length: 7 }, (_, i) => ({ cards: i === 0 ? [12] : [], down: 0 })),
});
const card = (page: Page, id: number) => page.locator(`[data-card="${id}"]`);
/** A card's position once every slide and shake has finished, however slow the machine. */
async function settled(page: Page, id: number) {
  // The Christmas snow never stops, so it doesn't count.
  await page.waitForFunction(() => document.getAnimations().every((a) => (a as CSSAnimation).animationName === 'snow'));
  return (await card(page, id).boundingBox())!;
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

test('draws, undoes, and survives a reload', async ({ page }) => {
  const g = deal(42, 1);
  await open(page, g);
  await card(page, g.stock[23]).click();
  expect((await read(page)).game.waste).toEqual([g.stock[23]]);
  await page.reload();
  await expect(page.locator('#moves')).toHaveText('1');
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await read(page)).game.waste).toEqual([]);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('dragging plays a legal move and puts back an illegal one', async ({ page }) => {
  const g = nearlyWon();
  g.foundations[1] = suit(1, 11);
  g.tableau[1].cards = [24]; // queen of hearts
  g.tableau[2].cards = [25]; // king of hearts
  await open(page, g);
  const drag = async (from: number, to: number) => {
    const a = await settled(page, from);
    const b = await settled(page, to);
    await page.mouse.move(a.x + 20, a.y + 20);
    await page.mouse.down();
    await page.mouse.move(b.x + 24, b.y + 44, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  await page.waitForTimeout(400); // let the cards finish dealing
  const before = await settled(page, 24);
  await drag(24, 25);
  expect(await settled(page, 24)).toEqual(before);
  await expect(card(page, 24)).not.toHaveClass(/refused/); // the shake clears itself
  await drag(24, 12);
  await expect(card(page, 24)).not.toHaveClass(/refused/);
  expect((await read(page)).game.tableau[0].cards).toEqual([12, 24]);
});

test('double-click sends a card home, wins, and records it', async ({ page }) => {
  await open(page, nearlyWon());
  await card(page, 12).dblclick();
  await expect(page.locator('#win-dialog')).toBeVisible({ timeout: 8000 });
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('freesolitaire.stats')!));
  expect(stats).toMatchObject({ played: 1, won: 1, streak: 1 });
  await page.locator('#win-new').click();
  await expect(page.locator('#win-dialog')).toBeHidden();
  await expect(page.locator('#moves')).toHaveText('0');
});

test('shakes a refused card, but not one that is put back', async ({ page }) => {
  const g = nearlyWon();
  g.foundations[1] = suit(1, 11);
  g.tableau[1].cards = [24];
  g.tableau[2].cards = [25];
  await open(page, g);
  await page.evaluate(() => {
    (window as any).shaken = [];
    document.addEventListener('animationstart', (e) => {
      if (e.animationName === 'refuse') (window as any).shaken.push((e.target as Element).closest<HTMLElement>('.card')?.dataset.card);
    });
  });
  await page.waitForTimeout(400);
  const shaken = () => page.evaluate(() => (window as any).shaken);
  const a = await settled(page, 24);
  const b = await settled(page, 25);
  const dragTo = async (x: number, y: number) => {
    await page.mouse.move(a.x + 20, a.y + 20);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(700);
  };
  await dragTo(a.x + 30, a.y + 35); // barely moved
  await dragTo(a.x + 20, 740); // empty table
  expect(await shaken()).toEqual([]);
  await dragTo(b.x + 20, b.y + 40); // red on red
  expect(await shaken()).toEqual(['24']);
  await card(page, 25).dblclick(); // its queen isn't home yet
  await page.waitForTimeout(500);
  expect(await shaken()).toEqual(['24', '25']);
});

test('Finish plays the game out', async ({ page }) => {
  const g = nearlyWon();
  g.foundations = [suit(0, 11), suit(1, 11), suit(2), suit(3)];
  g.tableau[0].cards = [12, 24];
  g.stock = [11, 25];
  await open(page, g);
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.locator('#win-dialog')).toBeVisible({ timeout: 10000 });
});

test('can be played from the keyboard', async ({ page }) => {
  await open(page, nearlyWon());
  await page.keyboard.press('ArrowDown'); // shows the cursor on column 1
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  expect((await read(page)).game.tableau[1].cards).toEqual([12]);
  await page.keyboard.press('f');
  await expect(page.locator('#win-dialog')).toBeVisible({ timeout: 8000 });
});

test('restarting a deal does not reset the clock', async ({ page }) => {
  await open(page, deal(42, 1));
  await page.locator('#options').click();
  await page.locator('#restart').click();
  await expect(page.locator('#time')).toHaveText('1:00');
});

test('the theme can be changed and is remembered', async ({ page }) => {
  await open(page, deal(42, 1));
  await page.locator('#options').click();
  await page.getByLabel('Christmas').check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'christmas');
  await page.getByLabel('Classic').check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'classic');
});

test('a damaged save starts a fresh game', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('freesolitaire.game', '{"game":{"stock":[1]}}'));
  await page.goto('/');
  await expect(page.locator('.card.up')).toHaveCount(7);
});

test('the longest possible column fits a small window', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 480 });
  const g = deal(9, 3);
  // Six face-down cards under a full king-to-ace run.
  const run = Array.from({ length: 13 }, (_, i) => (i % 2 ? 13 : 0) + 12 - i);
  const rest = suit(0, 52).filter((c) => !run.includes(c));
  g.tableau = Array.from({ length: 7 }, (_, i) => (i === 6 ? { cards: [...rest.splice(0, 6), ...run], down: 6 } : { cards: [], down: 0 }));
  g.stock = rest;
  await open(page, g);
  await page.waitForTimeout(300);
  const box = await settled(page, run[12]);
  expect(box.y + box.height).toBeLessThanOrEqual(480);
});

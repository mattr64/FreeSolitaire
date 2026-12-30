import '@fontsource-variable/rokkitt';
import './style.css';
import { cardBack, cardFront, suitIcon, type Theme } from './cards';
import {
  canFinish, cardName, cardsIn, deal, finishStep, hint, homeMove, isLegal, isValidGame, isWon, liftable,
  play, rankOf, suitOf, SUITS, type Card, type DrawCount, type Game, type Move, type Pile,
} from './engine';
import { PLAIN_NO } from './run';
import { createRoguelike, type Rules } from './run-view';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const board = $('board');
const optionsDialog = $<HTMLDialogElement>('options-dialog');
const winDialog = $<HTMLDialogElement>('win-dialog');
const TOP: Pile[] = ['s', 'w', 'f0', 'f1', 'f2', 'f3'];
const COLS: Pile[] = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];
const PILES = [...TOP, ...COLS];
const pileColumn = (p: Pile) => (p === 's' ? 0 : p === 'w' ? 1 : Number(p[1]) + (p[0] === 'f' ? 3 : 0));

// ---------- saved data ----------

interface Stats { played: number; won: number; streak: number; bestStreak: number; bestTime: number | null }
interface Save { game: Game; history: Game[]; elapsed: number; counted: boolean }

function load<T>(key: string, ok: (x: any) => boolean, fallback: T): T {
  try {
    const x = JSON.parse(localStorage.getItem(`freesolitaire.${key}`) ?? 'null');
    return ok(x) ? x : fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, value: unknown) {
  try {
    localStorage.setItem(`freesolitaire.${key}`, JSON.stringify(value));
  } catch { /* storage full or blocked: the game still plays */ }
}

/** Christmas is the default from 1 December to 5 January. */
const season = () => {
  const now = new Date();
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 5);
};
let theme = load<Theme>('theme', (x) => x === 'classic' || x === 'christmas', season() ? 'christmas' : 'classic');
document.documentElement.dataset.theme = theme;

let drawSetting = load<DrawCount>('draw', (x) => x === 1 || x === 3, 1);
const stats = load<Stats>(
  'stats',
  (x) => x && ['played', 'won', 'streak', 'bestStreak'].every((k) => Number.isInteger(x[k])) &&
    (x.bestTime === null || Number.isFinite(x.bestTime)),
  { played: 0, won: 0, streak: 0, bestStreak: 0, bestTime: null },
);

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const saved = load<Save | null>(
  'game',
  (x) => x && isValidGame(x.game) && !isWon(x.game) && Array.isArray(x.history) && x.history.every(isValidGame) &&
    Number.isFinite(x.elapsed) && typeof x.counted === 'boolean',
  null,
);
let game = saved?.game ?? deal(newSeed(), drawSetting);
let history: Game[] = saved?.history ?? [];
let elapsed = saved?.elapsed ?? 0; // seconds
let counted = saved?.counted ?? false; // has this deal been added to "played"?
let busy = false; // finishing automatically, or celebrating

const save = () => store('game', { game, history, elapsed, counted });

// ---------- which rules ----------

/** The roguelike swaps these for its own. */
const klondike: Rules = {
  isLegal: (m) => isLegal(game, m),
  why: () => PLAIN_NO,
  liftable: (p) => liftable(game, p),
  lifted: (p, count) => cardsIn(game, p).slice(-count),
  homeMove: (p) => homeMove(game, p),
  wasteFan: () => game.draw,
  isPeeked: () => false,
  note: () => '',
};
let rules = klondike;

// ---------- board elements ----------

const slots = new Map<Pile, HTMLElement>();
for (const p of PILES) {
  const el = document.createElement('div');
  el.className = 'slot';
  el.dataset.pile = p;
  if (p[0] === 'f') el.innerHTML = `<svg viewBox="-11 -11 22 22" aria-hidden="true">${suitIcon(Number(p[1]))}</svg>`;
  if (p === 's') el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.2-5.1M17.5 3v4.2h-4.2"/></svg>';
  board.append(el);
  slots.set(p, el);
}
const cardEls = Array.from({ length: 52 }, (_, id) => {
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.card = String(id);
  el.innerHTML = `<div class="flip"><div class="face">${cardFront(id)}</div><div class="face back">${cardBack(theme)}</div></div>`;
  board.append(el);
  return el;
});

function applyTheme(next: Theme, remember = true) {
  theme = next;
  if (remember) store('theme', theme); // the seasonal default isn't a choice
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'christmas' ? '#123a26' : '#5c1730');
  cardEls.forEach((el) => (el.querySelector('.back')!.innerHTML = cardBack(theme)));
}

// ---------- layout ----------

interface Spot { x: number; y: number; z: number; up: boolean; pile: Pile; index: number }
let spots: Spot[] = [];
let cardW = 100;
let pileXY = new Map<Pile, { x: number; y: number }>();
const at = (x: number, y: number) => `translate(${x}px, ${y}px)`;

function layout() {
  const W = board.clientWidth;
  const H = board.clientHeight;
  const pad = Math.max(8, Math.min(24, W * 0.02));
  cardW = Math.floor(Math.max(36, Math.min((W - 2 * pad) / 7.84, (H - 2 * pad) / 5.2, 170)));
  const pitch = cardW * 1.14;
  const left = (W - (pitch * 6 + cardW)) / 2;
  const rowTwo = pad + cardW * 1.55;
  document.documentElement.style.setProperty('--w', `${cardW}px`);

  pileXY = new Map(PILES.map((p) => [p, { x: left + pileColumn(p) * pitch, y: p[0] === 't' ? rowTwo : pad }]));
  spots = [];
  for (const p of PILES) {
    const { x, y } = pileXY.get(p)!;
    slots.get(p)!.style.transform = at(x, y);
    const cards = cardsIn(game, p);
    const down = p[0] === 't' ? game.tableau[Number(p[1])].down : 0;
    // Squeeze long columns so they always fit the window.
    const step = (i: number) => (i < down && !rules.isPeeked(cards[i]) ? 0.13 : 0.3);
    const wanted = cardW * cards.slice(0, -1).reduce((sum, _, i) => sum + step(i), 0);
    const squeeze = Math.min(1, (H - rowTwo - cardW * 1.4 - pad) / (wanted || 1));
    let offset = 0;
    cards.forEach((c, i) => {
      let dx = 0;
      if (p === 'w') dx = Math.max(0, i - Math.max(0, cards.length - rules.wasteFan())) * cardW * 0.28;
      spots[c] = { x: x + dx, y: y + offset, z: i + 1, up: p !== 's' && i >= down, pile: p, index: i };
      if (p[0] === 't') offset += cardW * step(i) * squeeze;
    });
  }
}

let settle = 0;
function render() {
  layout();
  clearTimeout(settle);
  cardEls.forEach((el, c) => {
    const s = spots[c];
    const transform = at(s.x, s.y);
    // Cards in motion travel above everything that is sitting still.
    el.style.zIndex = String(s.z + (el.style.transform !== transform ? 100 : 0));
    el.style.transform = transform;
    el.classList.toggle('up', s.up);
    el.classList.remove('drag');
  });
  settle = window.setTimeout(() => cardEls.forEach((el, c) => (el.style.zIndex = String(spots[c].z))), 220);
  $<HTMLButtonElement>('hint').disabled = busy;
  if (roguelike.active) roguelike.render(busy);
  else {
    $('score').textContent = String(game.score);
    $('moves').textContent = String(game.moves);
    $<HTMLButtonElement>('undo').disabled = busy || history.length === 0;
    $('finish').hidden = busy || !canFinish(game);
    renderTime();
  }
  renderCursor();
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const renderTime = () => ($('time').textContent = clock(elapsed));

let messageTimer = 0;
function say(text: string, ms = 3500) {
  clearTimeout(messageTimer);
  $('message').textContent = text;
  messageTimer = window.setTimeout(() => ($('message').textContent = ''), ms);
}

/** Shakes cards that can't make the move they were asked to. */
function refuse(cards: Card[], delay = 0) {
  for (const c of cards) {
    const el = cardEls[c];
    el.classList.remove('refused');
    void el.offsetWidth; // restarts the animation if it is already running
    el.style.setProperty('--refuse-delay', `${delay}ms`);
    el.classList.add('refused');
  }
}
board.addEventListener('animationend', (e) => {
  if (e.animationName === 'refuse') (e.target as Element).closest('.card')?.classList.remove('refused');
});

// ---------- playing ----------

function clearHint() {
  document.querySelectorAll('.hint').forEach((el) => el.classList.remove('hint'));
}

function act(m: Move): boolean {
  if (roguelike.active) return roguelike.act(m);
  const next = play(game, m);
  if (!next) return false;
  clearHint();
  held = null;
  drag = null; // a second finger can change the board mid-drag
  history.push(game);
  game = next;
  if (!counted) {
    counted = true;
    stats.played++;
    store('stats', stats);
  }
  if (isWon(game)) win();
  else {
    save();
    render();
  }
  return true;
}

function start(seed: number, draw: DrawCount, sameDeal = false) {
  if (!sameDeal && counted && !isWon(game)) {
    stats.streak = 0;
    store('stats', stats);
  }
  if (!sameDeal || isWon(game)) counted = false;
  stopWin();
  busy = false;
  game = deal(seed, draw);
  history = [];
  if (!sameDeal) elapsed = 0; // a restart keeps the clock, so it can't buy a faster win
  held = null;
  drag = null;
  cursor = { pile: 't0', depth: 1 };
  clearHint();
  save();
  render();
}
const newGame = () => start(newSeed(), drawSetting);

function undo() {
  if (roguelike.active) return roguelike.undo();
  if (busy || history.length === 0) return;
  game = history.pop()!;
  held = null;
  drag = null;
  clearHint();
  save();
  render();
}

function showHint() {
  if (busy) return;
  clearHint();
  const m = roguelike.active ? roguelike.hint() : canFinish(game) ? finishStep(game) : hint(game);
  if (!m && roguelike.active) return;
  if (!m) return say('No obvious moves left. Try undoing a few, or start a new game.');
  if (m.type === 'draw') {
    const top = game.stock[game.stock.length - 1];
    (top === undefined ? slots.get('s')! : cardEls[top]).classList.add('hint');
    return say(top === undefined ? 'Turn the stock over' : 'Draw from the stock');
  }
  const moving = rules.lifted(m.from, m.count);
  const target = cardsIn(game, m.to);
  moving.forEach((c) => cardEls[c].classList.add('hint'));
  const onto = target[target.length - 1];
  (onto === undefined ? slots.get(m.to)! : cardEls[onto]).classList.add('hint');
  const where = m.to[0] === 'f' ? 'its foundation' : onto === undefined ? 'the empty column' : `the ${cardName(onto)}`;
  say(`Move the ${cardName(moving[0])} to ${where}`);
}

async function finish() {
  if (roguelike.active) return roguelike.finish();
  if (busy || !canFinish(game)) return;
  busy = true;
  const mine = game.seed;
  while (busy && game.seed === mine && !isWon(game)) {
    act(finishStep(game));
    await new Promise((r) => setTimeout(r, 70));
  }
}

// ---------- winning ----------

let winFrame = 0;
function stopWin() {
  cancelAnimationFrame(winFrame);
  winFrame = 0;
  board.onpointerdown = null;
  if (winDialog.open) winDialog.close();
}

function win() {
  busy = true;
  stats.won++;
  stats.streak++;
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  const record = stats.bestTime === null || elapsed < stats.bestTime;
  if (record) stats.bestTime = elapsed;
  store('stats', stats);
  save();
  render();
  $('win-summary').textContent =
    `${clock(elapsed)}, ${game.moves} moves, ${game.score} points.${record && stats.won > 1 ? ' That’s your fastest win yet.' : ''}`;
  celebrate(() => winDialog.showModal());
}

/** Throws the whole deck in the air, then calls `after`. */
function celebrate(after: () => void) {
  const done = () => {
    stopWin();
    after();
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();

  // The deck goes up from wherever it lies and tumbles away.
  const H = board.clientHeight;
  const g = H * 1.9;
  const flights = cardEls.map((_, c) => ({
    delay: 0.35 + (13 - rankOf(c)) * 0.1 + Math.random() * 0.08,
    vx: (Math.random() - 0.72) * board.clientWidth * 0.75,
    vy: -H * (0.35 + Math.random() * 0.65),
    spin: (Math.random() - 0.5) * 720,
  }));
  let t0 = 0;
  const frame = (now: number) => {
    t0 ||= now;
    let flying = false;
    cardEls.forEach((el, c) => {
      const f = flights[c];
      const t = (now - t0) / 1000 - f.delay;
      if (t < 0) return void (flying = true);
      const y = spots[c].y + f.vy * t + (g * t * t) / 2;
      if (y < H + cardW * 2) flying = true;
      el.classList.add('drag');
      el.style.zIndex = String(200 + rankOf(c));
      el.style.transform = `${at(spots[c].x + f.vx * t, y)} rotate(${f.spin * t}deg)`;
    });
    if (flying) winFrame = requestAnimationFrame(frame);
    else done();
  };
  winFrame = requestAnimationFrame(frame);
  // Any click skips to the result.
  setTimeout(() => { if (winFrame) board.onpointerdown = done; }, 300);
}

// ---------- mouse and touch ----------

interface Drag { pile: Pile; count: number; cards: Card[]; startX: number; startY: number; moved: boolean; pointer: number }
let drag: Drag | null = null;
let lastTap = { card: -1, time: 0 };

board.addEventListener('pointerdown', (e) => {
  if (busy || drag || e.button !== 0) return;
  hideCursor();
  const el = (e.target as Element).closest<HTMLElement>('.card, .slot');
  if (!el) return;
  const c = el.dataset.card === undefined ? null : Number(el.dataset.card);
  const pile = c === null ? (el.dataset.pile as Pile) : spots[c].pile;
  if (pile === 's') return void act({ type: 'draw' });
  if (c === null) return;
  const count = cardsIn(game, pile).length - spots[c].index;
  if (count > rules.liftable(pile)) return;
  clearHint();
  drag = { pile, count, cards: rules.lifted(pile, count), startX: e.clientX, startY: e.clientY, moved: false, pointer: e.pointerId };
  board.setPointerCapture(e.pointerId);
});

board.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pointer) return;
  const dx = e.clientX - drag.startX;
  const dy = e.clientY - drag.startY;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;
  drag.moved = true;
  drag.cards.forEach((c, i) => {
    cardEls[c].classList.add('drag');
    cardEls[c].style.zIndex = String(300 + i);
    cardEls[c].style.transform = at(spots[c].x + dx, spots[c].y + dy);
  });
});

board.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.pointer) return;
  const d = drag;
  drag = null;
  const c = d.cards[0];
  if (!d.moved) {
    const now = performance.now();
    const double = lastTap.card === c && now - lastTap.time < 400;
    lastTap = { card: double ? -1 : c, time: now };
    if (double) {
      const m = d.cards.length === 1 ? rules.homeMove(d.pile, d.count) : null;
      if (m) act(m);
      else {
        refuse(d.cards);
        explain({ type: 'move', from: d.pile, to: `f${suitOf(c)}`, count: d.count });
      }
    } else if (rules.note(c)) say(rules.note(c), 5000);
    return;
  }
  const x = spots[c].x + e.clientX - d.startX;
  const y = spots[c].y + e.clientY - d.startY;
  const { count } = d;
  const to = pileUnder(x, y, PILES.filter((p) => rules.isLegal({ type: 'move', from: d.pile, to: p, count })));
  if (to && act({ type: 'move', from: d.pile, to, count })) return;
  render();
  // Putting a card back, or letting go over empty table, isn't a mistake.
  const over = pileUnder(x, y, PILES);
  if (over && over !== d.pile) {
    refuse(d.cards, 170);
    explain({ type: 'move', from: d.pile, to: over, count });
  }
});
board.addEventListener('contextmenu', (e) => e.preventDefault());
board.addEventListener('pointercancel', () => {
  if (!drag) return;
  drag = null;
  render();
});

/** Says why a move was refused, when it's more than the ordinary rules. */
function explain(m: Move) {
  if (rules.why(m) !== PLAIN_NO) say(rules.why(m), 5000);
}

/** Whichever of these piles a card at (x, y) overlaps most. */
function pileUnder(x: number, y: number, piles: Pile[]): Pile | null {
  const h = cardW * 1.4;
  let best: Pile | null = null;
  let bestArea = 0;
  for (const to of piles) {
    const top = pileXY.get(to)!;
    const cards = cardsIn(game, to);
    const bottom = (cards.length && to[0] === 't' ? spots[cards[cards.length - 1]].y : top.y) + h;
    const across = Math.min(x, top.x) + cardW - Math.max(x, top.x);
    const along = Math.min(y + h, bottom) - Math.max(y, top.y);
    if (across > 0 && along > 0 && across * along > bestArea) {
      bestArea = across * along;
      best = to;
    }
  }
  return best;
}

// ---------- keyboard ----------

let cursor: { pile: Pile; depth: number } = { pile: 't0', depth: 1 }; // depth counts up from the last card
let cursorVisible = false;
let held: { pile: Pile; count: number } | null = null;

function hideCursor() {
  cursorVisible = false;
  held = null;
  renderCursor();
}

function renderCursor() {
  document.querySelectorAll('.cursor, .held').forEach((el) => el.classList.remove('cursor', 'held'));
  if (!cursorVisible || busy) return;
  const cards = cardsIn(game, cursor.pile);
  cursor.depth = Math.max(1, Math.min(cursor.depth, rules.liftable(cursor.pile)));
  (cards.length ? cardEls[cards[cards.length - cursor.depth]] : slots.get(cursor.pile)!).classList.add('cursor');
  if (held) rules.lifted(held.pile, held.count).forEach((c) => cardEls[c].classList.add('held'));
}

function describeCursor() {
  const { pile, depth } = cursor;
  const cards = cardsIn(game, pile);
  const n = Number(pile[1]) + 1;
  const place = pile === 's' ? 'Stock' : pile === 'w' ? 'Waste' : pile[0] === 'f' ? `${SUITS[n - 1]} foundation` : `Column ${n}`;
  const card = cards[cards.length - depth];
  const what = pile === 's' ? `${cards.length} cards` : cards.length ? cardName(card) : 'empty';
  const under = cards.find((c) => rules.isPeeked(c));
  const note = (pile !== 's' && cards.length && rules.note(card) ? `. ${rules.note(card)}` : '') +
    (under === undefined ? '' : `. Next: ${cardName(under)}`);
  board.setAttribute('aria-description', `${place}: ${what}${note}`);
  say(`${place}: ${what}${note}`, note ? 5000 : 1800);
}

function moveCursor(key: string) {
  const { pile, depth } = cursor;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const row = pile[0] === 't' ? COLS : TOP;
    const step = key === 'ArrowLeft' ? -1 : 1;
    cursor = { pile: row[(row.indexOf(pile) + step + row.length) % row.length], depth: 1 };
  } else if (pile[0] === 't') {
    if (key === 'ArrowDown') cursor.depth = Math.max(1, depth - 1);
    else if (!held && depth < rules.liftable(pile)) cursor.depth++;
    else cursor = { pile: TOP.find((p) => pileColumn(p) === pileColumn(pile)) ?? 'w', depth: 1 };
  } else if (key === 'ArrowUp') {
    if (!held && pile === 'w' && depth < rules.liftable(pile)) cursor.depth++;
  } else if (depth > 1) cursor.depth--;
  else cursor = { pile: COLS[pileColumn(pile)], depth: 1 };
  renderCursor();
  describeCursor();
}

function pickOrDrop() {
  const { pile, depth } = cursor;
  if (pile === 's') return void act({ type: 'draw' });
  if (!held) {
    if (rules.liftable(pile) > 0) held = { pile, count: depth };
    return renderCursor();
  }
  const { pile: from, count } = held;
  held = null;
  if (from === pile) return renderCursor();
  cursor.depth = 1;
  if (!act({ type: 'move', from, to: pile, count })) {
    renderCursor();
    refuse(rules.lifted(from, count));
    say(rules.why({ type: 'move', from, to: pile, count }));
  }
}

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || drag) return;
  if (e.key === 'F2') {
    e.preventDefault();
    if (!roguelike.active) return newGame();
    if (!busy) roguelike.menu();
    return;
  }
  if (busy) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    return undo();
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = e.target instanceof HTMLButtonElement;
  if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    if (onButton) board.focus();
    if (cursorVisible) return moveCursor(e.key);
    cursorVisible = true;
    renderCursor();
    return describeCursor();
  }
  switch (e.key.toLowerCase()) {
    case 'enter':
    case ' ':
      if (onButton) return;
      e.preventDefault();
      if (cursorVisible) pickOrDrop();
      break;
    case 'escape': held = null; clearHint(); renderCursor(); break;
    case 'd': act({ type: 'draw' }); break;
    case 'h': showHint(); break;
    case 'u': undo(); break;
    case 'f': {
      if (!cursorVisible) break;
      const { pile, depth } = cursor;
      const count = pile === 'w' ? depth : 1;
      const m = rules.homeMove(pile, count);
      if (m) act(m);
      else {
        const cards = rules.lifted(pile, count).filter((c) => spots[c].up);
        refuse(cards);
        if (cards.length) explain({ type: 'move', from: pile, to: `f${suitOf(cards[0])}`, count });
      }
      break;
    }
    case 'i': if (roguelike.active) roguelike.info(); break;
    case 'r': if (roguelike.active) roguelike.askRedeal(); break;
  }
});

// ---------- buttons and dialogs ----------

$('new').onclick = newGame;
$('undo').onclick = undo;
$('hint').onclick = showHint;
$('finish').onclick = finish;
$('win-new').onclick = newGame;
winDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  newGame();
});
$('options').onclick = () => {
  if (winFrame || busy) return;
  const rows: [string, string | number][] = [
    ['Games played', stats.played],
    ['Games won', stats.played ? `${stats.won} (${Math.round((100 * stats.won) / stats.played)}%)` : 0],
    ['Current winning streak', stats.streak],
    ['Longest winning streak', stats.bestStreak],
    ['Fastest win', stats.bestTime === null ? 'None yet' : clock(stats.bestTime)],
  ];
  $('stats').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  document.querySelectorAll<HTMLInputElement>('[name=draw]').forEach((r) => (r.checked = Number(r.value) === drawSetting));
  document.querySelectorAll<HTMLInputElement>('[name=theme]').forEach((r) => (r.checked = r.value === theme));
  optionsDialog.querySelectorAll<HTMLElement>('.klondike-only').forEach((el) => (el.hidden = roguelike.active));
  optionsDialog.querySelectorAll<HTMLElement>('.run-only').forEach((el) => (el.hidden = !roguelike.active));
  $('draw-note').hidden = drawSetting === game.draw;
  optionsDialog.showModal();
};
document.querySelectorAll<HTMLInputElement>('[name=draw]').forEach((r) => {
  r.onchange = () => {
    drawSetting = Number(r.value) as DrawCount;
    store('draw', drawSetting);
    // Nothing played yet, so switch straight away.
    if (history.length === 0 && !counted) start(game.seed, drawSetting);
    $('draw-note').hidden = drawSetting === game.draw;
  };
});
document.querySelectorAll<HTMLInputElement>('[name=theme]').forEach((r) => {
  r.onchange = () => {
    applyTheme(r.value as Theme);
    render();
  };
});
$('close-options').onclick = () => optionsDialog.close();
$('restart').onclick = () => {
  optionsDialog.close();
  start(game.seed, game.draw, true);
};

// ---------- the roguelike ----------

let parked = game; // the Klondike game waiting while a run is on the board
const roguelike = createRoguelike({
  load, store, say, refuse, celebrate,
  cardEls, slots,
  enter(its) {
    if (rules === klondike) {
      save();
      parked = game;
    }
    rules = its;
    stopWin();
    cursor = { pile: 't0', depth: 1 };
  },
  leave() {
    rules = klondike;
    busy = false;
    cursor = { pile: 't0', depth: 1 };
    this.show(parked);
  },
  show(next) {
    game = next;
    held = null;
    drag = null; // a second finger can change the board mid-drag
    clearHint();
    render();
  },
  setBusy(on) {
    busy = on;
    render();
  },
  isBusy: () => busy,
  spotOf: (p) => (typeof p === 'number' ? spots[p] : pileXY.get(p)!),
});
$('mode').onclick = () => {
  if (!winFrame && !busy) roguelike.menu();
};

// ---------- go ----------

setInterval(() => {
  if (roguelike.active || document.hidden || optionsDialog.open || !game.moves || isWon(game)) return;
  elapsed++;
  renderTime();
  if (elapsed % 10 === 0) save();
}, 1000);
addEventListener('pagehide', () => (roguelike.active ? roguelike.save() : save()));
applyTheme(theme, false);
new ResizeObserver(() => {
  if (!winFrame && !drag) render();
}).observe(board);
if (!roguelike.resume()) render();

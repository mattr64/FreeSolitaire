// The roguelike's interface: everything on screen that the ordinary game doesn't have.
import { cardFront, cardPeek } from './cards';
import { cardName, isWon, SUITS, type Card, type Game, type Move, type Pile } from './engine';
import {
  bossOf, canFinish, choose, curseOf, dayKey, daySeed, DEALS, giveUp, homeMove, isDry, isJailed, isValidRun, lifted, liftable,
  problem, redeal, SPARE_DRAW, startRun, step, streakLevel, suggest, terms, wasteFan, type Cursed, type Run, type RunEvent,
} from './run';
import { bossPortrait, curseMark, relicIcon } from './run-art';
import { BOSSES, CURSES, RELICS, type CurseId, type RelicId } from './run-content';

/** What the board needs to know about the game on it. The roguelike gives its own answers. */
export interface Rules {
  isLegal(m: Move): boolean;
  /** Why a move isn't allowed. */
  why(m: Move): string;
  /** How far into a pile you can reach. */
  liftable(p: Pile): number;
  /** The cards picked up by reaching that far. */
  lifted(p: Pile, count: number): Card[];
  homeMove(p: Pile, count: number): Move | null;
  /** How many waste cards are spread out. */
  wasteFan(): number;
  /** A face-down card whose other side can be seen. */
  isPeeked(c: Card): boolean;
  /** Anything worth adding when a card is described. */
  note(c: Card): string;
}

/** What the roguelike needs from the board. */
export interface Table {
  load<T>(key: string, ok: (x: any) => boolean, fallback: T): T;
  store(key: string, value: unknown): void;
  say(text: string, ms?: number): void;
  refuse(cards: Card[]): void;
  celebrate(after: () => void): void;
  cardEls: HTMLElement[];
  slots: Map<Pile, HTMLElement>;
  /** Plays by these rules from now on, keeping the Klondike game for later. */
  enter(rules: Rules): void;
  leave(): void;
  show(g: Game): void;
  setBusy(on: boolean): void;
  isBusy(): boolean;
  spotOf(what: Card | Pile): { x: number; y: number };
}

type Kind = 'free' | 'daily';
interface Saved { run: Run; history: Run[] }
interface Best { tries: number; passed: number; points: number }
interface Records { finished: number; won: number; dailyWon: number; passed: number; points: number; days: Record<string, Best> }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const dialog = (id: string) => $<HTMLDialogElement>(id);
const number = (n: number) => n.toLocaleString('en-GB');
const plural = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
const dayName = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
};
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);

/** A small picture of a card, cursed or not. */
const miniature = ({ card, curse }: Cursed) => `<div class="mini cursed">${cardFront(card)}${curseMark(curse)}</div>`;
const curseLine = (c: Cursed) =>
  `<li>${miniature(c)}<div><strong>${sentence(cardName(c.card))}, ${CURSES[c.curse].name}</strong><p>${CURSES[c.curse].text}</p></div></li>`;
const relicLine = (r: RelicId) =>
  `<li><div class="relic">${relicIcon(r)}</div><div><strong>${RELICS[r].name}</strong><p>${RELICS[r].text}</p></div></li>`;

export function createRoguelike(table: Table) {
  const { say, load, store } = table;
  const saved: Record<Kind, Saved | null> = { free: null, daily: null };
  for (const kind of ['free', 'daily'] as const) {
    saved[kind] = load<Saved | null>(
      `run.${kind}`,
      (x) => x && isValidRun(x.run) && (kind === 'daily') === (x.run.day !== null) && Array.isArray(x.history) && x.history.every(isValidRun),
      null,
    );
  }
  const records = load<Records>(
    'run.records',
    (x) => x && ['finished', 'won', 'dailyWon', 'passed', 'points'].every((k) => Number.isInteger(x[k])) && x.days &&
      Object.values<any>(x.days).every((d) => d && ['tries', 'passed', 'points'].every((k) => Number.isInteger(d[k]))),
    { finished: 0, won: 0, dailyWon: 0, passed: 0, points: 0, days: {} },
  );

  let kind: Kind | null = null; // the run on the board, if there is one
  let ended = false; // it has been recorded, so it mustn't be saved again
  let toldStuck = false;
  let timer = 0;
  const current = () => saved[kind!]!;
  const run = () => current().run;
  const save = () => kind && store(`run.${kind}`, ended ? null : saved[kind]);

  const rules: Rules = {
    isLegal: (m) => problem(run(), m) === null,
    why: (m) => problem(run(), m) ?? '',
    liftable: (p) => liftable(run(), p),
    lifted: (p, count) => lifted(run(), p, count),
    homeMove: (p, count) => homeMove(run(), p, count),
    wasteFan: () => wasteFan(run()),
    isPeeked: (c) => peeked().includes(c),
    note: (c) => {
      const curse = curseOf(run(), c);
      return curse ? `The ${cardName(c)} is ${CURSES[curse].name}. ${CURSES[curse].text}` : '';
    },
  };

  /** Face-down cards the Peephole shows. */
  function peeked(): Card[] {
    if (!run().relics.includes('peephole')) return [];
    const { stock, tableau, draw } = run().deal.game;
    // With three cards to a draw, show the one that will end up on top.
    const next = stock[Math.max(0, stock.length - draw)];
    return [...tableau.filter((c) => c.down > 0).map((c) => c.cards[c.down - 1]), ...(next === undefined ? [] : [next])];
  }

  // ---------- playing ----------

  function act(m: Move): boolean {
    const before = run();
    const result = step(before, m);
    if (!result) {
      if (m.type === 'draw') {
        const { stock, waste } = before.deal.game;
        table.refuse(stock.length ? stock.slice(-1) : waste.slice(-1));
        say(problem(before, m)!, 5000);
      }
      return false;
    }
    current().history = result.revealed ? [] : [...current().history, before];
    current().run = result.run;
    toldStuck = false;
    save();
    table.show(result.run.deal.game);
    celebrateEvents(result.events);
    settle();
    return true;
  }

  /** Whatever should happen by itself now: passing the deal, ending the run, or saying there's nothing left. */
  function settle() {
    clearTimeout(timer);
    const { phase } = run();
    if (phase === 'reward' || phase === 'won') {
      table.setBusy(true);
      say(isWon(run().deal.game) ? 'Board cleared' : 'Target reached');
      timer = window.setTimeout(phase === 'won' ? () => table.celebrate(over) : reward, 900);
    } else if (phase === 'lost') {
      over();
    } else if (!toldStuck && isDry(run()) && !suggest(run())) {
      toldStuck = true;
      timer = window.setTimeout(() => askEnd(), 700);
    }
  }

  function undo() {
    if (table.isBusy() || !kind || current().history.length === 0) return;
    clearTimeout(timer);
    current().run = current().history.pop()!;
    save();
    table.show(run().deal.game);
  }

  async function finish() {
    if (table.isBusy() || !canFinish(run())) return;
    table.setBusy(true);
    for (let m = suggest(run()); m && kind && run().phase === 'deal'; m = suggest(run())) {
      act(m);
      await new Promise((r) => setTimeout(r, 110));
    }
    if (kind && run().phase === 'deal') table.setBusy(false);
  }

  /** Puts a run on the board. */
  function open(next: Kind) {
    clearTimeout(timer);
    kind = next;
    ended = false;
    toldStuck = false;
    store('mode', kind);
    save();
    table.enter(rules);
    table.setBusy(false);
    table.show(run().deal.game);
    if (run().phase === 'deal') announce();
    settle();
  }
  function start(next: Kind) {
    const day = next === 'daily' ? dayKey(new Date()) : null;
    // Yesterday's unfinished daily run ends here, and still counts.
    if (saved[next]) record(giveUp(saved[next].run));
    const seed = day ? daySeed(day) : crypto.getRandomValues(new Uint32Array(1))[0];
    saved[next] = { run: startRun(seed, day), history: [] };
    open(next);
  }
  function leave() {
    clearTimeout(timer);
    closeAll();
    save();
    kind = null;
    store('mode', 'klondike');
    undress();
    table.leave();
  }
  const closeAll = () => document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());

  function announce() {
    const { boss, target, draws } = run().deal;
    say(`${boss ? `${BOSSES[boss].name}. ` : ''}Deal ${run().number} of ${DEALS}: score ${number(target)} in ${plural(draws, 'draw')}`, 5000);
  }

  // ---------- the board's extras ----------

  function render(busy: boolean) {
    const r = run();
    const { deal } = r;
    $<HTMLButtonElement>('undo').disabled = busy || current().history.length === 0;
    $('finish').hidden = busy || !canFinish(r);
    const redealButton = $<HTMLButtonElement>('redeal');
    redealButton.disabled = busy || r.redeals === 0;
    redealButton.textContent = `Redeal (${r.redeals})`;
    $('end-deal').hidden = busy || r.phase !== 'deal' || !isDry(r);
    for (const id of ['new', 'tally']) $(id).hidden = true;
    for (const id of ['run-info', 'redeal', 'run-tally', 'run-bar']) $(id).hidden = false;
    $('mode').textContent = 'Klondike';

    $('run-score').textContent = `${number(deal.game.score)} / ${number(deal.target)}`;
    $('run-draws').textContent = `${deal.draws}${deal.freeDraw ? ' + 1 free' : ''}`;
    $('run-draws').classList.toggle('low', deal.draws <= 5 && !deal.freeDraw);
    const level = streakLevel(r);
    if ($('run-streak').textContent !== `×${level}`) {
      $('run-streak').textContent = `×${level}`;
      $('run-streak').classList.toggle('lit', level > 1);
    }
    const { x, y } = table.spotOf('s');
    stockTag.hidden = r.phase !== 'deal';
    stockTag.textContent = deal.freeDraw ? 'Next is free' : `${deal.draws} left`;
    stockTag.style.transform = `translate(${x}px, ${y}px)`;
    ($('run-progress').firstElementChild as HTMLElement).style.scale = `${Math.min(1, deal.game.score / deal.target)} 1`;

    const place = `${r.day ? 'Daily run, deal' : 'Deal'} ${r.number} of ${DEALS}`;
    const boss = deal.boss && BOSSES[deal.boss];
    const held = deal.boss === 'jailer' ? ` ${sentence(SUITS[deal.jailed])} ${isJailed(r, deal.jailed) ? 'are held' : 'are free'}.` : '';
    const waiting = bossOf(r, Math.ceil(r.number / 3) * 3)!;
    const bossHtml = boss
      ? `${bossPortrait(deal.boss!)}<span><strong>${place}. ${boss.name}:</strong> ${boss.text}${held}</span>`
      : `<span><strong>${place}.</strong> ${BOSSES[waiting].name} is waiting at deal ${Math.ceil(r.number / 3) * 3}.</span>`;
    if ($('run-boss').innerHTML !== bossHtml) $('run-boss').innerHTML = bossHtml;
    if ($('run-relics').dataset.has !== r.relics.join()) {
      $('run-relics').dataset.has = r.relics.join();
      $('run-relics').innerHTML = r.relics.map((id) =>
        `<button class="relic" data-relic="${id}" aria-label="${RELICS[id].name}: ${RELICS[id].text}">${relicIcon(id)}</button>`).join('');
    }

    table.slots.forEach((el, p) => {
      const shut = p[0] === 'f' ? isJailed(r, Number(p[1])) : p[0] === 't' && deal.boss === 'gatekeeper';
      el.classList.toggle('barred', shut || (p === 's' && deal.boss === 'miser'));
    });
    const seen = peeked();
    table.cardEls.forEach((el, c) => {
      const curse = curseOf(r, c) ?? '';
      if ((el.dataset.curse ?? '') !== curse) {
        el.dataset.curse = curse;
        el.querySelector('.curse')?.remove();
        el.classList.toggle('cursed', curse !== '');
        if (curse) el.querySelector('.face')!.insertAdjacentHTML('beforeend', curseMark(curse as CurseId));
      }
      const back = el.querySelector('.back')!;
      const peek = back.querySelector('.peek');
      if (seen.includes(c) && !peek) back.insertAdjacentHTML('beforeend', cardPeek(c));
      else if (!seen.includes(c)) peek?.remove();
    });
  }

  function undress() {
    table.slots.forEach((el) => el.classList.remove('barred'));
    table.cardEls.forEach((el) => {
      el.querySelector('.curse')?.remove();
      el.querySelector('.peek')?.remove();
      el.classList.remove('cursed');
      delete el.dataset.curse;
    });
    for (const id of ['new', 'tally']) $(id).hidden = false;
    for (const id of ['run-info', 'redeal', 'run-tally', 'run-bar', 'end-deal', 'relic-tip', 'stock-tag']) $(id).hidden = true;
    $('mode').textContent = 'Roguelike';
  }

  /** Numbers that float off the board as things score, and a word about anything unusual. */
  function celebrateEvents(events: RunEvent[]) {
    const news: string[] = [];
    let row = 0;
    const pop = (text: string, at: Card | Pile, style = '') => {
      const { x, y } = table.spotOf(at);
      const el = document.createElement('div');
      el.className = `pop ${style}`;
      el.textContent = text;
      el.setAttribute('aria-hidden', 'true');
      el.style.left = `${x}px`;
      el.style.top = `${y + row * 26}px`;
      $('board').append(el);
      setTimeout(() => el.remove(), 1100);
    };
    for (const e of events) {
      if (e.type === 'home') pop(`+${e.points}`, e.card, e.level > 1 ? 'big' : '');
      else if (e.type === 'flip') pop('+5', e.card);
      else {
        const source = e.why in RELICS ? RELICS[e.why as RelicId] : e.why in CURSES ? CURSES[e.why as CurseId] : null;
        const amount = e.type === 'bonus' ? `${e.points} points` : plural(Math.abs(e.amount), 'draw');
        const gain = e.type === 'bonus' || e.amount > 0;
        if (e.type === 'draws') pop(`${gain ? '+' : '−'}${amount}`, 's', gain ? 'big' : 'loss');
        if (source) news.push(`${source.name}: ${gain ? '' : 'minus '}${amount}`);
        document.querySelector(`[data-relic=${e.why}]`)?.animate(
          matchMedia('(prefers-reduced-motion: reduce)').matches ? { outline: ['3px solid #f2b632', '3px solid #f2b632'] } : { scale: [1, 1.35, 1] },
          { duration: 450, easing: 'ease-out' },
        );
        row++;
      }
    }
    if (news.length) say(news.join('. '));
  }

  // ---------- dialogs ----------

  const track = (r: Run) => Array.from({ length: DEALS }, (_, i) => {
    const n = i + 1;
    const boss = bossOf(r, n);
    const done = n < r.number || r.phase === 'won' || (n === r.number && r.phase === 'reward');
    const state = done ? 'done' : n === r.number ? 'here' : '';
    const label = `Deal ${n}${boss ? ', boss' : ''}${done ? ', passed' : state ? ', now' : ''}`;
    return `<li class="${state}${boss ? ' boss' : ''}" aria-label="${label}">${done ? '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5L8.5 15 16 5.5"/></svg>' : n}</li>`;
  }).join('');

  const bossBlock = (r: Run, n: number, before = '') => {
    const id = bossOf(r, n)!;
    return `<div class="boss-block">${bossPortrait(id)}<div><strong>${before}${BOSSES[id].name}</strong><p>${BOSSES[id].text}</p></div></div>`;
  };

  function info() {
    if (table.isBusy()) return;
    const r = run();
    $('run-title').textContent = `Deal ${r.number} of ${DEALS}`;
    $('run-track').innerHTML = track(r);
    const bossAt = Math.ceil(r.number / 3) * 3;
    $('run-details').innerHTML =
      bossBlock(r, bossAt, bossAt === r.number ? '' : `At deal ${bossAt}: `) +
      `<h3>Relics</h3>${r.relics.length ? `<ul class="things">${r.relics.map(relicLine).join('')}</ul>` : '<p>None yet. You take one after each deal.</p>'}` +
      `<h3>Curses</h3>${r.curses.length ? `<ul class="things">${r.curses.map(curseLine).join('')}</ul>` : '<p>None yet.</p>'}` +
      `<h3>Total so far</h3><p>${plural(r.points, 'point')} from ${plural(r.number - 1, 'deal')} passed.</p>`;
    dialog('run-dialog').showModal();
  }

  function reward() {
    const r = run();
    const { score } = r.deal.game;
    const spare = r.deal.draws;
    $('reward-title').textContent = r.deal.boss ? `You beat ${BOSSES[r.deal.boss].name.replace('The', 'the')}` : `Deal ${r.number} passed`;
    $('reward-summary').textContent =
      `${plural(score, 'point')}${spare ? `, plus ${number(spare * SPARE_DRAW)} for ${plural(spare, 'draw')} left` : ''}. ` +
      `${plural(r.points, 'point')} in all.${r.deal.boss ? ' You also earn a redeal.' : ''}`;
    const pick = (name: string, value: string | number, art: string, title: string, text: string) =>
      `<label class="pick"><input type="radio" name="${name}" value="${value}" required /><span class="art">${art}</span><span><strong>${title}</strong> <span>${text}</span></span></label>`;
    $('relic-picks').innerHTML = r.offer!.relics.map((id) => pick('relic', id, `<span class="relic">${relicIcon(id)}</span>`, RELICS[id].name, RELICS[id].text)).join('');
    $('curse-field').hidden = r.offer!.curses.length === 0;
    $('curse-picks').innerHTML = r.offer!.curses.map((c, i) =>
      pick('curse', i, miniature(c), `${CURSES[c.curse].name} ${cardName(c.card)}`, CURSES[c.curse].text)).join('');
    const next = r.number + 1;
    const bossAt = Math.ceil(next / 3) * 3;
    const { target, draws } = terms(r, next);
    $('next-deal').innerHTML = `<h3>Next: deal ${next} of ${DEALS}${bossAt === next ? ', a boss' : ''}</h3>` +
      `<p>Score ${number(target)} in ${plural(draws, 'draw')}.</p>` +
      bossBlock(r, bossAt, bossAt === next ? '' : `Boss at deal ${bossAt}: `);
    ready();
    dialog('reward-dialog').showModal();
    dialog('reward-dialog').scrollTop = 0;
  }
  const picked = (name: string) => document.querySelector<HTMLInputElement>(`#reward-form [name=${name}]:checked`)?.value;
  function ready() {
    const needsCurse = run().offer!.curses.length > 0;
    const missing = [!picked('relic') && 'a relic', needsCurse && !picked('curse') && 'a curse'].filter(Boolean);
    $<HTMLButtonElement>('take').disabled = missing.length > 0;
    $('take').textContent = missing.length ? `Choose ${missing.join(' and ')}` : `Play deal ${run().number + 1}`;
  }

  /** Offers a way on: another deal, more looking, or the end of the run. */
  function askEnd() {
    if (!kind || run().phase !== 'deal') return;
    const { redeals, deal } = run();
    const left = suggest(run());
    $('deal-title').textContent = !isDry(run()) ? 'Stuck?' : deal.draws === 0 ? 'No draws left' : 'Nothing left to draw';
    $('deal-text').textContent = `You have ${number(deal.game.score)} of the ${number(deal.target)} points you need. ` +
      (left ? 'There are still moves worth making. ' : 'There’s no obvious way to get them. ') +
      (redeals ? `A redeal swaps this deal for a new one. You have ${redeals}.` : 'You have no redeals, so ending this deal ends the run.');
    askDeal(redeals > 0, true, redeals === 0 && !left);
  }
  function askGiveUp() {
    $('deal-title').textContent = 'Give up this run?';
    $('deal-text').textContent = `It ends here, on deal ${run().number} of ${DEALS}, and goes in your record.`;
    askDeal(false, true, false);
  }
  /** Opens the dialog over a deal in progress, with these ways on besides carrying on playing. Enter always just carries on. */
  function askDeal(canRedeal: boolean, canEnd: boolean, beaten: boolean) {
    $('deal-redeal').hidden = !canRedeal;
    $('deal-end').hidden = !canEnd;
    $('deal-end').classList.toggle('primary', beaten);
    $('deal-back').classList.toggle('primary', !canRedeal && !beaten);
    dialog('deal-dialog').showModal();
  }
  function askRedeal() {
    const { redeals, phase } = run();
    if (table.isBusy() || phase !== 'deal') return;
    if (redeals === 0) return say('You have no redeals. Beat a boss to earn one.');
    $('deal-title').textContent = 'Swap this deal?';
    $('deal-text').textContent = `You start deal ${run().number} again with different cards. ${redeals === 1 ? 'This is your only redeal.' : `You have ${redeals} redeals.`}`;
    askDeal(true, false, false);
  }

  const dealsPassed = (r: Run) => r.number - (r.phase === 'won' || r.phase === 'reward' ? 0 : 1);

  /** Adds a finished run to the records, and says whether it's a best. */
  function record(r: Run): boolean {
    const passed = dealsPassed(r);
    const isBest = r.points > records.points && records.finished > 0;
    records.finished++;
    if (r.phase === 'won') records.won++;
    if (r.phase === 'won' && r.day) records.dailyWon++;
    records.passed = Math.max(records.passed, passed);
    records.points = Math.max(records.points, r.points);
    if (r.day) {
      const best = records.days[r.day] ?? { tries: 0, passed: 0, points: 0 };
      records.days[r.day] = { tries: best.tries + 1, passed: Math.max(best.passed, passed), points: Math.max(best.points, r.points) };
      // A year is plenty to keep.
      for (const day of Object.keys(records.days).sort().slice(0, -366)) delete records.days[day];
    }
    store('run.records', records);
    return isBest;
  }

  function over() {
    const r = run();
    const best = record(r);
    const won = r.phase === 'won';
    const { boss, game, target } = r.deal;
    $('over-title').textContent = won ? 'You won the run' : 'Run over';
    $('over-text').textContent = won
      ? `All nine deals passed, with ${plural(r.points, 'point')}.`
      : `${boss ? BOSSES[boss].name : `Deal ${r.number}`} stopped you ${number(target - game.score)} points short. You passed ${plural(dealsPassed(r), 'deal')} and scored ${plural(r.points, 'point')}.`;
    if (best) $('over-text').textContent += ' That’s your best score yet.';
    $('over-track').innerHTML = track(r);
    $('over-relics').innerHTML = r.relics.length
      ? `<div class="chips">${r.relics.map((id) => `<div class="relic" role="img" aria-label="${RELICS[id].name}" title="${RELICS[id].name}: ${RELICS[id].text}">${relicIcon(id)}</div>`).join('')}</div>` : '';
    const day = r.day ? records.days[r.day] : null;
    $('over-stats').innerHTML = day
      ? rows([[`Best for ${dayName(r.day!)}`, plural(day.points, 'point')], ['Tries', day.tries]])
      : rows([['Best score', plural(records.points, 'point')], ['Runs won', `${records.won} of ${records.finished}`]]);
    $('over-again').textContent = r.day === dayKey(new Date()) ? 'Try today’s again' : r.day ? 'Play today’s run' : 'New run';
    // The run is finished with: closing the app now shouldn't bring it back or count it twice.
    ended = true;
    save();
    store('mode', 'klondike');
    table.setBusy(true);
    dialog('over-dialog').showModal();
  }
  const rows = (xs: [string, string | number][]) => xs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

  function menu() {
    const today = dayKey(new Date());
    const best = records.days[today];
    const daily = saved.daily;
    const stale = daily && daily.run.day !== today;
    const progress = (r: Run) => `You’re on deal ${r.number} of ${DEALS}.`;
    const button = (id: string, text: string, main: boolean) => `<button id="${id}"${main ? ' class="primary"' : ''}>${text}</button>`;
    $('daily-note').textContent = stale
      ? `${dayName(daily.run.day!)}’s run is unfinished, on deal ${daily.run.number} of ${DEALS}. Starting today’s ends it.`
      : daily ? `${dayName(today)}. ${progress(daily.run)}`
        : best ? `${dayName(today)}. Your best is ${plural(best.points, 'point')} and ${plural(best.passed, 'deal')} passed, in ${plural(best.tries, 'try', 'tries')}.`
          : `${dayName(today)}. Everyone gets the same deals, relics and bosses today.`;
    $('daily-buttons').innerHTML =
      (daily ? button('daily-go', stale ? `Continue ${dayName(daily.run.day!)}` : 'Continue', !stale) : '') +
      (!daily || stale ? button('daily-new', best ? 'Play it again' : 'Play today’s run', true) : '');
    $('free-note').textContent = saved.free ? progress(saved.free.run) : 'New cards, relics and bosses every time.';
    $('free-buttons').innerHTML = saved.free ? button('free-go', 'Continue', true) : button('free-new', 'New run', true);
    const go = (id: string, f: () => void) => $(id)?.addEventListener('click', () => {
      closeAll();
      f();
    });
    go('daily-go', () => open('daily'));
    go('daily-new', () => start('daily'));
    go('free-go', () => open('free'));
    go('free-new', () => start('free'));
    $<HTMLDetailsElement>('rules').open = records.finished === 0 && !saved.free && !saved.daily;
    $('run-stats').innerHTML = rows([
      ['Runs finished', records.finished],
      ['Runs won', records.won],
      ['Daily runs won', records.dailyWon],
      ['Most deals passed', records.passed],
      ['Best score', records.points ? number(records.points) : 'None yet'],
    ]);
    $('leave-run').hidden = kind === null;
    dialog('menu-dialog').showModal();
    dialog('menu-dialog').scrollTop = 0;
  }

  // ---------- wiring ----------

  $('leave-run').onclick = leave;
  $('close-menu').onclick = () => dialog('menu-dialog').close();
  $('run-info').onclick = info;
  $('run-boss').onclick = info;
  $('close-run').onclick = () => dialog('run-dialog').close();
  $('redeal').onclick = askRedeal;
  $('end-deal').onclick = () => askEnd();
  $('give-up').onclick = () => {
    dialog('run-dialog').close();
    askGiveUp();
  };
  $('deal-end').onclick = () => {
    dialog('deal-dialog').close();
    current().run = giveUp(run());
    current().history = [];
    settle();
  };
  $('deal-back').onclick = () => dialog('deal-dialog').close();
  $('deal-redeal').onclick = () => {
    dialog('deal-dialog').close();
    current().run = redeal(run())!;
    current().history = [];
    open(kind!);
  };
  $('reward-form').onchange = ready;
  $('reward-form').onsubmit = (e) => {
    e.preventDefault();
    const curse = picked('curse');
    const next = choose(run(), picked('relic') as RelicId, curse === undefined ? null : Number(curse));
    if (!next) return;
    dialog('reward-dialog').close();
    current().run = next;
    current().history = [];
    open(kind!);
  };
  // There's nothing behind these two to go back to, and some browsers let a second Esc past `cancel`.
  for (const [id, needed] of [['reward-dialog', () => run().phase === 'reward'], ['over-dialog', () => ended]] as const) {
    dialog(id).addEventListener('cancel', (e) => e.preventDefault());
    dialog(id).addEventListener('close', () => {
      if (kind && needed()) dialog(id).showModal();
    });
  }
  $('over-again').onclick = () => {
    const again = kind!;
    closeAll();
    saved[again] = null;
    start(again);
  };
  $('over-leave').onclick = () => {
    saved[kind!] = null;
    leave();
  };

  // A tag on the stock counts down the draws.
  const stockTag = document.createElement('div');
  stockTag.id = 'stock-tag';
  stockTag.hidden = true;
  stockTag.setAttribute('aria-hidden', 'true'); // the same number is at the top of the window
  $('board').append(stockTag);

  // A relic says what it does when pointed at, tabbed to or tapped.
  const tip = document.createElement('div');
  tip.id = 'relic-tip';
  tip.hidden = true;
  document.body.append(tip);
  const showTip = (e: Event) => {
    const chip = (e.target as Element).closest<HTMLElement>('[data-relic]');
    tip.hidden = !chip;
    if (!chip) return;
    const { name, text } = RELICS[chip.dataset.relic as RelicId];
    tip.innerHTML = `<strong>${name}</strong> ${text}`;
    const box = chip.getBoundingClientRect();
    tip.style.top = `${box.bottom + 6}px`;
    tip.style.left = `${Math.max(8, Math.min(box.left, innerWidth - tip.offsetWidth - 8))}px`;
  };
  for (const type of ['pointerover', 'focusin', 'click']) $('run-relics').addEventListener(type, showTip);
  for (const type of ['pointerleave', 'focusout']) $('run-relics').addEventListener(type, () => (tip.hidden = true));
  document.addEventListener('pointerdown', () => (tip.hidden = true));

  // So does a cursed card.
  $('board').addEventListener('pointerover', (e) => {
    if (!kind || table.isBusy() || e.buttons || e.pointerType !== 'mouse') return;
    const el = (e.target as Element).closest<HTMLElement>('.card.up.cursed');
    if (el) say(rules.note(Number(el.dataset.card)), 5000);
  });

  return {
    get active() { return kind !== null; },
    act, undo, finish, render, save, menu, info, askRedeal,
    /** A suggested move. If there isn't one, offers a way on instead. */
    hint() {
      const m = suggest(run());
      if (!m) askEnd();
      return m;
    },
    /** Goes back to the run that was open when the app was closed. */
    resume(): boolean {
      const mode = load<Kind | null>('mode', (x) => x === 'free' || x === 'daily', null);
      if (!mode || !saved[mode]) return false;
      open(mode);
      return true;
    },
  };
}

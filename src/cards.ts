// All card artwork is original and drawn here as SVG on a 100 x 140 card.
import { isRed, rankOf, suitOf, type Card } from './engine';

export const INK = '#1d1b38';
export const RED = '#cf1f3c';
export const GOLD = '#f2b632';
export const SKIN = ['#f3cfae', '#b97850', '#7d4a31', '#e3ab80'];

// Each suit is drawn in a 20 x 20 box centred on the origin.
const SUIT_PATHS = [
  'M0-10C3-5 9-2 9 3.2 9 7.6 4 8.6 1.4 5.4 1.6 7.6 2.6 9 4 10H-4C-2.6 9-1.6 7.6-1.4 5.4-4 8.6-9 7.6-9 3.2-9-2-3-5 0-10Z',
  'M0 10C-3 5-9.5 1.5-9.5-4-9.5-9.5-2.6-10.4 0-5 2.6-10.4 9.5-9.5 9.5-4 9.5 1.5 3 5 0 10Z',
  'M0-10A4.7 4.7 0 0 1 4.1-3A4.7 4.7 0 1 1 1.4 4.4C1.6 7 2.6 9 4 10H-4C-2.6 9-1.6 7-1.4 4.4A4.7 4.7 0 1 1-4.1-3A4.7 4.7 0 0 1 0-10Z',
  'M0-10C2-6 5-2.6 8 0 5 2.6 2 6 0 10-2 6-5 2.6-8 0-5-2.6-2-6 0-10Z',
];

export const suitIcon = (suit: number, x = 0, y = 0, scale = 1) =>
  `<path d="${SUIT_PATHS[suit]}" transform="translate(${x} ${y}) scale(${scale})"/>`;

const L = 31, M = 50, R = 69;
const PIPS: Record<number, [number, number][]> = {
  2: [[M, 40], [M, 100]],
  3: [[M, 40], [M, 70], [M, 100]],
  4: [[L, 40], [R, 40], [L, 100], [R, 100]],
  5: [[L, 40], [R, 40], [M, 70], [L, 100], [R, 100]],
  6: [[L, 40], [R, 40], [L, 70], [R, 70], [L, 100], [R, 100]],
  7: [[L, 40], [R, 40], [M, 55], [L, 70], [R, 70], [L, 100], [R, 100]],
  8: [[L, 40], [R, 40], [M, 55], [L, 70], [R, 70], [M, 85], [L, 100], [R, 100]],
  9: [[L, 38], [R, 38], [L, 59], [R, 59], [M, 70], [L, 81], [R, 81], [L, 102], [R, 102]],
  10: [[L, 38], [R, 38], [M, 48.5], [L, 59], [R, 59], [L, 81], [R, 81], [M, 91.5], [L, 102], [R, 102]],
};

/** Top half of a court figure; the card shows it twice, turned about the centre. */
function court(rank: number, suit: number): string {
  const robe = suit % 2 ? RED : INK;
  const other = suit % 2 ? INK : RED;
  const skin = SKIN[(suit + rank) % 4];
  const hair = skin === SKIN[0] ? '#a4512a' : '#2a1a1c';
  const face = `<circle cx="50" cy="50" r="8.5" fill="${skin}"/>
    <circle cx="47" cy="50" r="1" fill="${INK}"/><circle cx="53" cy="50" r="1" fill="${INK}"/>
    <path d="M47.6 54q2.4 1.8 4.8 0" stroke="${INK}" stroke-width="1" fill="none" stroke-linecap="round"/>`;
  const body = `<path d="M20 70V66Q25 59 43 58H57Q75 59 80 66V70Z" fill="${robe}"/>
    <path d="M42 58L50 70 58 58Z" fill="${GOLD}"/>`;
  if (rank === 11) {
    // Jack: flat cap and neckerchief.
    return `${body}<path d="M42 58H58L50 66Z" fill="${other}"/>
      <path d="M41 50Q41 41 50 41T59 50L57 46H43Z" fill="${hair}"/>${face}
      <path d="M38 45Q39 33 51 33 62 33 62 42L66 45Z" fill="${robe}"/><path d="M38 45H66" stroke="${GOLD}" stroke-width="2"/>`;
  }
  if (rank === 12) {
    // Queen: long hair and a fan-shaped headdress.
    return `<path d="M38 64Q36 40 50 40T62 64Z" fill="${hair}"/>${body}${face}
      <path d="M41 47Q50 38 59 47L64 33 56 37 50 29 44 37 36 33Z" fill="${GOLD}"/>
      <circle cx="50" cy="38" r="2.2" fill="${other}"/>`;
  }
  // King: square crown and a beard.
  return `${body}${face}<path d="M41 50Q42 65 50 66 58 65 59 50 56 54 50 53 44 54 41 50Z" fill="${hair}"/>
    <path d="M47.6 57h4.8" stroke="${skin}" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M39 46V30L45 36 50 29 55 36 61 30V46Z" fill="${GOLD}"/><path d="M39 43H61" stroke="${other}" stroke-width="3"/>`;
}

const inkOf = (c: Card) => (isRed(c) ? RED : INK);
const labelOf = (c: Card) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[rankOf(c)] ?? String(rankOf(c));
/** Rank on the left, suit on the right: both stay visible when cards overlap. */
const cornerOf = (c: Card) =>
  `<text x="6" y="20" font-size="25" font-weight="700"${rankOf(c) === 10 ? ' textLength="23" lengthAdjust="spacingAndGlyphs"' : ''}>${labelOf(c)}</text>${suitIcon(suitOf(c), 86, 12.5, 0.78)}`;

/** A small label stuck on a card's back, saying what is on the other side. */
export const cardPeek = (c: Card) =>
  `<svg class="peek" viewBox="0 0 100 140" aria-hidden="true" fill="${inkOf(c)}"><rect x="24" y="4" width="52" height="23" rx="11.5" fill="#fffdf8" stroke="${INK}" stroke-width="2"/><text x="42" y="22" font-size="20" font-weight="700" text-anchor="middle">${labelOf(c)}</text>${suitIcon(suitOf(c), 62, 15.5, 0.62)}</svg>`;

export function cardFront(c: Card): string {
  const suit = suitOf(c);
  const rank = rankOf(c);
  const ink = inkOf(c);
  const corner = cornerOf(c);
  let middle: string;
  if (rank === 1) middle = suitIcon(suit, 50, 70, 2.9);
  else if (rank > 10) {
    const half = court(rank, suit);
    middle = `<rect x="20" y="27" width="60" height="86" rx="3" fill="${isRed(c) ? '#fbdcd9' : '#d9def2'}"/>${half}<g transform="rotate(180 50 70)">${half}</g>`;
  } else {
    middle = PIPS[rank].map(([x, y]) => `<g${y > 70 ? ` transform="rotate(180 ${x} ${y})"` : ''}>${suitIcon(suit, x, y, 0.88)}</g>`).join('');
  }
  return `<svg viewBox="0 0 100 140" aria-hidden="true" fill="${ink}">${corner}<g transform="rotate(180 50 70)">${corner}</g>${middle}</svg>`;
}

export type Theme = 'classic' | 'christmas';

const snowflake = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})" stroke="#fff" stroke-width="1.7" stroke-linecap="round" fill="none"><path d="M0-8V8M-6.9-4L6.9 4M-6.9 4L6.9-4"/><path d="M-2.2-6.4L0-4.4 2.2-6.4M-2.2 6.4L0 4.4 2.2 6.4"/></g>`;

/** The classic back is a price tag that always reads zero; the Christmas one is a snowfall. */
export function cardBack(theme: Theme = 'classic'): string {
  if (theme === 'christmas') {
    let flakes = '';
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 3; col++) {
        const x = 18 + col * 36 - (row % 2) * 18;
        const y = 13 + row * 23;
        flakes += snowflake(x, y) + `<circle cx="${x + 18}" cy="${y + 11.5}" r="2.2" fill="${GOLD}"/>`;
      }
      if (row % 2) flakes += snowflake(108, 13 + row * 23);
    }
    return `<svg viewBox="0 0 100 140" aria-hidden="true"><defs><clipPath id="b"><rect x="6" y="6" width="88" height="128" rx="4"/></clipPath></defs><g clip-path="url(#b)"><rect width="100" height="140" fill="#a3182c"/>${flakes}</g><rect x="10" y="10" width="80" height="120" rx="3" fill="none" stroke="${GOLD}" stroke-width="1.4"/></svg>`;
  }
  const tag = (x: number, y: number) =>
    `<g transform="translate(${x} ${y}) rotate(-24)"><path d="M-13-8H7L15 0 7 8H-13Z" fill="${GOLD}"/><circle cx="8" cy="0" r="1.9" fill="${INK}"/><ellipse cx="-4" cy="0" rx="3.3" ry="4.7" fill="none" stroke="${INK}" stroke-width="2.3"/></g>`;
  let tags = '';
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 3; col++) tags += tag(18 + col * 36 - (row % 2) * 18, 13 + row * 23);
    if (row % 2) tags += tag(108, 13 + row * 23);
  }
  return `<svg viewBox="0 0 100 140" aria-hidden="true"><defs><clipPath id="b"><rect x="6" y="6" width="88" height="128" rx="4"/></clipPath></defs><g clip-path="url(#b)"><rect width="100" height="140" fill="#2b2a5c"/>${tags}</g></svg>`;
}

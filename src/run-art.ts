// The roguelike's artwork. As with the cards, all of it is original and drawn here as SVG.
import { GOLD, INK, RED, SKIN, suitIcon } from './cards';
import type { BossId, CurseId, RelicId } from './run-content';

const PAPER = '#fffdf8';
const BLUE = '#3f62ad';
const line = (d: string, colour: string, width = 3) =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d: string, colour: string) => `<path d="${d}" fill="${colour}"/>`;
const dot = (x: number, y: number, r: number, colour: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}"/>`;
const miniCard = (x: number, y: number, turn: number, inside = '', paper = PAPER) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-11" y="-15.5" width="22" height="31" rx="2.5" fill="${paper}" stroke="${INK}" stroke-width="2"/>${inside}</g>`;
const pip = (suit: number, x: number, y: number, scale: number) => `<g fill="${suit % 2 ? RED : INK}">${suitIcon(suit, x, y, scale)}</g>`;
/** A suit whose right half is the other colour. */
const painted = (suit: number) =>
  `<g fill="${suit % 2 ? RED : INK}">${suitIcon(suit, 32, 32, 2.6)}</g><svg x="32" width="32" height="64" viewBox="32 0 32 64" fill="${suit % 2 ? INK : RED}">${suitIcon(suit, 32, 32, 2.6)}</svg>`;
const umbrella = `${shape('M8 34Q10 10 32 10T56 34Q50 28 44 34 38 28 32 34 26 28 20 34 14 28 8 34Z', RED)}${line('M32 5V52Q32 58 38 58T44 52', INK)}`;

/** Each relic is drawn in a 64 x 64 box. */
const RELIC_ART: Record<RelicId, string> = {
  openDoor: `${shape('M12 6H46V58H12Z', INK)}${shape('M17 11H41V58H17Z', GOLD)}${shape('M17 11L34 18V62L17 58Z', RED)}${dot(29.5, 39, 2.4, GOLD)}`,
  paintedHearts: painted(1),
  paintedSpades: painted(0),
  missingStep: `${shape('M6 58V46H20V58Z', INK)}${shape('M34 58V22H46V58Z', INK)}${shape('M46 58V10H58V58Z', INK)}<path d="M20 34H34V58H20Z" fill="none" stroke="${RED}" stroke-width="2.5" stroke-dasharray="4 4"/>`,
  handful: `${miniCard(19, 35, -20)}${miniCard(45, 35, 20)}${miniCard(32, 31, 0, pip(3, 0, 0, 0.75))}`,
  sleight: `${miniCard(40, 20, 16, pip(0, 0, -4, 0.6))}${miniCard(25, 20, -12, pip(1, 0, -4, 0.6))}${shape('M14 30H50L47 56H17Z', INK)}${shape('M6 27H58V33H6Z', INK)}${shape('M14.7 36H49.3L48.6 42H15.4Z', RED)}`,
  freeRefill: `${line('M44 28H50Q57 28 57 36T50 44H44', INK, 4)}${shape('M10 20H46V54Q46 58 42 58H14Q10 58 10 54Z', GOLD)}${shape('M7 21Q6 11 16 12 20 5 29 9 38 5 42 12 51 12 49 21 49 26 44 25 42 31 36 27 31 31 26 26 21 30 17 25 8 28 7 21Z', PAPER)}${line('M19 35V50M28 35V50M37 35V50', INK, 2.5)}`,
  longBreath: `${line('M6 24H40Q50 24 50 16T42 9Q36 9 36 15', BLUE, 4)}${line('M6 34H52Q59 34 59 41T51 48Q45 48 45 42', BLUE, 4)}${line('M6 44H30Q38 44 38 51T31 58Q26 58 26 53', BLUE, 4)}`,
  highWire: `${line('M4 48H60', INK, 3)}${line('M8 48V60M56 48V60', INK, 4)}<circle cx="32" cy="37" r="9.5" fill="none" stroke="${RED}" stroke-width="3.5"/>${line('M32 37V14M25 13H39', INK, 3)}${line('M10 22L54 28', GOLD, 3.5)}${dot(32, 37, 2.2, INK)}`,
  dominoes: `<g transform="rotate(24 40 40)"><rect x="33" y="14" width="19" height="38" rx="3" fill="${INK}"/><path d="M36 33H49" stroke="${PAPER}" stroke-width="2"/>${dot(42.5, 23.5, 2.6, PAPER)}${dot(38, 38, 2.2, PAPER)}${dot(47, 38, 2.2, PAPER)}${dot(38, 47, 2.2, PAPER)}${dot(47, 47, 2.2, PAPER)}</g><g transform="rotate(9 18 40)"><rect x="9" y="18" width="19" height="38" rx="3" fill="${RED}"/><path d="M12 37H25" stroke="${PAPER}" stroke-width="2"/>${dot(14, 24, 2.2, PAPER)}${dot(18.5, 28, 2.2, PAPER)}${dot(23, 32, 2.2, PAPER)}${dot(18.5, 46.5, 2.6, PAPER)}</g>`,
  favourite: `${shape('M22 34L14 60 24 55 30 62 34 40Z', RED)}${shape('M42 34L50 60 40 55 34 62 30 40Z', RED)}${shape('M32 3L38 8 46 7 48 15 55 19 52 26 55 34 47 37 44 45 36 42 32 47 28 42 20 45 17 37 9 34 12 26 9 19 16 15 18 7 26 8Z', GOLD)}${dot(32, 25, 12, PAPER)}${pip(1, 32, 25.5, 0.8)}`,
  quartet: [0, 1, 3, 2].map((s, i) => pip(s, 19 + (i % 2) * 26, 19 + Math.floor(i / 2) * 26, 1.15)).join(''),
  cleanSweep: `${line('M52 6L31 33', INK, 4.5)}${shape('M36 27L43 33 30 40 25 34Z', RED)}${shape('M25 33L32 40Q30 54 14 60 6 60 5 52 14 44 25 33Z', GOLD)}${line('M24 41Q20 50 12 56M20 39Q14 46 9 50', INK, 2)}`,
  headStart: `${line('M14 60V6', INK, 4)}${shape('M16 8H56L48 21 56 34H16Z', RED)}<g fill="${PAPER}">${suitIcon(2, 32, 21, 0.95)}</g>`,
  peephole: `${shape('M3 32Q32 4 61 32 32 60 3 32Z', INK)}${shape('M9 32Q32 11 55 32 32 53 9 32Z', PAPER)}${dot(32, 32, 11.5, GOLD)}${dot(32, 30, 4.5, INK)}${shape('M30 31H34L36.5 40H27.5Z', INK)}`,
  blackCat: `${shape('M10 8L25 18H39L54 8 56 36Q54 57 32 58 10 57 8 36Z', INK)}${shape('M16 30Q22 24 28 32 21 38 16 30ZM48 30Q42 24 36 32 43 38 48 30Z', GOLD)}${line('M22 28V35M42 28V35', INK, 2.4)}${shape('M29 41H35L32 45Z', RED)}${line('M32 45V48M24 47L12 45M24 50L13 52M40 47L52 45M40 50L51 52', PAPER, 1.6)}`,
  rainyDay: `${umbrella}${[[8, 44], [20, 46], [52, 44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/>`).join('')}`,
};
export const relicIcon = (id: RelicId) => `<svg viewBox="0 0 64 64" aria-hidden="true">${RELIC_ART[id]}</svg>`;

/** Curse marks are drawn in white in a 24 x 24 box, and have to read at about 12 pixels. */
const CURSE_ART: Record<CurseId, string> = {
  leaden: '<path d="M7 9H17L21 21H3ZM12 1.5A4 4 0 0 1 15.4 8H8.6A4 4 0 0 1 12 1.5Z" fill="#fff"/><circle cx="12" cy="5.4" r="1.6" fill="currentColor"/>',
  thorny: '<path d="M2 14L7 11 8 3 12 10 18 4 16.5 11 23 12 16.5 15 18 22 12 16 6 21 8 15Z" fill="#fff"/>',
  thirsty: '<path d="M12 1.5Q20 11 20 15.5A8 7.5 0 0 1 4 15.5Q4 11 12 1.5Z" fill="#fff"/><path d="M8 15.5Q8 19 12 19.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  jealous: '<path d="M1 12Q12 1 23 12 12 23 1 12Z" fill="#fff"/><circle cx="12" cy="12" r="4.4" fill="currentColor"/>',
  haunted: '<path d="M4 22V11A8 8.6 0 0 1 20 11V22L16.7 19 14.4 22 12 19 9.6 22 7.3 19Z" fill="#fff"/><circle cx="9" cy="11" r="1.9" fill="currentColor"/><circle cx="15" cy="11" r="1.9" fill="currentColor"/>',
};

const CURSED = '#54307f';
/** Goes over the front of a cursed card: a jagged border, and the curse's mark where it shows even when cards overlap. */
export function curseMark(id: CurseId): string {
  let edge = 'M0 0H100V140H0ZM5 5';
  for (let y = 5; y < 135; y += 10) edge += `L2.4 ${y + 5}L5 ${y + 10}`;
  for (let x = 5; x < 95; x += 10) edge += `L${x + 5} 137.6L${x + 10} 135`;
  for (let y = 135; y > 5; y -= 10) edge += `L97.6 ${y - 5}L95 ${y - 10}`;
  for (let x = 95; x > 5; x -= 10) edge += `L${x - 5} 2.4L${x - 10} 5`;
  const badge = `<path d="M38 2H70V21L54 28 38 21Z" fill="${CURSED}"/><svg x="45.5" y="4" width="17" height="17" viewBox="0 0 24 24" color="${CURSED}">${CURSE_ART[id]}</svg>`;
  return `<svg class="curse" viewBox="0 0 100 140" aria-hidden="true"><path d="${edge}Z" fill="${CURSED}" fill-rule="evenodd"/>${badge}<g transform="rotate(180 50 70)">${badge}</g></svg>`;
}

/** Bosses are court cards of their own, drawn in the same 100 x 140 space, from the waist up. */
function bust(robe: string, trim: string, skin: string, head: string, mouth = 'M47 54.5h6', eyes = ''): string {
  return `<path d="M14 96V74Q20 62 42 60H58Q80 62 86 74V96Z" fill="${robe}"/><path d="M40 60L50 76 60 60Z" fill="${trim}"/>
    <circle cx="50" cy="47" r="12.5" fill="${skin}"/>${eyes || `<circle cx="45.5" cy="46" r="1.5" fill="${INK}"/><circle cx="54.5" cy="46" r="1.5" fill="${INK}"/>`}
    <path d="${mouth}" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round"/>${head}`;
}
const BOSS_ART: Record<BossId, string> = {
  // A nightcap, a pinched mouth, and his money.
  miser: bust('#4d5a3c', PAPER, SKIN[0], `${shape('M36 42Q38 22 56 22 74 22 78 46 70 36 63 42 50 37 36 42Z', BLUE)}${line('M44 26Q41 32 42 39M55 22Q52 30 54 38M66 25Q63 31 66 38', PAPER, 2.4)}${dot(78, 49, 4.5, GOLD)}
    ${shape('M36 76Q50 70 64 76L70 96H30Z', '#8a5a2b')}${[[44, 74], [53, 72], [60, 76]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="${GOLD}" stroke="${INK}" stroke-width="1.3"/>`).join('')}`, 'M46 55q4-3 8 0'),
  // A helmet with the visor down.
  gatekeeper: bust('#5d6780', GOLD, '#5d6780', `${shape('M35 52Q33 28 50 27 67 28 65 52L58 64H42Z', '#8f9ab3')}${shape('M39 43H61V48H39Z', INK)}${line('M50 48V60M45 53V59M55 53V59', INK, 1.8)}
    ${shape('M47 28Q50 8 64 14 56 18 54 28Z', RED)}${line('M84 96V26', '#8a5a2b', 4)}${shape('M84 12L90 28H78Z', '#c9d0df')}`),
  // A floppy hat, splashed with colour.
  dyer: bust(BLUE, PAPER, SKIN[1], `${shape('M30 40Q30 20 52 20 76 20 72 36 70 44 62 40 48 35 30 40Z', GOLD)}${dot(43, 29, 4, RED)}${dot(56, 26, 3, BLUE)}${dot(64, 33, 3.6, '#2f7d4f')}
    ${dot(26, 80, 5, RED)}${dot(35, 88, 3.5, GOLD)}${dot(74, 78, 4.5, '#2f7d4f')}${dot(66, 88, 3, RED)}${dot(58, 51, 2.4, RED)}`, 'M46 54q4 2.5 8 0'),
  // Mouth wide open, hands cupped round it.
  heckler: bust('#7a4a92', GOLD, SKIN[3], `${shape('M36 44Q35 32 50 32T64 44Q58 38 50 38T36 44Z', '#7b3b1d')}<ellipse cx="50" cy="55" rx="5" ry="4.6" fill="${INK}"/>${shape('M46.5 57.5Q50 54.5 53.5 57.5 50 60.5 46.5 57.5Z', RED)}
    ${shape('M26 74Q28 54 40 52L42 60Q36 64 37 76Z', SKIN[3])}${shape('M74 74Q72 54 60 52L58 60Q64 64 63 76Z', SKIN[3])}`, 'M0 0', `${line('M42.5 44L47.5 46M57.5 44L52.5 46', INK, 1.6)}<circle cx="46" cy="47.8" r="1.4" fill="${INK}"/><circle cx="54" cy="47.8" r="1.4" fill="${INK}"/>`),
  // A peaked cap and an open palm.
  tollkeeper: bust('#2f7d4f', PAPER, SKIN[2], `${shape('M35 36Q34 22 50 22T65 36Z', '#1f5b3b')}${shape('M35 35H65V40Q50 36 35 40Z', INK)}${dot(50, 29, 3.4, GOLD)}
    ${shape('M43 52Q50 47 57 52 62 52 60 55 50 51 40 55 38 52 43 52Z', INK)}${shape('M28 92Q30 82 42 82H60Q66 82 62 87H50L62 90 56 96H28Z', SKIN[2])}<circle cx="56" cy="80" r="4.6" fill="${GOLD}" stroke="${INK}" stroke-width="1.3"/>`),
  // A hood, and a ring of keys.
  jailer: bust('#33314f', RED, SKIN[0], `${shape('M31 66Q28 26 50 24 72 26 69 66L61 62Q66 36 50 35 34 36 39 62Z', '#33314f')}
    <circle cx="50" cy="80" r="6.5" fill="none" stroke="${GOLD}" stroke-width="2.6"/>${line('M46 85L40 96M50 87V98M54 85L60 96', GOLD, 2.6)}${line('M40 95L44 97M50 97H54M60 95L56 97', GOLD, 2.4)}`, 'M46 55q4-2.5 8 0'),
};
export const bossPortrait = (id: BossId) =>
  `<svg viewBox="8 6 84 90" aria-hidden="true"><rect x="8" y="6" width="84" height="90" fill="#fbdcd9"/>${BOSS_ART[id]}</svg>`;

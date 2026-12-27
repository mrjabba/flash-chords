import { LETTERS, noteName, type Note } from '../logic/chords';
import { BRAVURA } from './bravura';

/** Steps count lines and spaces up from E4, the bottom line. */
export type StaffLayout = {
  heads: { step: number; shifted: boolean }[];
  /** Column 0 is nearest the notes. */
  accidentals: { step: number; alter: number; column: number }[];
  ledgers: number[];
};

const E4 = 4 * 7 + 2;
const TOP_LINE = 8;
/** Accidentals closer than this many steps would touch if stacked in one column. */
const ACCIDENTAL_ROOM = 6;

export function layoutStaff(notes: Note[]): StaffLayout {
  const steps = notes.map((n) => n.octave * 7 + LETTERS.indexOf(n.letter) - E4);

  const heads: StaffLayout['heads'] = [];
  for (const step of steps) {
    const below = heads[heads.length - 1];
    heads.push({ step, shifted: below !== undefined && !below.shifted && step - below.step === 1 });
  }

  const accidentals: StaffLayout['accidentals'] = [];
  for (let i = notes.length - 1; i >= 0; i--) {
    if (notes[i].alter === 0) continue;
    const step = steps[i];
    let column = 0;
    while (accidentals.some((a) => a.column === column && Math.abs(a.step - step) < ACCIDENTAL_ROOM)) column++;
    accidentals.push({ step, alter: notes[i].alter, column });
  }

  const ledgers: number[] = [];
  for (let s = -2; s >= Math.min(...steps); s -= 2) ledgers.push(s);
  for (let s = TOP_LINE + 2; s <= Math.max(...steps); s += 2) ledgers.push(s);

  return { heads, accidentals, ledgers };
}

const accidentalGlyph = (alter: number) =>
  alter === -2 ? BRAVURA.doubleFlat : alter === -1 ? BRAVURA.flat : alter === 1 ? BRAVURA.sharp : BRAVURA.doubleSharp;

const WIDTH = 170;
const HEADS_X = 118;
const y = (step: number) => -5 * step;
const glyph = (g: { d: string }, x: number, step: number) => `<path d="${g.d}" transform="translate(${x} ${y(step)})"/>`;
const line = (x1: number, x2: number, step: number) => `<path class="line" d="M${x1} ${y(step)}H${x2}"/>`;

export function staffSvg(notes: Note[]): string {
  const { heads, accidentals, ledgers } = layoutStaff(notes);
  const headX = (shifted: boolean) => HEADS_X + (shifted ? BRAVURA.head.w - 1 : 0);

  const columns = Math.max(-1, ...accidentals.map((a) => a.column)) + 1;
  const columnX: number[] = [];
  let left = HEADS_X - 3;
  for (let c = 0; c < columns; c++) {
    left -= Math.max(...accidentals.filter((a) => a.column === c).map((a) => accidentalGlyph(a.alter).w)) + 2;
    columnX.push(left);
  }

  const ledgerEnd = headX(heads.some((h) => h.shifted)) + BRAVURA.head.w + 4;
  return (
    `<svg class="staff" viewBox="0 -72 ${WIDTH} 100" role="img" aria-label="Notes: ${notes.map(noteName).join(', ')}">` +
    [0, 2, 4, 6, 8].map((s) => line(0, WIDTH, s)).join('') +
    ledgers.map((s) => line(HEADS_X - 4, ledgerEnd, s)).join('') +
    glyph(BRAVURA.clef, 6, 2) +
    accidentals.map((a) => glyph(accidentalGlyph(a.alter), columnX[a.column], a.step)).join('') +
    heads.map((h) => glyph(BRAVURA.head, headX(h.shifted), h.step)).join('') +
    `</svg>`
  );
}

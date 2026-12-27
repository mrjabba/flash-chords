import { expect, test } from 'vitest';
import { chordName, chordsIn, chordSize, voicing, type Card } from '../src/logic/chords';
import { layoutStaff, staffSvg } from '../src/render/staff';

const card = (root: number, quality: Card['chord']['quality'], inversion: Card['inversion'] = 0): Card => ({ chord: { root, quality }, inversion });
const layout = (c: Card) => layoutStaff(voicing(c));

test('C major sits on and around its ledger line', () => {
  expect(layout(card(0, 'maj'))).toEqual({
    heads: [-2, 0, 2].map((step) => ({ step, shifted: false })),
    accidentals: [],
    ledgers: [-2],
  });
});

test('the upper note of a second shifts right', () => {
  const { heads } = layout(card(7, '7', 3));
  expect(heads.map((h) => h.shifted)).toEqual([false, true, false, false]);
});

test('a B♯ below middle C still gets the ledger line above it', () => {
  const c = layout(card(4, 'aug', 2));
  expect(c.heads[0].step).toBe(-3);
  expect(c.ledgers).toEqual([-2]);
});

test('C dim7 staggers its three accidentals', () => {
  const { accidentals } = layout(card(0, 'dim7'));
  expect(accidentals.map((a) => a.alter).sort()).toEqual([-1, -1, -2]);
  expect(new Set(accidentals.map((a) => a.column)).size).toBe(3);
});

test('nothing collides in any chord or inversion', () => {
  for (const chord of chordsIn('all')) {
    for (let inversion = 0; inversion < chordSize(chord); inversion++) {
      const { heads, accidentals } = layout({ chord, inversion: inversion as Card['inversion'] });
      const label = `${chordName(chord)} inversion ${inversion}`;
      const plain = heads.filter((h) => !h.shifted).map((h) => h.step);
      plain.slice(1).forEach((s, i) => expect(s - plain[i], label).toBeGreaterThan(1));
      for (const a of accidentals) {
        for (const b of accidentals) {
          if (a !== b && a.column === b.column) expect(Math.abs(a.step - b.step), label).toBeGreaterThanOrEqual(6);
        }
      }
    }
  }
});

test('the drawing names its notes for screen readers', () => {
  expect(staffSvg(voicing(card(0, 'min')))).toContain('role="img" aria-label="Notes: C, E♭, G"');
});

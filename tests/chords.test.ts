import { expect, test } from 'vitest';
import { chordName, chordsIn, noteName, voicing, type Card, type Quality } from '../src/logic/chords';

const names = (root: number, quality: Quality, inversion: Card['inversion'] = 0) =>
  voicing({ chord: { root, quality }, inversion }).map(noteName);

const INTERVALS: Record<Quality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
};
const LETTERS = 'CDEFGAB';
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const INVERSIONS = [0, 1, 2, 3] as const;

test('spells by letter thirds', () => {
  expect(names(0, 'min')).toEqual(['C', 'E♭', 'G']);
  expect(names(0, 'dim7')).toEqual(['C', 'E♭', 'G♭', 'B♭♭']);
  expect(names(11, 'aug')).toEqual(['B', 'D♯', 'F♯♯']);
  expect(names(7, '7', 1)).toEqual(['B', 'D', 'F', 'G']);
});

test('black-key roots take the simpler name, flat on a tie', () => {
  expect(chordName({ root: 6, quality: '7' })).toBe('F♯7');
  expect(chordName({ root: 6, quality: 'maj' })).toBe('G♭');
  expect(chordName({ root: 1, quality: 'm7b5' })).toBe('C♯m7(♭5)');
  expect(chordName({ root: 3, quality: 'aug' })).toBe('E♭aug');
});

test('names every quality', () => {
  const qualities = Object.keys(INTERVALS) as Quality[];
  expect(new Set(qualities.map((quality) => chordName({ root: 0, quality })))).toEqual(
    new Set(['C', 'Cm', 'Cdim', 'Caug', 'C7', 'Cmaj7', 'Cm7', 'Cm7(♭5)', 'Cdim7']),
  );
});

test('sets hold 24 and 108 chords', () => {
  expect(chordsIn('basic')).toHaveLength(24);
  expect(chordsIn('all')).toHaveLength(108);
});

test('every chord and inversion: right pitches, letters a third apart, fits C4 to B5', () => {
  for (const chord of chordsIn('all')) {
    const intervals = INTERVALS[chord.quality];
    const pcs = intervals.map((i) => (chord.root + i) % 12);
    for (const inversion of INVERSIONS.slice(0, intervals.length)) {
      const notes = voicing({ chord, inversion });
      const midis = notes.map((n) => n.midi);
      const label = `${chordName(chord)} inversion ${inversion}`;
      expect(midis.map((m) => m % 12), label).toEqual([...pcs.slice(inversion), ...pcs.slice(0, inversion)]);
      expect(midis, label).toEqual([...new Set(midis)].sort((a, b) => a - b));
      expect(midis[0], label).toBeGreaterThanOrEqual(60);
      expect(midis[0], label).toBeLessThanOrEqual(71);
      expect(midis[midis.length - 1], label).toBeLessThanOrEqual(83);
      for (const n of notes) {
        expect(n.midi, label).toBe(12 * (n.octave + 1) + NATURAL[LETTERS.indexOf(n.letter)] + n.alter);
      }
      if (inversion === 0) {
        const first = LETTERS.indexOf(notes[0].letter);
        expect(notes.map((n) => n.letter), label).toEqual(notes.map((_, i) => LETTERS[(first + 2 * i) % 7]));
      }
    }
  }
});

test('octave follows the letter: a C♭ sounding as B4 is C♭5', () => {
  const [lowest] = voicing({ chord: { root: 1, quality: '7' }, inversion: 3 });
  expect(lowest).toEqual({ midi: 71, letter: 'C', alter: -1, octave: 5 });
});

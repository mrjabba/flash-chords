export type Quality = 'maj' | 'min' | 'dim' | 'aug' | '7' | 'maj7' | 'm7' | 'm7b5' | 'dim7';
export type ChordSet = 'basic' | 'all';
/** `root` is a pitch class, C = 0. */
export type Chord = { root: number; quality: Quality };
export type Card = { chord: Chord; inversion: 0 | 1 | 2 | 3 };
/** `midi` is the sounding pitch (C4 = 60); letter, alter and octave are how it is written. */
export type Note = { midi: number; letter: string; alter: number; octave: number };

type Tone = Pick<Note, 'letter' | 'alter'>;

const QUALITIES: Record<Quality, { suffix: string; intervals: number[] }> = {
  maj: { suffix: '', intervals: [0, 4, 7] },
  min: { suffix: 'm', intervals: [0, 3, 7] },
  dim: { suffix: 'dim', intervals: [0, 3, 6] },
  aug: { suffix: 'aug', intervals: [0, 4, 8] },
  '7': { suffix: '7', intervals: [0, 4, 7, 10] },
  maj7: { suffix: 'maj7', intervals: [0, 4, 7, 11] },
  m7: { suffix: 'm7', intervals: [0, 3, 7, 10] },
  m7b5: { suffix: 'm7(♭5)', intervals: [0, 3, 6, 10] },
  dim7: { suffix: 'dim7', intervals: [0, 3, 6, 9] },
};
const BASIC: Quality[] = ['maj', 'min'];

export const LETTERS = 'CDEFGAB';
const NATURAL = [0, 2, 4, 5, 7, 9, 11];

export const INVERSION_LABEL: readonly string[] = ['Root position', '1st inversion', '2nd inversion', '3rd inversion'];

export function chordsIn(set: ChordSet): Chord[] {
  const qualities = set === 'basic' ? BASIC : (Object.keys(QUALITIES) as Quality[]);
  return qualities.flatMap((quality) => Array.from({ length: 12 }, (_, root) => ({ root, quality })));
}

export const chordSize = (c: Chord): number => QUALITIES[c.quality].intervals.length;

/** Signed distance from a natural letter to a pitch class, in -6..5. */
const alterFor = (letter: number, pc: number): number => ((pc - NATURAL[letter] + 18) % 12) - 6;

/** Stack letter thirds on each possible root letter and keep the spelling with the fewest accidentals. */
function spell({ root, quality }: Chord): Tone[] {
  let best: Tone[] = [];
  let bestCost = Infinity;
  // Letters run high to low so the flat root (the higher letter) is met first and wins a tie.
  for (let first = 6; first >= 0; first--) {
    // A white-key root keeps its own letter; only black keys have two names to choose from.
    if (Math.abs(alterFor(first, root)) !== (NATURAL.includes(root) ? 0 : 1)) continue;
    const tones = QUALITIES[quality].intervals.map((interval, i) => {
      const letter = (first + 2 * i) % 7;
      return { letter: LETTERS[letter], alter: alterFor(letter, (root + interval) % 12) };
    });
    const cost = tones.reduce((sum, t) => sum + Math.abs(t.alter), 0);
    if (cost < bestCost) [best, bestCost] = [tones, cost];
  }
  return best;
}

export const noteName = (n: Tone): string => n.letter + (n.alter < 0 ? '♭' : '♯').repeat(Math.abs(n.alter));

export const chordName = (c: Chord): string => noteName(spell(c)[0]) + QUALITIES[c.quality].suffix;

/** Close position, ascending, with the lowest note between C4 and B4. */
export function voicing({ chord, inversion }: Card): Note[] {
  const tones = spell(chord);
  const { intervals } = QUALITIES[chord.quality];
  let floor = 60;
  return tones.map((_, i) => {
    const k = (i + inversion) % tones.length;
    const pc = (chord.root + intervals[k]) % 12;
    const midi = floor + ((pc - floor + 120) % 12);
    floor = midi + 1;
    return { midi, ...tones[k], octave: Math.floor((midi - tones[k].alter) / 12) - 1 };
  });
}

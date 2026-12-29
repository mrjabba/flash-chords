import { chordSize, voicing, type Card } from './chords';

/** Right means exactly the chord's note names, in any octave, with the asked-for note lowest. Inverted means only the lowest is off. */
export function judge(notes: Iterable<number>, card: Card): 'incomplete' | 'right' | 'inverted' | 'wrong' {
  const played = [...notes];
  const pcs = new Set(played.map((n) => n % 12));
  if (pcs.size < chordSize(card.chord)) return 'incomplete';
  const want = voicing(card).map((n) => n.midi % 12);
  if (pcs.size !== want.length || !want.every((pc) => pcs.has(pc))) return 'wrong';
  return Math.min(...played) % 12 === want[0] ? 'right' : 'inverted';
}

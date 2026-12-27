import { chordSize, voicing, type Card } from './chords';

/** Right means exactly the chord's note names, in any octave, with the asked-for note lowest. */
export function judge(notes: Iterable<number>, card: Card): 'incomplete' | 'right' | 'wrong' {
  const played = [...notes];
  const pcs = new Set(played.map((n) => n % 12));
  if (pcs.size < chordSize(card.chord)) return 'incomplete';
  const want = voicing(card).map((n) => n.midi % 12);
  const right = pcs.size === want.length && want.every((pc) => pcs.has(pc)) && Math.min(...played) % 12 === want[0];
  return right ? 'right' : 'wrong';
}

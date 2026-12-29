import { chordsIn, chordSize, type Card, type Chord, type ChordSet } from './chords';

export type RoundLength = '10' | '20' | '1min' | '5min';
/** A timed round deals three cards a second, more than anyone can play. */
export const ROUNDS: Record<RoundLength, { label: string; cards: number; seconds: number | null }> = {
  '10': { label: '10 cards', cards: 10, seconds: null },
  '20': { label: '20 cards', cards: 20, seconds: null },
  '1min': { label: '1 min', cards: 180, seconds: 60 },
  '5min': { label: '5 min', cards: 900, seconds: 300 },
};
const RETURN_AFTER = 4;

export type Round = {
  queue: { card: Card; retry: boolean }[];
  total: number;
  score: number;
  streak: number;
  firstTry: number;
  missed: Card[];
};

export function deal(set: ChordSet, inversions: boolean, count: number, rng: () => number = Math.random): Card[] {
  let pool = chordsIn(set);
  let last: Chord | undefined;
  return Array.from({ length: count }, () => {
    // Reshuffle without the chord just dealt, so it never comes twice running.
    if (pool.length === 0) pool = chordsIn(set).filter((c) => c.root !== last?.root || c.quality !== last.quality);
    const [chord] = pool.splice(Math.floor(rng() * pool.length), 1);
    last = chord;
    const inversion = inversions ? Math.floor(rng() * chordSize(chord)) : 0;
    return { chord, inversion: inversion as Card['inversion'] };
  });
}

export const newRound = (cards: Card[]): Round => ({
  queue: cards.map((card) => ({ card, retry: false })),
  total: cards.length,
  score: 0,
  streak: 0,
  firstTry: 0,
  missed: [],
});

export function right(r: Round, seconds: number): Round {
  const [{ retry }, ...queue] = r.queue;
  if (retry) return { ...r, queue, score: r.score + 25 };
  const speed = Math.round(50 * Math.max(0, 1 - seconds / 10));
  const points = 100 + speed + 10 * Math.min(r.streak, 5);
  return { ...r, queue, score: r.score + points, streak: r.streak + 1, firstTry: r.firstTry + 1 };
}

export function miss(r: Round): Round {
  const [{ card }, ...queue] = r.queue;
  queue.splice(RETURN_AFTER, 0, { card, retry: true });
  return { ...r, queue, streak: 0, missed: r.missed.includes(card) ? r.missed : [...r.missed, card] };
}

export const attempted = (r: Round): number => r.firstTry + r.missed.length;

export const accuracy = (r: Round): number => Math.round((100 * r.firstTry) / Math.max(1, attempted(r)));

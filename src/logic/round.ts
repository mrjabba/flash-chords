import { chordsIn, chordSize, type Card, type ChordSet } from './chords';

export const ROUND_SIZE = 20;
const RETURN_AFTER = 4;

export type Round = {
  queue: { card: Card; retry: boolean }[];
  total: number;
  score: number;
  streak: number;
  firstTry: number;
  missed: Card[];
};

export function deal(set: ChordSet, inversions: boolean, rng: () => number = Math.random): Card[] {
  const pool = chordsIn(set);
  return Array.from({ length: ROUND_SIZE }, () => {
    const [chord] = pool.splice(Math.floor(rng() * pool.length), 1);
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

export const accuracy = (r: Round): number => Math.round((100 * r.firstTry) / r.total);

import { expect, test } from 'vitest';
import { chordsIn, type Card } from '../src/logic/chords';
import { accuracy, deal, miss, newRound, right, ROUND_SIZE, type Round } from '../src/logic/round';

const cards: Card[] = chordsIn('basic').slice(0, ROUND_SIZE).map((chord) => ({ chord, inversion: 0 }));
const r = newRound(cards);
const rightTimes = (round: Round, n: number, seconds: number): Round =>
  n === 0 ? round : rightTimes(right(round, seconds), n - 1, seconds);

test('a first-try card earns 100 plus up to 50 for speed', () => {
  expect(right(r, 0).score).toBe(150);
  expect(right(r, 5).score).toBe(125);
  expect(right(r, 60).score).toBe(100);
});

test('the streak bonus grows by 10 and stops at 50', () => {
  expect(rightTimes(r, 2, 60).score).toBe(210);
  expect(rightTimes(r, 20, 0).score).toBe(3850);
});

test('a miss breaks the streak, scores nothing, and returns four cards later', () => {
  const before = rightTimes(r, 3, 0);
  const after = miss(before);
  expect(after.streak).toBe(0);
  expect(after.score).toBe(before.score);
  expect(after.queue[4]).toEqual({ card: before.queue[0].card, retry: true });
  expect(after.queue).toHaveLength(before.queue.length);
});

test('a missed last card stays in the queue', () => {
  expect(miss(rightTimes(r, 19, 0)).queue).toEqual([{ card: cards[19], retry: true }]);
});

test('a returning card earns 25 and leaves streak and first tries alone', () => {
  const retryUp = rightTimes(miss(r), 4, 0);
  expect(retryUp.queue[0].retry).toBe(true);
  const after = right(retryUp, 0);
  expect(after.score - retryUp.score).toBe(25);
  expect(after.streak).toBe(4);
  expect(after.firstTry).toBe(4);
});

test('a card missed twice is listed once', () => {
  expect(miss(rightTimes(miss(r), 4, 0)).missed).toEqual([cards[0]]);
});

test('accuracy counts first tries', () => {
  expect(accuracy(rightTimes(miss(r), 20, 0))).toBe(95);
});

test('deals 20 different chords in root position when inversions are off', () => {
  const dealt = deal('all', false);
  expect(new Set(dealt.map((c) => `${c.chord.root} ${c.chord.quality}`)).size).toBe(ROUND_SIZE);
  expect(dealt.every((c) => c.inversion === 0)).toBe(true);
});

test('deals every inversion, and a 3rd only for four-note chords', () => {
  const dealt = Array.from({ length: 200 }, () => deal('all', true)).flat();
  expect(new Set(dealt.map((c) => c.inversion))).toEqual(new Set([0, 1, 2, 3]));
  const thirds = dealt.filter((c) => c.inversion === 3).map((c) => c.chord.quality);
  expect(thirds.filter((q) => ['maj', 'min', 'dim', 'aug'].includes(q))).toEqual([]);
});

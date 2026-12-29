import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Card } from '../src/logic/chords';
import { ANSWER_MS, createSession, SETTLE_MS, TIMED_ANSWER_MS } from '../src/logic/session';

const C: Card = { chord: { root: 0, quality: 'maj' }, inversion: 0 };
const C1: Card = { chord: { root: 0, quality: 'maj' }, inversion: 1 };
const F: Card = { chord: { root: 5, quality: 'maj' }, inversion: 0 };
const G: Card = { chord: { root: 7, quality: 'maj' }, inversion: 0 };
const KEYS = { C: [60, 64, 67], F: [65, 69, 72], G: [67, 71, 74], bad: [60, 63, 67] };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const start = (...cards: Card[]) => begin(null, cards);
const timed = (...cards: Card[]) => begin(60, cards);

function begin(seconds: number | null, cards: Card[]) {
  const onChange = vi.fn();
  const onAnswer = vi.fn();
  const s = createSession({ cards, seconds, now: () => Date.now(), onChange, onAnswer });
  const press = (notes: number[]) => notes.forEach((n) => s.down(n));
  const release = (notes: number[]) => notes.forEach((n) => s.up(n));
  const play = (notes: number[]) => {
    press(notes);
    vi.advanceTimersByTime(SETTLE_MS);
    release(notes);
  };
  return { s, onChange, onAnswer, press, release, play };
}

test('a right chord scores, shows the answer, and advances after 1 s', () => {
  const { s, play, onAnswer } = start(C, F);
  play(KEYS.C);
  expect(s.view()).toMatchObject({ card: C, side: 'answer', verdict: 'right', round: { score: 150 } });
  vi.advanceTimersByTime(ANSWER_MS - 1);
  expect(s.view().card).toBe(C);
  vi.advanceTimersByTime(1);
  expect(s.view()).toMatchObject({ card: F, side: 'question', verdict: null });
  expect(onAnswer).not.toHaveBeenCalled();
});

test('answer time runs until the chord goes down, not through the wait', () => {
  const { s, play } = start(C, F);
  vi.advanceTimersByTime(5000);
  play(KEYS.C);
  expect(s.view().round.score).toBe(125);
});

test('answer time restarts for each card', () => {
  const { s, play } = start(C, F);
  play(KEYS.C);
  vi.advanceTimersByTime(ANSWER_MS);
  play(KEYS.F);
  expect(s.view().round.score).toBe(150 + 160);
});

test('does not advance while a key is still held', () => {
  const { s, press, release } = start(C, F);
  press(KEYS.C);
  vi.advanceTimersByTime(SETTLE_MS + ANSWER_MS * 3);
  release([60, 64]);
  expect(s.view().card).toBe(C);
  release([67]);
  expect(s.view().card).toBe(F);
});

test('a late bass note inside 80 ms counts', () => {
  const { s, press } = start(C1, F);
  press(KEYS.C);
  vi.advanceTimersByTime(SETTLE_MS / 2);
  press([52]);
  vi.advanceTimersByTime(SETTLE_MS / 2);
  expect(s.view().verdict).toBe('right');
});

test('a staccato chord released after 20 ms is still judged', () => {
  const { s, press, release } = start(C, F);
  press(KEYS.C);
  vi.advanceTimersByTime(20);
  release(KEYS.C);
  vi.advanceTimersByTime(SETTLE_MS);
  expect(s.view().verdict).toBe('right');
  vi.advanceTimersByTime(ANSWER_MS);
  expect(s.view().card).toBe(F);
});

test('notes pressed one at a time and held are judged together', () => {
  const { s, press } = start(C, F);
  for (const n of KEYS.C) {
    press([n]);
    vi.advanceTimersByTime(500);
  }
  expect(s.view().verdict).toBe('right');
});

test('keys held over from the last chord are not judged', () => {
  const { s, press, release, play } = start(C, F);
  press(KEYS.bad);
  vi.advanceTimersByTime(SETTLE_MS);
  release([63]);
  press([64]);
  vi.advanceTimersByTime(SETTLE_MS);
  expect(s.view()).toMatchObject({ verdict: 'wrong', lit: [60, 64, 67] });
  release(KEYS.C);
  play(KEYS.C);
  expect(s.view().verdict).toBe('replayed');
});

test('a miss waits for a correct replay, which scores nothing, and the card returns', () => {
  const { s, play, onAnswer } = start(C, F);
  play(KEYS.bad);
  expect(s.view()).toMatchObject({ side: 'answer', verdict: 'wrong', round: { missed: [C] } });
  expect(onAnswer.mock.calls).toEqual([[C]]);
  vi.advanceTimersByTime(60_000);
  expect(s.view().card).toBe(C);
  play(KEYS.C);
  expect(s.view()).toMatchObject({ verdict: 'replayed', round: { score: 0 } });
  vi.advanceTimersByTime(ANSWER_MS);
  expect(s.view().card).toBe(F);
  play(KEYS.F);
  vi.advanceTimersByTime(ANSWER_MS);
  expect(s.view().card).toBe(C);
});

test('a wrong replay stays on the answer without a second miss', () => {
  const { s, play, onAnswer } = start(C, F);
  play(KEYS.bad);
  play(KEYS.bad);
  expect(s.view()).toMatchObject({ side: 'answer', verdict: 'wrong' });
  expect(s.view().round.queue).toHaveLength(2);
  expect(onAnswer).toHaveBeenCalledTimes(1);
});

test('reveal counts as a miss and calls onAnswer once', () => {
  const { s, onAnswer } = start(C, F);
  s.reveal();
  s.reveal();
  expect(s.view()).toMatchObject({ side: 'answer', verdict: 'shown', round: { missed: [C], streak: 0 } });
  expect(onAnswer.mock.calls).toEqual([[C]]);
});

test('reveal while keys are down waits for release before judging the replay', () => {
  const { s, press, release, play } = start(C, F);
  press([60, 64]);
  s.reveal();
  press([67]);
  vi.advanceTimersByTime(SETTLE_MS);
  expect(s.view().verdict).toBe('shown');
  release(KEYS.C);
  play(KEYS.C);
  expect(s.view().verdict).toBe('replayed');
});

test('clicks toggle, judge without delay, and clear', () => {
  const { s } = start(C, F);
  s.click(61);
  expect(s.view().lit).toEqual([61]);
  s.click(61);
  KEYS.C.forEach((n) => s.click(n));
  expect(s.view()).toMatchObject({ verdict: 'right', lit: [] });
  vi.advanceTimersByTime(ANSWER_MS);
  expect(s.view().card).toBe(F);
});

test('releaseAll during a lock lets the round go on', () => {
  const { s, press } = start(C, F);
  press(KEYS.C);
  vi.advanceTimersByTime(SETTLE_MS + ANSWER_MS);
  expect(s.view().card).toBe(C);
  s.releaseAll();
  expect(s.view()).toMatchObject({ card: F, lit: [] });
});

test('dispose during either wait stops all further onChange calls', () => {
  const settling = start(C, F);
  settling.press(KEYS.C);
  const waiting = start(C, F);
  waiting.play(KEYS.C);
  for (const { s, onChange } of [settling, waiting]) {
    s.dispose();
    onChange.mockClear();
    s.down(60);
    vi.advanceTimersByTime(10_000);
    expect(onChange).not.toHaveBeenCalled();
  }
});

test('clearing the last card sets done', () => {
  const { s, play, onChange } = start(G);
  play(KEYS.G);
  expect(s.view().done).toBe(false);
  vi.advanceTimersByTime(ANSWER_MS);
  expect(s.view()).toMatchObject({ done: true, round: { queue: [], firstTry: 1 } });
  onChange.mockClear();
  play(KEYS.G);
  s.reveal();
  expect(onChange).not.toHaveBeenCalled();
});

test('the right notes in the wrong order are one miss, and each try says what was wrong with it', () => {
  const { s, play, onAnswer } = start(C, F);
  play([64, 67, 72]);
  expect(s.view()).toMatchObject({ side: 'answer', verdict: 'inverted', round: { score: 0, missed: [C] } });
  play(KEYS.bad);
  expect(s.view().verdict).toBe('wrong');
  play([64, 67, 72]);
  expect(s.view()).toMatchObject({ verdict: 'inverted', round: { missed: [C] } });
  expect(onAnswer).toHaveBeenCalledTimes(1);
  play(KEYS.C);
  expect(s.view().verdict).toBe('replayed');
});

test('a timed round counts down in whole seconds, and a card round has no clock', () => {
  const { s } = timed(C, F);
  expect(s.secondsLeft()).toBe(60);
  vi.advanceTimersByTime(1001);
  expect(s.secondsLeft()).toBe(59);
  expect(start(C).s.secondsLeft()).toBeNull();
});

test('time up ends the round, and an unfinished chord does not count', () => {
  const { s, press, onChange } = timed(C, F);
  vi.advanceTimersByTime(59_000);
  press([60, 64]);
  vi.advanceTimersByTime(1000);
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ done: true }));
  expect(s.secondsLeft()).toBe(0);
  press([67]);
  vi.advanceTimersByTime(5000);
  expect(s.view()).toMatchObject({ done: true, round: { score: 0, missed: [] } });
});

test('a chord complete just before zero still counts', () => {
  const { s, press } = timed(C, F);
  vi.advanceTimersByTime(59_950);
  press(KEYS.C);
  vi.advanceTimersByTime(50);
  expect(s.view().done).toBe(false);
  vi.advanceTimersByTime(SETTLE_MS - 50);
  expect(s.view()).toMatchObject({ done: true, round: { firstTry: 1, score: 100 } });
});

test('time up while an answer is showing ends the round once', () => {
  const { s, play, onChange } = timed(C, F);
  vi.advanceTimersByTime(59_800);
  play(KEYS.C);
  vi.advanceTimersByTime(5000);
  expect(s.view().done).toBe(true);
  expect(onChange.mock.calls.filter(([v]) => v.done)).toHaveLength(1);
});

test('a timed round moves on sooner, but still waits for release', () => {
  const { s, press, release, play } = timed(C, F, G);
  play(KEYS.C);
  vi.advanceTimersByTime(TIMED_ANSWER_MS);
  expect(s.view().card).toBe(F);
  press(KEYS.F);
  vi.advanceTimersByTime(SETTLE_MS + TIMED_ANSWER_MS * 3);
  expect(s.view().card).toBe(F);
  release(KEYS.F);
  expect(s.view().card).toBe(G);
});

test('leaving a timed round stops its clock', () => {
  const { s, onChange } = timed(C, F);
  vi.advanceTimersByTime(10_000);
  s.dispose();
  vi.advanceTimersByTime(60_000);
  expect(onChange).not.toHaveBeenCalled();
});

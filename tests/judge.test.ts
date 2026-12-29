import { expect, test } from 'vitest';
import type { Card } from '../src/logic/chords';
import { judge } from '../src/logic/judge';

const g7first: Card = { chord: { root: 7, quality: '7' }, inversion: 1 };
const cMajor: Card = { chord: { root: 0, quality: 'maj' }, inversion: 0 };

test('waits for as many note names as the chord has', () => {
  expect(judge([], cMajor)).toBe('incomplete');
  expect(judge([59, 62, 65], g7first)).toBe('incomplete');
  expect(judge([60, 72, 84], cMajor)).toBe('incomplete');
});

test('accepts any octave and doubling when the lowest note is right', () => {
  expect(judge([59, 62, 65, 67], g7first)).toBe('right');
  expect(judge([67, 65, 62, 59], g7first)).toBe('right');
  expect(judge([35, 47, 62, 65, 67, 79], g7first)).toBe('right');
});

test('tells the right notes in the wrong order from wrong notes', () => {
  expect(judge([55, 59, 62, 65], g7first)).toBe('inverted');
  expect(judge([64, 67, 72], cMajor)).toBe('inverted');
});

test('rejects extra and wrong notes', () => {
  expect(judge([59, 62, 65, 67, 69], g7first)).toBe('wrong');
  expect(judge([60, 63, 67], cMajor)).toBe('wrong');
});

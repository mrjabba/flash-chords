import { expect, test } from 'vitest';
import type { Card } from '../src/logic/chords';
import { miss, newRound, right } from '../src/logic/round';
import { clock, midiText, position, summary, verdictText } from '../src/ui/app';

const g7: Card = { chord: { root: 7, quality: '7' }, inversion: 1 };
const c: Card = { chord: { root: 0, quality: 'maj' }, inversion: 0 };
const bFlatMinor: Card = { chord: { root: 10, quality: 'min' }, inversion: 1 };

test('says in words how the answer went', () => {
  expect(verdictText('right', c)).toBe('✓ Correct');
  expect(verdictText('wrong', c)).toBe('✗ Not quite. Play it to go on.');
  expect(verdictText('shown', c)).toBe('Play it to go on.');
  expect(verdictText('replayed', c)).toBe("✓ That's it");
  expect(verdictText(null, c)).toBe('');
  expect(verdictText('inverted', c)).toBe('✗ Right notes, but C should be lowest. Play it to go on.');
  expect(verdictText('inverted', bFlatMinor)).toBe('✗ Right notes, but D♭ should be lowest. Play it to go on.');
});

test('titles the round by where the score ranked', () => {
  const r = newRound([c]);
  expect(summary(r, 1, false).title).toBe('New best');
  expect(summary(r, 2, false).title).toBe('Top five');
  expect(summary(r, 5, false).title).toBe('Top five');
  expect(summary(r, null, false).title).toBe('Round complete');
});

test('lists missed chords, with the position only in inversion rounds', () => {
  const r = miss(miss(newRound([g7, c])));
  expect(summary(r, null, true).missed).toEqual(['G7, 1st inversion', 'C, Root position']);
  expect(summary(miss(newRound([c])), null, false).missed).toEqual(['C']);
});

test('the position counts the card on screen, never past the total', () => {
  const r = newRound([g7, c]);
  expect(position(r, null)).toBe(1);
  expect(position(right(r, 1), 'right')).toBe(1);
  expect(position(right(r, 1), null)).toBe(2);
  expect(position(miss(r), 'wrong')).toBe(1);
  expect(position(right(right(r, 1), 1), 'right')).toBe(2);
});

test('explains the keyboard connection', () => {
  expect(midiText(null, [])).toBe('Not connected');
  expect(midiText('ready', ['Roland'])).toBe('Connected: Roland');
  expect(midiText('ready', [])).toBe('No keyboard found. Plug one in and it will connect.');
  expect(midiText('unsupported', [])).toBe("This browser can't use a MIDI keyboard. Click the keys instead, or open this page in Chrome.");
  expect(midiText('denied', [])).toBe("MIDI is blocked for this page. Allow it in the browser's site settings.");
});

test('writes the clock as minutes and seconds', () => {
  expect([300, 60, 42, 5, 0].map(clock)).toEqual(['5:00', '1:00', '0:42', '0:05', '0:00']);
});

test('a chord missed as two separate cards is listed once', () => {
  const r = miss(miss(newRound([c, { ...c }])));
  expect(r.missed).toHaveLength(2);
  expect(summary(r, null, false).missed).toEqual(['C']);
});

test('an unranked timed round says the time ran out', () => {
  expect(summary(newRound([c]), null, false, true).title).toBe("Time's up");
  expect(summary(newRound([c]), 1, false, true).title).toBe('New best');
});

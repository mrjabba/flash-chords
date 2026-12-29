// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { chordName, chordsIn, voicing } from '../src/logic/chords';
import { loadSave } from '../src/logic/save';
import { ANSWER_MS, SETTLE_MS, TIMED_ANSWER_MS } from '../src/logic/session';
import { mountApp } from '../src/ui/app';

const input = { id: 'a', name: 'Piano', state: 'connected', onmidimessage: null as ((e: { data: Uint8Array }) => void) | null };
const access = { inputs: new Map([['a', input]]), onstatechange: null as (() => void) | null };
let root: HTMLElement;

const text = (selector: string) => root.querySelector(selector)?.textContent;
const click = (selector: string) => root.querySelector<HTMLElement>(selector)?.click();
const send = (...bytes: number[]) => input.onmidimessage?.({ data: new Uint8Array(bytes) });
const down = (notes: number[]) => notes.forEach((n) => send(0x90, n, 80));
const up = (notes: number[]) => notes.forEach((n) => send(0x80, n, 0));
const answer = () => {
  const chord = chordsIn('basic').find((c) => chordName(c) === text('#chord'));
  if (!chord) throw new Error('no chord on screen');
  return voicing({ chord, inversion: 0 }).map((n) => n.midi);
};
const playRight = (wait: number) => {
  const notes = answer();
  down(notes);
  vi.advanceTimersByTime(SETTLE_MS);
  up(notes);
  vi.advanceTimersByTime(wait);
};
/** Leave the round that beforeEach started and start one of another length. */
const restart = (length: string) => {
  click('#quit');
  click(`input[name="length"][value="${length}"]`);
  root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
};
const allScores = () => loadSave(localStorage).scores;
const scores = () => loadSave(localStorage).scores['simple-basic'];

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no samples in tests')));
  // Node has its own localStorage, which hides the test page's and needs a file to work.
  const stored = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
  input.state = 'connected';
  Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => access, configurable: true });
  root = document.createElement('div');
  document.body.replaceChildren(root);
  mountApp(root);
  click('#connect');
  await vi.advanceTimersByTimeAsync(0);
  root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
});
afterEach(() => {
  click('#quit');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a late note counts, and the next card waits for release', () => {
  const notes = answer();
  down(notes.slice(0, 2));
  vi.advanceTimersByTime(300);
  down(notes.slice(2));
  vi.advanceTimersByTime(SETTLE_MS + ANSWER_MS * 2);
  expect(text('#verdict')).toBe('✓ Correct');
  up(notes);
  expect(text('#verdict')).toBe('');
  expect(text('#position')).toBe('2 of 20');
});

test('unplugging says so, keeps saying so, and lets the round go on', () => {
  down(answer());
  vi.advanceTimersByTime(SETTLE_MS + ANSWER_MS);
  input.state = 'disconnected';
  access.onstatechange?.();
  access.onstatechange?.(); // browsers report the input and output ports separately
  expect(text('#notice')).toBe('Keyboard disconnected. You can click the keys.');
  expect(text('#position')).toBe('2 of 20');
  input.state = 'connected';
  access.onstatechange?.();
  expect(text('#notice')).toBe('');
});

test('quitting saves no score', () => {
  down(answer());
  vi.advanceTimersByTime(SETTLE_MS);
  click('#quit');
  vi.advanceTimersByTime(ANSWER_MS * 2);
  expect(scores()).toEqual([]);
  expect(root.querySelector('.start')).not.toBeNull();
});

test('a finished round saves one score', () => {
  for (let i = 0; i < 20; i++) playRight(ANSWER_MS);
  expect(text('h1')).toBe('New best');
  expect(root.textContent).toContain('20 of 20 right first time (100%)');
  expect(scores()).toMatchObject([{ score: 3850, accuracy: 100 }]);
});

test('a round without inversions asks for root position and says which note belongs lowest', () => {
  expect(text('#inversion')).toBe('Root position');
  expect(root.querySelector<HTMLElement>('#inversion')?.hidden).toBe(false);
  const [low, ...rest] = answer();
  down([...rest, low + 12]);
  vi.advanceTimersByTime(SETTLE_MS);
  expect(text('#verdict')).toMatch(/^✗ Right notes, but [A-G][♭♯]? should be lowest\. Play it to go on\.$/);
});

test('a 10-card round keeps its own high scores', () => {
  restart('10');
  expect(text('#position')).toBe('1 of 10');
  for (let i = 0; i < 10; i++) playRight(ANSWER_MS);
  expect(text('h1')).toBe('New best');
  expect(allScores()['simple-basic-10']).toMatchObject([{ score: 1850, accuracy: 100 }]);
  expect(scores()).toEqual([]);
  click('#change');
  expect(root.querySelector<HTMLInputElement>('input[name="length"][value="10"]')?.checked).toBe(true);
  expect(text('#scores')).toContain('1,850');
});

test('a timed round counts down, ends at zero and keeps its own high scores', () => {
  restart('1min');
  expect(text('#position')).toBe('1:00');
  vi.advanceTimersByTime(1200);
  expect(text('#position')).toBe('0:59');
  playRight(TIMED_ANSWER_MS);
  expect(text('#verdict')).toBe('');
  vi.advanceTimersByTime(60_000);
  expect(text('h1')).toBe('New best');
  expect(root.textContent).toContain('1 of 1 right first time (100%)');
  expect(allScores()['simple-basic-1min']).toHaveLength(1);
  expect(scores()).toEqual([]);
});

test('a timed round with nothing played saves nothing and claims nothing', () => {
  restart('1min');
  vi.advanceTimersByTime(60_000);
  expect(text('h1')).toBe("Time's up");
  expect(root.textContent).toContain('No chords played this time.');
  expect(root.textContent).not.toContain('every chord');
  expect(allScores()['simple-basic-1min']).toEqual([]);
});

test('quitting a timed round leaves the next one its full time', () => {
  restart('1min');
  vi.advanceTimersByTime(30_000);
  restart('1min');
  vi.advanceTimersByTime(40_000);
  expect(text('#position')).toBe('0:20');
});

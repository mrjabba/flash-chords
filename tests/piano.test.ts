import { expect, test } from 'vitest';
import { ontoPiano, pianoHtml } from '../src/render/piano';

test('draws two octaves of labelled buttons', () => {
  const html = pianoHtml();
  expect(html.match(/<button/g)).toHaveLength(24);
  expect(html.match(/class="key black"/g)).toHaveLength(10);
  expect(html).toContain('aria-label="C4"');
  expect(html).toContain('aria-label="C sharp 4"');
  expect(html).toContain('aria-label="B5"');
});

test('keys on the drawn piano light where they are', () => {
  expect(ontoPiano([])).toEqual([]);
  expect(ontoPiano([64, 67, 72])).toEqual([64, 67, 72]);
  expect(ontoPiano([79, 83])).toEqual([79, 83]);
});

test('a chord played elsewhere keeps its shape and its lowest note', () => {
  expect(ontoPiano([40, 43, 48])).toEqual([64, 67, 72]);
  expect(ontoPiano([88, 91, 96])).toEqual([64, 67, 72]);
});

test('a two-handed spread folds the top onto the piano', () => {
  expect(ontoPiano([36, 64, 67, 72])).toEqual([60, 72, 76, 79]);
});

import { expect, test } from 'vitest';
import { addScore, loadSave, openStorage, storeSave, tableKey, type Entry } from '../src/logic/save';

const entry = (score: number, date = '2026-12-27T12:00:00.000Z'): Entry => ({ score, accuracy: 90, date });
const holding = (text: string | null) => ({ getItem: () => text });
const fresh = () => loadSave(null);

test('each combination of length, inversions and chord set has its own table', () => {
  expect(tableKey({ length: '20', inversions: false, set: 'basic', sound: true })).toBe('simple-basic');
  expect(tableKey({ length: '5min', inversions: true, set: 'all', sound: true })).toBe('complex-all-5min');
  const keys = (['10', '20', '1min', '5min'] as const).flatMap((length) =>
    [false, true].flatMap((inversions) => (['basic', 'all'] as const).map((set) => tableKey({ length, inversions, set, sound: true }))),
  );
  expect(new Set(keys).size).toBe(16);
  expect(Object.keys(fresh().scores).sort()).toEqual(keys.sort());
});

test('keeps the best five, highest first, in one table only', () => {
  let data = fresh();
  for (const s of [300, 500, 100, 400, 200]) ({ data } = addScore(data, 'simple-basic', entry(s)));
  expect(data.scores['simple-basic'].map((e) => e.score)).toEqual([500, 400, 300, 200, 100]);
  expect(addScore(data, 'simple-basic', entry(50)).rank).toBeNull();
  const best = addScore(data, 'simple-basic', entry(600));
  expect(best.rank).toBe(1);
  expect(best.data.scores['simple-basic'].map((e) => e.score)).toEqual([600, 500, 400, 300, 200]);
  expect(best.data.scores['complex-basic']).toEqual([]);
});

test('a tie ranks below the older score', () => {
  const { data } = addScore(fresh(), 'simple-all', entry(500, 'old'));
  const tied = addScore(data, 'simple-all', entry(500, 'new'));
  expect(tied.rank).toBe(2);
  expect(tied.data.scores['simple-all'].map((e) => e.date)).toEqual(['old', 'new']);
});

test('round-trips through storage', () => {
  let text: string | null = null;
  const { data } = addScore(fresh(), 'complex-all', entry(700));
  storeSave({ setItem: (_, v) => void (text = v) }, { ...data, settings: { length: '1min', inversions: true, set: 'all', sound: false } });
  expect(loadSave(holding(text))).toEqual({ ...data, settings: { length: '1min', inversions: true, set: 'all', sound: false } });
});

test('falls back to defaults on missing, broken or foreign data', () => {
  const defaults = fresh();
  expect(defaults.settings).toEqual({ length: '20', inversions: false, set: 'basic', sound: true });
  const throwing = { getItem: () => { throw new Error('blocked'); } };
  for (const s of [holding(null), holding('{oops'), holding('[]'), holding('{"version":2}'), throwing]) {
    expect(loadSave(s)).toEqual(defaults);
  }
});

test('drops malformed scores and keeps good ones', () => {
  const good = entry(400);
  const raw = { version: 1, settings: { set: 'nope' }, scores: { 'simple-basic': [{ score: 'x' }, good, null, { ...good, date: 'not a date' }], 'simple-all': 7 } };
  const data = loadSave(holding(JSON.stringify(raw)));
  expect(data.scores['simple-basic']).toEqual([good]);
  expect(data.scores['simple-all']).toEqual([]);
  expect(data.settings.set).toBe('basic');
});

test('survives storage that is full or blocked', () => {
  expect(() => storeSave({ setItem: () => { throw new Error('quota'); } }, fresh())).not.toThrow();
  expect(() => storeSave(null, fresh())).not.toThrow();
  expect(openStorage({ get localStorage(): Storage { throw new Error('blocked'); } })).toBeNull();
});

test('a save from before round lengths keeps its scores, as 20-card rounds', () => {
  const old = { version: 1, settings: { inversions: true, set: 'all', sound: false }, scores: { 'complex-all': [entry(900)] } };
  const data = loadSave(holding(JSON.stringify(old)));
  expect(data.settings).toEqual({ length: '20', inversions: true, set: 'all', sound: false });
  expect(data.scores[tableKey(data.settings)]).toEqual([entry(900)]);
  expect(loadSave(holding('{"version":1,"settings":{"length":"toString"}}')).settings.length).toBe('20');
});

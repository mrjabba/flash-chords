import type { ChordSet } from './chords';
import { ROUNDS, type RoundLength } from './round';

export type Settings = { length: RoundLength; inversions: boolean; set: ChordSet; sound: boolean };
/** `date` is an ISO string. */
export type Entry = { score: number; accuracy: number; date: string };
type BaseKey = `${'simple' | 'complex'}-${ChordSet}`;
/** 20 cards came first, so its tables have no suffix. */
export type TableKey = BaseKey | `${BaseKey}-${Exclude<RoundLength, '20'>}`;
export type SaveData = { version: 1; settings: Settings; scores: Record<TableKey, Entry[]> };

const KEY = 'flash-chords:v1';
const TABLE_SIZE = 5;

const defaults = (): SaveData => ({
  version: 1,
  settings: { length: '20', inversions: false, set: 'basic', sound: true },
  scores: {
    'simple-basic': [], 'simple-all': [], 'complex-basic': [], 'complex-all': [],
    'simple-basic-10': [], 'simple-all-10': [], 'complex-basic-10': [], 'complex-all-10': [],
    'simple-basic-1min': [], 'simple-all-1min': [], 'complex-basic-1min': [], 'complex-all-1min': [],
    'simple-basic-5min': [], 'simple-all-5min': [], 'complex-basic-5min': [], 'complex-all-5min': [],
  },
});

export function tableKey(s: Settings): TableKey {
  const base: BaseKey = `${s.inversions ? 'complex' : 'simple'}-${s.set}`;
  return s.length === '20' ? base : `${base}-${s.length}`;
}

export const isLength = (v: unknown): v is RoundLength => typeof v === 'string' && Object.hasOwn(ROUNDS, v);

const best = (entries: Entry[]): Entry[] => [...entries].sort((a, b) => b.score - a.score).slice(0, TABLE_SIZE);

/** `rank` counts from 1, or is null when the score did not make the table. */
export function addScore(d: SaveData, key: TableKey, e: Entry): { data: SaveData; rank: number | null } {
  const table = best([...d.scores[key], e]);
  const at = table.indexOf(e);
  return { data: { ...d, scores: { ...d.scores, [key]: table } }, rank: at < 0 ? null : at + 1 };
}

/** window.localStorage, or null when the getter throws (e.g. cookies blocked). */
export function openStorage(w: { readonly localStorage: Storage }): Storage | null {
  try {
    return w.localStorage;
  } catch {
    return null;
  }
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isEntry = (v: unknown): v is Entry =>
  isObj(v) &&
  Number.isFinite(v.score) &&
  Number.isFinite(v.accuracy) &&
  typeof v.date === 'string' &&
  !Number.isNaN(Date.parse(v.date));

export function loadSave(storage: Pick<Storage, 'getItem'> | null): SaveData {
  const out = defaults();
  let raw: unknown;
  try {
    raw = JSON.parse(storage?.getItem(KEY) ?? 'null');
  } catch {
    return out;
  }
  if (!isObj(raw) || raw.version !== 1) return out;

  if (isObj(raw.settings)) {
    const { length, inversions, set, sound } = raw.settings;
    if (isLength(length)) out.settings.length = length;
    if (typeof inversions === 'boolean') out.settings.inversions = inversions;
    if (set === 'basic' || set === 'all') out.settings.set = set;
    if (typeof sound === 'boolean') out.settings.sound = sound;
  }
  if (isObj(raw.scores)) {
    for (const key of Object.keys(out.scores) as TableKey[]) {
      const table = raw.scores[key];
      if (Array.isArray(table)) out.scores[key] = best(table.filter(isEntry));
    }
  }
  return out;
}

export function storeSave(storage: Pick<Storage, 'setItem'> | null, data: SaveData): void {
  try {
    storage?.setItem(KEY, JSON.stringify(data));
  } catch {
    // quota or disabled storage: saving is best-effort
  }
}

import type { ChordSet } from './chords';

export type Settings = { inversions: boolean; set: ChordSet; sound: boolean };
/** `date` is an ISO string. */
export type Entry = { score: number; accuracy: number; date: string };
export type TableKey = `${'simple' | 'complex'}-${ChordSet}`;
export type SaveData = { version: 1; settings: Settings; scores: Record<TableKey, Entry[]> };

const KEY = 'flash-chords:v1';
const TABLE_SIZE = 5;

const defaults = (): SaveData => ({
  version: 1,
  settings: { inversions: false, set: 'basic', sound: true },
  scores: { 'simple-basic': [], 'simple-all': [], 'complex-basic': [], 'complex-all': [] },
});

export const tableKey = (s: Settings): TableKey => `${s.inversions ? 'complex' : 'simple'}-${s.set}`;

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
    const { inversions, set, sound } = raw.settings;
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

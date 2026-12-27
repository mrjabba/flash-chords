import { noteName, type Note } from '../logic/chords';

const LOW = 60;
const HIGH = 83;
const NAMES = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];
const WHITE_KEYS = 14;

export function pianoHtml(): string {
  let whites = 0;
  let html = '';
  for (let midi = LOW; midi <= HIGH; midi++) {
    const name = NAMES[midi % 12];
    const black = name.length > 1;
    const label = `${name}${name.length > 1 ? ' ' : ''}${Math.floor(midi / 12) - 1}`;
    // A black key straddles the line after the white key before it.
    const place = black ? ` style="--at:${((100 * whites) / WHITE_KEYS).toFixed(3)}%"` : '';
    if (!black) whites++;
    html += `<button type="button" class="key ${black ? 'black' : 'white'}" data-midi="${midi}" aria-label="${label}" aria-pressed="false"${place}><span></span></button>`;
  }
  return html;
}

/** Where held keys light on the two drawn octaves: moved as a group, so an inversion keeps its lowest note. */
export function ontoPiano(lit: number[]): number[] {
  if (lit.every((n) => n >= LOW && n <= HIGH)) return lit;
  const lowest = Math.min(...lit);
  const shift = LOW + (lowest % 12) - lowest;
  const moved = lit.map((n) => (n + shift > HIGH ? 72 + (n % 12) : n + shift));
  return [...new Set(moved)].sort((a, b) => a - b);
}

export function paintPiano(root: HTMLElement, lit: number[], answer: Note[] | null): void {
  const down = new Set(ontoPiano(lit));
  for (const key of root.querySelectorAll<HTMLButtonElement>('.key')) {
    const midi = Number(key.dataset.midi);
    const note = answer?.find((n) => n.midi === midi);
    key.classList.toggle('lit', down.has(midi));
    key.classList.toggle('answer', note !== undefined);
    key.setAttribute('aria-pressed', String(down.has(midi)));
    const label = key.querySelector('span');
    if (label) label.textContent = note ? noteName(note) : '';
  }
}

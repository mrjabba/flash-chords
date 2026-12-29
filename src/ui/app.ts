import { createSound } from '../audio/sound';
import { connectMidi, midiAlreadyAllowed, type MidiStatus } from '../input/midi';
import { chordName, INVERSION_LABEL, noteName, voicing, type Card } from '../logic/chords';
import { accuracy, attempted, deal, ROUNDS, type Round } from '../logic/round';
import { addScore, isLength, loadSave, openStorage, storeSave, tableKey, type Settings } from '../logic/save';
import { createSession, type Session, type SessionView } from '../logic/session';
import { BRAVURA } from '../render/bravura';
import { paintPiano, pianoHtml } from '../render/piano';
import { staffSvg } from '../render/staff';

export function verdictText(v: SessionView['verdict'], card: Card): string {
  switch (v) {
    case 'right':
      return '✓ Correct';
    case 'inverted':
      return `✗ Right notes, but ${noteName(voicing(card)[0])} should be lowest. Play it to go on.`;
    case 'wrong':
      return '✗ Not quite. Play it to go on.';
    case 'shown':
      return 'Play it to go on.';
    case 'replayed':
      return "✓ That's it";
    case null:
      return '';
  }
}

export function summary(r: Round, rank: number | null, inversions: boolean, timed = false): { title: string; missed: string[] } {
  return {
    title: rank === null ? (timed ? "Time's up" : 'Round complete') : rank === 1 ? 'New best' : 'Top five',
    missed: [...new Set(r.missed.map((c) => chordName(c.chord) + (inversions ? `, ${INVERSION_LABEL[c.inversion]}` : '')))],
  };
}

/** A first-try answer leaves the queue at once, but its card is still on screen. */
export const position = (r: Round, v: SessionView['verdict']): number => r.total - r.queue.length + (v === 'right' ? 0 : 1);

export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function midiText(status: MidiStatus | null, names: string[]): string {
  switch (status) {
    case null:
      return 'Not connected';
    case 'unsupported':
      return "This browser can't use a MIDI keyboard. Click the keys instead, or open this page in Chrome.";
    case 'denied':
      return "MIDI is blocked for this page. Allow it in the browser's site settings.";
    case 'ready':
      return names.length ? `Connected: ${names.join(', ')}` : 'No keyboard found. Plug one in and it will connect.';
  }
}

/** The text font has no ♭ or ♯, so draw them from the music font and keep the character for screen readers. */
const engraved = (name: string): string =>
  name.replace(/[♭♯]/g, (c) => {
    // The box is each glyph's own height: a flat stands on the line, a sharp dips just below it.
    const [glyph, kind, top, height] = c === '♭' ? [BRAVURA.flat, 'flat', -18, 25] : [BRAVURA.sharp, 'sharp', -14, 28];
    return `<span class="accidental ${kind}"><span class="sr">${c}</span><svg viewBox="0 ${top} ${glyph.w} ${height}" aria-hidden="true"><path d="${glyph.d}"/></svg></span>`;
  });

const number = (n: number) => n.toLocaleString();
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function mountApp(root: HTMLElement): void {
  const storage = openStorage(window);
  const sound = createSound();
  let save = loadSave(storage);
  let session: Session | null = null;
  let midi: MidiStatus | null = null;
  let keyboards: string[] = [];

  sound.setOn(save.settings.sound);

  const find = <T extends Element = HTMLElement>(selector: string): T => {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`Missing ${selector}`);
    return el;
  };
  const setText = (selector: string, text: string) => {
    const el = root.querySelector(selector);
    if (el && el.textContent !== text) el.textContent = text;
  };

  const setEngraved = (selector: string, text: string) => {
    const el = find(selector);
    if (el.textContent !== text) el.innerHTML = engraved(text);
  };

  // --- MIDI ---------------------------------------------------------------

  function showMidi() {
    setText('#midi-text', midiText(midi, keyboards));
    const button = root.querySelector<HTMLButtonElement>('#connect');
    if (button) button.hidden = midi === 'ready' || midi === 'unsupported';
  }

  async function connect() {
    midi = await connectMidi({
      down(note) {
        sound.down(note);
        session?.down(note);
      },
      up(note) {
        sound.up(note);
        session?.up(note);
      },
      lost: () => session?.releaseAll(),
      devices(names) {
        // One unplug can be reported twice, so an unchanged count leaves the notice alone.
        if (names.length < keyboards.length) setText('#notice', 'Keyboard disconnected. You can click the keys.');
        if (names.length > keyboards.length) setText('#notice', '');
        keyboards = names;
        showMidi();
      },
    });
    showMidi();
  }

  // --- Screen wake lock ---------------------------------------------------

  let wake: WakeLockSentinel | null = null;
  async function keepAwake() {
    try {
      const lock = await navigator.wakeLock?.request('screen');
      if (session) wake = lock ?? null;
      else void lock?.release();
    } catch {
      // refused, e.g. low battery: the round works without it
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (session && document.visibilityState === 'visible') void keepAwake();
  });

  let ticking: ReturnType<typeof setInterval> | undefined;
  function endSession() {
    clearInterval(ticking);
    session?.dispose();
    session = null;
    wake?.release().catch(() => {});
    wake = null;
  }

  // --- Start --------------------------------------------------------------

  const choice = (name: string, legend: string, options: [string, string][], picked: string) =>
    `<fieldset><legend>${legend}</legend><div class="choice">${options
      .map(
        ([value, label]) =>
          `<label><input type="radio" name="${name}" value="${value}"${value === picked ? ' checked' : ''}><span>${label}</span></label>`,
      )
      .join('')}</div></fieldset>`;

  function showStart() {
    const { length, inversions, set, sound: soundOn } = save.settings;
    const lengths = Object.entries(ROUNDS).map(([value, { label }]): [string, string] => [value, label]);
    root.innerHTML = `
<main class="start">
  <form id="setup" class="card">
    <h1>Flash Chords</h1>
    ${choice('length', 'Round', lengths, length)}
    ${choice('inversions', 'Inversions', [['off', 'Without'], ['on', 'With']], inversions ? 'on' : 'off')}
    ${choice('set', 'Chords', [['basic', 'Major & minor'], ['all', 'All types']], set)}
    <label class="switch"><input type="checkbox" role="switch" name="sound"${soundOn ? ' checked' : ''}><span>Sound</span></label>
    <div class="midi"><span>MIDI keyboard</span><button type="button" id="connect">Connect</button><p id="midi-text" role="status"></p></div>
    <button type="submit" class="primary">Start round</button>
  </form>
  <section class="scores" aria-labelledby="scores-title"><h2 id="scores-title">High scores</h2><div id="scores"></div></section>
  <footer><a href="https://cedarparkgames.com/">Cedar Park Games</a></footer>
</main>`;
    showScores();
    showMidi();
    find('#connect').addEventListener('click', () => void connect());
    const form = find<HTMLFormElement>('#setup');
    form.addEventListener('change', () => {
      const data = new FormData(form);
      const picked = data.get('length');
      const settings: Settings = {
        length: isLength(picked) ? picked : save.settings.length,
        inversions: data.get('inversions') === 'on',
        set: data.get('set') === 'all' ? 'all' : 'basic',
        sound: data.has('sound'),
      };
      save = { ...save, settings };
      storeSave(storage, save);
      sound.setOn(settings.sound);
      showScores();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      startRound();
    });
  }

  function showScores() {
    const table = save.scores[tableKey(save.settings)];
    find('#scores').innerHTML = table.length
      ? `<table><thead><tr><th scope="col">Score</th><th scope="col">First try</th><th scope="col">Date</th></tr></thead><tbody>${table
          .map((e) => `<tr><td>${number(e.score)}</td><td>${e.accuracy}%</td><td>${day(e.date)}</td></tr>`)
          .join('')}</tbody></table>`
      : '<p>No scores yet for this choice.</p>';
  }

  // --- Round --------------------------------------------------------------

  function startRound() {
    sound.unlock();
    const { length, inversions, set } = save.settings;
    root.innerHTML = `
<main class="round">
  <header><p><b id="position"></b></p><p>Score <b id="score"></b></p><p>Streak <b id="streak"></b></p></header>
  <nav><button type="button" id="reveal">Show answer</button><button type="button" id="quit">Quit</button></nav>
  <section class="card" tabindex="-1" aria-label="Card">
    <div class="face">
      <div class="words" aria-live="polite"><h1 id="chord"></h1><p id="inversion"></p><p id="verdict"></p></div>
      <div id="staff"></div>
    </div>
  </section>
  <div class="piano" role="group" aria-label="Piano">${pianoHtml()}</div>
  <p id="notice" role="status"></p>
  <p class="turn">Turn your phone sideways for wider keys.</p>
</main>`;
    session = createSession({
      cards: deal(set, inversions, ROUNDS[length].cards),
      seconds: ROUNDS[length].seconds,
      now: () => performance.now(),
      onChange: paint,
      onAnswer: (card) => sound.chord(voicing(card).map((n) => n.midi)),
    });
    paint(session.view());
    ticking = setInterval(showPosition, 200);
    void keepAwake();
    find('.card').focus();

    find('#reveal').addEventListener('click', () => session?.reveal());
    find('#quit').addEventListener('click', () => {
      endSession();
      showStart();
    });

    const piano = find('.piano');
    const press = (e: Event) => {
      if (!(e.target instanceof Element)) return;
      const key = e.target.closest<HTMLElement>('.key');
      if (!key) return;
      const note = Number(key.dataset.midi);
      sound.chord([note]);
      session?.click(note);
    };
    // Pointer presses act on the way down, like a real key; a click with no pointer comes from the keyboard.
    piano.addEventListener('pointerdown', press);
    piano.addEventListener('click', (e) => {
      if (e.detail === 0) press(e);
    });
    // Keep focus off a tapped key, so the spacebar still shows the answer.
    piano.addEventListener('mousedown', (e) => e.preventDefault());
  }

  function showPosition() {
    if (!session) return;
    const left = session.secondsLeft();
    const { round, verdict } = session.view();
    setText('#position', left === null ? `${position(round, verdict)} of ${round.total}` : clock(left));
  }

  let painted: Card | null = null;
  function paint(v: SessionView) {
    if (v.done) {
      finish(v.round);
      return;
    }
    const answer = v.side === 'answer' ? voicing(v.card) : null;
    showPosition();
    setText('#score', number(v.round.score));
    setText('#streak', String(v.round.streak));
    setEngraved('#chord', chordName(v.card.chord));
    setText('#inversion', INVERSION_LABEL[v.card.inversion]);
    setEngraved('#verdict', verdictText(v.verdict, v.card));
    const main = find('.round');
    main.dataset.side = v.side;
    main.dataset.verdict = v.verdict ?? '';
    main.dataset.root = String(v.card.chord.root);
    const shown = answer ? v.card : null;
    if (shown !== painted || !answer) find('#staff').innerHTML = answer ? staffSvg(answer) : '';
    painted = shown;
    find<HTMLButtonElement>('#reveal').disabled = answer !== null;
    paintPiano(find('.piano'), v.lit, answer);
  }

  function finish(round: Round) {
    endSession();
    const { settings } = save;
    const entry = { score: round.score, accuracy: accuracy(round), date: new Date().toISOString() };
    const { data, rank } = round.score > 0 ? addScore(save, tableKey(settings), entry) : { data: save, rank: null };
    save = data;
    storeSave(storage, save);
    const tried = attempted(round);
    const { title, missed } = summary(round, rank, settings.inversions, ROUNDS[settings.length].seconds !== null);
    root.innerHTML = `
<main class="end"><div class="card">
  <h1 tabindex="-1">${title}</h1>
  <p class="total">${number(round.score)}</p>
  <p>${tried ? `${round.firstTry} of ${tried} right first time (${entry.accuracy}%)` : 'No chords played this time.'}</p>
  ${missed.length ? `<h2>Chords to practice</h2><ul>${missed.map((m) => `<li>${engraved(m)}</li>`).join('')}</ul>` : tried ? '<p>You got every chord first time.</p>' : ''}
  <nav><button type="button" class="primary" id="again">Play again</button><button type="button" id="change">Change settings</button></nav>
</div></main>`;
    find('h1').focus();
    find('#again').addEventListener('click', startRound);
    find('#change').addEventListener('click', showStart);
  }

  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || !session || document.activeElement instanceof HTMLButtonElement) return;
    e.preventDefault();
    if (!e.repeat) session.reveal();
  });

  showStart();
  void midiAlreadyAllowed().then((allowed) => {
    if (allowed) void connect();
  });
}

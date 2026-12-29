import type { Card } from './chords';
import { judge } from './judge';
import { miss, newRound, right, type Round } from './round';

/** How long to wait for late notes once enough are down. */
export const SETTLE_MS = 80;
/** The shortest time an answer stays up. */
export const ANSWER_MS = 1000;
export const TIMED_ANSWER_MS = 400;

export type SessionView = {
  card: Card;
  side: 'question' | 'answer';
  verdict: null | 'right' | 'inverted' | 'wrong' | 'shown' | 'replayed';
  /** Held MIDI keys plus clicked keys. */
  lit: number[];
  round: Round;
  done: boolean;
};

export type Session = {
  view(): SessionView;
  /** Null in a round with no clock. */
  secondsLeft(): number | null;
  down(midi: number): void;
  up(midi: number): void;
  click(midi: number): void;
  reveal(): void;
  releaseAll(): void;
  dispose(): void;
};

export function createSession(o: {
  cards: Card[];
  /** The time limit, or null for a round that ends with its cards. */
  seconds: number | null;
  now(): number;
  onChange(v: SessionView): void;
  onAnswer(card: Card): void;
}): Session {
  let round = newRound(o.cards);
  let card = o.cards[0];
  let verdict: SessionView['verdict'] = null;
  let shownAt = o.now();
  let done = false;
  let closed = false;

  const held = new Set<number>();
  const clicked = new Set<number>();
  /** Everything struck since the chord was complete, kept even if released during the wait. */
  let struck: Set<number> | null = null;
  /** Set after a judgement until every key is up, so one chord is never judged twice. */
  let locked = false;
  let answerSeen = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const endsAt = o.seconds === null ? null : o.now() + o.seconds * 1000;
  const clock = o.seconds === null ? undefined : setTimeout(timeUp, o.seconds * 1000);
  let overtime = false;

  const view = (): SessionView => ({
    card,
    side: verdict === null ? 'question' : 'answer',
    verdict,
    lit: [...new Set([...held, ...clicked])].sort((a, b) => a - b),
    round,
    done,
  });
  const changed = () => o.onChange(view());
  const cleared = () => verdict === 'right' || verdict === 'replayed';
  const listening = () => !locked && !cleared() && struck === null;

  function advance() {
    if (!cleared() || !answerSeen || held.size > 0) return;
    if (round.queue.length === 0) {
      done = closed = true;
      return;
    }
    card = round.queue[0].card;
    verdict = null;
    shownAt = o.now();
  }

  function timeUp() {
    // A chord already down gets its late-note wait, then the round ends.
    if (struck) {
      overtime = true;
      return;
    }
    clearTimeout(timer);
    done = closed = true;
    changed();
  }

  function settle(notes: Iterable<number>, at: number) {
    const result = judge(notes, card);
    if (result === 'incomplete') return;
    clicked.clear();
    locked = held.size > 0;
    if (result === 'right') {
      if (verdict === null) {
        round = right(round, (at - shownAt) / 1000);
        verdict = 'right';
      } else {
        verdict = 'replayed';
      }
      answerSeen = false;
      timer = setTimeout(() => {
        answerSeen = true;
        advance();
        changed();
      }, o.seconds === null ? ANSWER_MS : TIMED_ANSWER_MS);
    } else if (verdict === null) {
      giveAnswer(result);
    } else {
      verdict = result;
    }
    changed();
  }

  function giveAnswer(why: 'inverted' | 'wrong' | 'shown') {
    round = miss(round);
    verdict = why;
    o.onAnswer(card);
  }

  function released() {
    if (held.size === 0) {
      locked = false;
      advance();
    }
    changed();
  }

  return {
    view,
    secondsLeft: () => (endsAt === null ? null : Math.max(0, Math.ceil((endsAt - o.now()) / 1000))),
    down(midi) {
      if (closed) return;
      held.add(midi);
      if (struck) struck.add(midi);
      else if (listening() && judge(held, card) !== 'incomplete') {
        const notes = (struck = new Set(held));
        const at = o.now();
        timer = setTimeout(() => {
          struck = null;
          settle(notes, at);
          if (overtime) timeUp();
        }, SETTLE_MS);
      }
      changed();
    },
    up(midi) {
      if (closed || !held.delete(midi)) return;
      released();
    },
    click(midi) {
      if (closed || !listening()) return;
      if (!clicked.delete(midi)) clicked.add(midi);
      if (judge(clicked, card) === 'incomplete') changed();
      else settle(clicked, o.now());
    },
    reveal() {
      if (closed || verdict !== null || struck) return;
      clicked.clear();
      locked = held.size > 0;
      giveAnswer('shown');
      changed();
    },
    releaseAll() {
      if (closed) return;
      held.clear();
      released();
    },
    dispose() {
      closed = true;
      clearTimeout(timer);
      clearTimeout(clock);
    },
  };
}

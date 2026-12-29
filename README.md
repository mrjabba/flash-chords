# Flash Chords

Free, ad-free piano chord flash cards that run in the browser. Pure static files, no accounts, no analytics.

A card shows a chord name, such as G7 in 1st inversion, and you play it on a MIDI keyboard or the on-screen piano.

![A card asking for a chord, above the on-screen piano](docs/screenshots/question.png)

- Choose rounds with or without inversions, and major and minor chords or all nine types: major, minor, dim, aug, 7, maj7, m7, m7(♭5) and dim7.
- Any octave counts. In inversion rounds the lowest note must be the one asked for; otherwise play root position.
- Play 10 or 20 cards, or as many as you can in 1 or 5 minutes. If you miss one or use Show answer, you see the staff and keys, play the chord to go on, and meet the card again a few cards later.
- A first-try answer scores 100, plus up to 50 for speed and up to 50 for a streak. A returning card scores 25.
- The top five scores are kept in the browser for each round length and combination of settings.

## MIDI keyboards

Plug the keyboard in, open the page in Chrome or Edge on a computer or Android device, and press Connect. Safari, and every ordinary browser on iPhone and iPad, lacks Web MIDI, so click or tap the keys there. If your keyboard makes its own sound, turn off Sound to avoid hearing each note twice.

## Develop

```
npm install
npm run dev      # local dev server
npm test         # unit tests
npm run build    # type-check and build to dist/
npm run glyphs -- <path-to-bravura.otf>   # regenerate the music glyphs
```

## Deploy

The game is meant for cedarparkgames.com/flash-chords/.

```
scripts/deploy.sh <path-to-cedarparkgames.com-checkout>
```

This builds the game, replaces `<checkout>/flash-chords/` with `dist/`, and prints that repo's `git status`. It does not commit or push. Review the diff, then commit and push in the cedarparkgames.com repo, and add a link to the game on its homepage.

## Licences

The code is under the MIT licence in `LICENSE`. The piano samples, music glyphs and fonts are credited in `public/licenses/NOTICE.md`, which is published with the game.

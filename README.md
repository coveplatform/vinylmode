# VINYL

A browser-based vinyl DJ simulator and beatmatching academy. Two turntables and lessons that run on the real decks. There is no sync button.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
```

```bash
npm run build        # type-checks, then builds to dist/
npm run preview
```

The build is static, so any HTTPS host works. HTTPS (or localhost) is required, because browsers only allow AudioWorklet in secure contexts.

## Test it

```bash
npm run check        # type-check, lint, unit tests, build
npx playwright install chromium
npm run test:e2e     # full browser suite, about 8 minutes
```

## What is here

| Area | Contents |
|---|---|
| Freestyle | Two decks, tempo control, record holding and nudging, optional aids and session analysis |
| Academy | 11 core lessons, 4 guided drills, 3 challenge tiers, 5 advanced exercises, deterministic scoring and progressive hints |
| Record shop | 95 real Bandcamp releases with verified links, their own covers and official previews |
| My crate | File import with tag, artwork and beat analysis, search, filters, favourites, queue, custom crates, IndexedDB storage |

## About the music

- **Practice records are original and belong to the Academy.** They never appear in the crate or the shop. A small sequencer in `src/audio/synth` generates them, so beat positions are exact and no licensing is involved. Artists and labels on them are fictional. They are placeholders for a licensed catalogue, and are not meant to stand in for real records.
- **Search opens Bandcamp.** Bandcamp has no public search API and its `robots.txt` disallows automated search, so the app opens Bandcamp's search in a tab. With the add-on, an Add to Vinyl button on a release page saves that page's public details to your crate.
- **The Academy is hidden for now.** Its code stays, and `?e2e` in the address shows it.
- **Bandcamp audio stays in Bandcamp's player.** Without the add-on, releases are links, covers and official previews. With the add-on in `extension/`, a release can load onto a deck: the deck runs a silent record and its speed is copied to Bandcamp's own player, so pitch, nudge, hold and start/stop work. No Bandcamp audio is fetched or routed into the engine, so the mixer does not affect it and lessons do not score it. Bandcamp's terms on covers and on changing the player's speed have not been checked.
- `scripts/verify-bandcamp.mjs` re-checks the curated list against public release pages, reading only title, date and the public item id that the official embed needs.
- A public listing or a purchase does not give this app the right to stream a recording. Hosted playback of real releases needs direct licences.

## Using the decks

- Press the record to hold it, and drag to move it in either direction.
- Drag the outer platter ring for a gentle nudge, or hold the nudge buttons.
- Pitch fader: down is faster. Hold Shift for fine moves. Double click to centre.
- Keys: `A` / `L` start and stop, `Q` `W` and `O` `P` nudge, `Z` `X` and `N` `M` fine pitch, `S` / `K` hold, `?` help. All can be changed in Settings.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and browser limits, and [docs/PLAN.md](docs/PLAN.md) for phase status and what is unfinished.

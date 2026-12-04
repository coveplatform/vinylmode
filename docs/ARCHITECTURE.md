# Architecture

## The rule

The audio engine is authoritative. React renders from it and sends commands to it, and never takes part in timing.

```text
src/audio        Worklet deck model, output bus, decoding, analysis, synth
src/learning     Evaluator, hints, exercises, lessons. Pure logic, no audio or React
src/library      Catalogue adapters, importer, IndexedDB, random pairing, artwork
src/stores       Zustand stores: the only bridge between UI, engine and teaching
src/components   Hardware and panels
src/app          Pages and overlays
src/workers      Track rendering and tempo analysis, off the main thread
```

## Deck model

`src/audio/worklets/deckKernel.ts` is a plain class with no Web Audio dependency, so its physics are unit-tested in Node. It runs inside an `AudioWorkletProcessor`, one per deck, on the shared audio clock.

```text
motor -> platter speed (finite torque, brake)
           -> record speed (slipmat friction, or the hand)
                -> audio playhead (cubic Hermite read, either direction)
```

- **Hold** follows a hand target with a damped spring, so the record stops, moves and reverses without jumps. The platter is untouched.
- **Release** lets slipmat friction pull the record back to platter speed.
- **Nudge** queues a distance and delivers it as a short speed offset. The total phase shift is exact and the pitch setting does not move.
- **Seeks** fade out, jump, and fade in. Slow groove speeds fade to silence, so a held record has no DC step.

The worklet reports every 512 frames, and `DeckEngine.transport()` projects that forward on the audio clock for display. Samples are transferred to the worklet, not copied.

The RPM selector is real: playing a 33 at 45 runs it at 1.35 times speed, and BPM follows. Quartz bypasses the fader.

## Output

```text
deck -> fixed gain -> sum (-2.9 dB) -> limiter -> fixed output gain -> speakers
```

There is no mixer. Both decks play at one fixed level, because the app teaches tempo control only. The limiter sits at -2 dB, and the sum carries headroom so that two records do not lean on it.

## Teaching

`BeatmatchEvaluator` only receives observations and has no reference to the engine, so it cannot alter playback. It counts consecutive in-range beats, which is why a lucky moment cannot pass. Tempo and phase are diagnosed separately, and hints follow that diagnosis, so a pure phase fault never sends the learner to the pitch fader.

Default thresholds match the blueprint: 0.15 BPM, 50 ms, 25 ms for excellent, and they are set per exercise.

Each lesson is a list of `Exercise` factories. An exercise returns a declarative deck setup and is ticked 30 times a second by `LessonRunner`.

## Analysis

`TempoAnalyzer` builds an onset envelope, autocorrelates it with a club-tempo prior, then scans a comb over the whole track. It also estimates the first beat and bar start, and reports confidence and half and double readings. Listeners can correct all of this in My Crate.

It assumes a constant tempo, so live-drummed or drifting records will get a poor grid.

Essentia.js was evaluated and left out. It is AGPL-licensed, which would force licence decisions on the whole app, and it adds a large WASM download. A constant-tempo method is enough for this material.

Automatic analysis is used only to measure the learner. It never changes playback.

## Browser support

| Browser | Status |
|---|---|
| Chromium | Full browser suite passes |
| Firefox | Loads, plays and runs the worklet in a smoke test. Full suite not run |
| Safari | Untested. Playwright's Windows WebKit build has no Web Audio API |

Other limits:

- AudioWorklet needs HTTPS or localhost.
- Browsers can evict IndexedDB data unless persistence is granted. The app requests it and shows the state in My Crate.
- FLAC, AAC and Ogg depend on the browser's decoder. AIFF is decoded by the app, for uncompressed PCM only.
- Importing a long file holds its decoded audio in memory, and each deck holds a full stereo copy of its record.

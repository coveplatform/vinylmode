# Plan and status

## Phases

- [x] **1. Audio prototype.** Shared context, worklet decks, independent playheads, pitch, crossfader.
- [x] **2. Turntable interaction.** Motor, platter, hold, drag, nudge, artwork, tonearm, strobe.
- [x] **3. Mixer.** Built, then removed by request. Both decks now play at a fixed level through a limiter.
- [x] **4. Collection.** Import, tags, artwork, analysis, crate, drag to deck, search, persistence.
- [x] **5. Initial Academy.** Evaluator, hints and the first lessons.
- [x] **6. Complete Academy.** All 11 lessons, guided practice, challenges, advanced exercises, progress.
- [x] **7. Discovery.** Curated Bandcamp catalogue, official previews, bookmarks, purchase links.
- [x] **8. Refinement.** Responsive layouts, keyboard, accessibility, onboarding, storage management.

## Not implemented

| Item | Status |
|---|---|
| Digital key lock | Not built. Pitch and speed always move together, as on vinyl |
| Freestyle recording | Not built |
| File System Access API | Not built. Import copies files into IndexedDB |
| Backend, accounts, artist submissions | Not built. Catalogue types and adapters leave room for them |
| Licensed catalogue | The adapter serves generated practice records until real licences exist |
| Startup variation, optional vinyl noise | Not built |
| Phone experience | The full booth stacks vertically. It works, but it is not a designed mobile flow |

Full scratching was deferred in the blueprint. Hand drag already gives bidirectional audio, but it has not been tuned for scratch technique.

## Still needs a person

Automated tests cannot judge these:

- **Listening with real headphones.** No one has heard this build. Clicks, pops, distortion and the sound of the practice records are checked only by numbers, or not at all.
- **Beatmatching feel.** Lessons were completed by a scripted stand-in that can read the phase. Pass thresholds and hand gearing need trying with real learners.
- **Latency.** Tap scoring subtracts reported output latency, and Bluetooth headphones may report it wrongly.
- **Touch.** Multitouch on real tablets is untested.
- **Screen readers.** Roles and labels are in place, but no screen reader has been run.
- **A real purchase.** Purchase links are verified as real pages. The buy, download and import path has only been simulated with test files, so importing a real MP3 or FLAC should be tried.

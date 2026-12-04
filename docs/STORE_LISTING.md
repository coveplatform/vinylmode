# Chrome Web Store listing: Vinyl Mode add-on

Everything the Web Store form asks for, ready to paste. Upload the zip from
`npm run pack:extension` (it lands in `extension-build/`).

## Name
Vinyl Mode: pitch control for Bandcamp

## Summary (132 characters max)
Mix Bandcamp releases on Vinyl Mode's decks: its pitch fader sets the speed of Bandcamp's own player. No audio is copied.

## Description
Vinyl Mode (vinylmode.vercel.app) is a two-deck booth for learning to beatmatch by ear. There is no sync button.

This add-on lets Vinyl Mode work with Bandcamp releases:

- The deck's pitch fader sets the speed of Bandcamp's own embedded player, so you can ride the pitch by ear.
- Push, pull, holding the record, play, pause and cue on the deck all steer Bandcamp's player, and its own play and pause steer the deck back.
- An "Add to Vinyl" button on Bandcamp release pages saves that release to your Vinyl Mode crate.

The sound always plays in Bandcamp's own player. The add-on never reads, copies or downloads audio. It collects nothing and has no server.

Vinyl Mode is an independent project and is not affiliated with or endorsed by Bandcamp.

## Category
Entertainment (or: Music, if offered)

## Single purpose (asked in the privacy tab)
Let the Vinyl Mode website control the playback speed and transport of Bandcamp's embedded player, and save Bandcamp releases the user chooses to Vinyl Mode.

## Permission justifications
- **storage**: Holds releases the user saved with "Add to Vinyl" until the Vinyl Mode site collects them. Cleared as soon as they are delivered.
- **Host access, bandcamp.com/EmbeddedPlayer**: Sets playback speed, play, pause, mute and position of Bandcamp's player when the Vinyl Mode site asks, and reports its position back.
- **Host access, *.bandcamp.com album and track pages**: Adds the "Add to Vinyl" button and reads that release's public title, artist, label, cover and link when the user presses it.
- **Host access, vinylmode.vercel.app**: Tells the Vinyl Mode site the add-on is installed and hands over releases the user added.

## Remote code
No. All code ships in the package.

## Data usage (privacy tab)
Does not collect any of the listed data types. Tick the three certifications (no sale, no unrelated use, no credit decisions).

## Privacy policy URL
https://vinylmode.vercel.app/privacy.html

## Images
- Icon: `extension/icons/icon-128.png`
- Screenshots (1280×800 or 640×400): take them of the booth with a Bandcamp release on a deck.

## Before going public
Bandcamp's terms on changing its player's speed have not been checked (see README). Consider publishing as **Unlisted** first.

## After it is approved
Put the store link in `ADDON_STORE_URL` in `src/library/bandcampBridge.ts`. The install prompt then becomes a single "Add to Chrome" button.

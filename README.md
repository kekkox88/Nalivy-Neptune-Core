# Nalivy Neptune Core — Echo Neptune extension

One extension for **Echo Neptune** (and Echo): Spotify metadata, Nalivy Core audio,
matching and RSS podcasts. No need to install Nalivy Combine, Nalivy Core and
Nalivy Podcast separately.

Current release: **v1.1.0**.

## Functions

### Spotify metadata (built-in)
The Spotify metadata functions of
[echo-spotify-extension](https://github.com/thenewgessiko/echo-spotify-extension)
by TheNewGessiko are included directly in this extension:

- search, Home with New Music Friday and Release Radar, Library
- albums, artists, playlists, saved items, likes, follows, share
- playlist edits, lyrics, optional Spotify login

It is the default metadata source: no separate Spotify metadata extension is needed.
The metadata source can also be any installed music extension, or "None" for
podcasts and Core audio only.

### Audio (Nalivy Core)
Built-in audio provider, always available. It runs the Nalivy Core script
(`main.js`) on Rhino and exposes its approved sources:

- Deezer (HQ FLAC / lossy MP3 320)
- Arcod (HQ FLAC)
- Stash Tidal (HQ FLAC DASH up to 24/96 and lossy AAC 320, community relay)
- Tido (HQ FLAC / lossy AAC, with Monochrome fallback)
- NetEase (HQ FLAC / lossy)
- JioSaavn (lossy)
- YouTube Music (lossy AAC/Opus)

Engines: Nuvola Adaptive (default), Nuvola HQ, Nuvola Lossy. "Follow Echo quality"
maps Echo's stream quality to the engine.

### Matching (Combine)
Strict title, artist, version, ISRC and duration match. Priority Mode (stop at the
first valid match), Classic Mode (all providers in parallel, ordered), search cache,
alias sharing for localized titles, metadata reuse for native streams. Quality-first
probe: when the selected provider answers lossy, the alternatives are asked in
parallel for FLAC with a short FLAC-only race (`nc_budget_ms`,
`nc_lossless_only`).

The built-in audio provider is a normal Combine provider, so priority, deferred
switch, cache, quality probe and metadata enrichment (ISRC, album, duration passed to
`main.js`) work unchanged.

### Podcasts
- RSS/Atom shows from the iTunes directory, Apple Podcasts top list or a feed URL
  typed in search. A show is a Playlist (`show:...`), an episode is a Track (`ep:...`).
- Follow a show (heart/follow), or save the show to the library.
- Save or like an episode: it goes to the local **Preferiti podcast** playlist
  (editable: add, remove, reorder, rename, delete) shown in Library and in
  "add to playlist" for podcast episodes.
- Episode page shows "Altri episodi" for the queue, so episodes can be added to the
  queue or played in sequence.
- Covers use the episode artwork with the show artwork fallback; durations, show
  name, description and Italian labels are consistent.
- Spotify podcast shows and episodes are filtered out of metadata shelves (they
  cannot play) and empty shelves disappear.

### Feeds
- Home: metadata shelves + podcast shelves (followed shows, popular shows);
  "Podcast in cima a Home" puts podcasts first.
- Library: metadata library + followed shows + "Preferiti podcast".
- Search: metadata results (primary tab) + podcast shows + Core candidate shelf,
  all in parallel.

### Diagnostics
Nalivy Neptune Core diagnostic report (text field, copy, export to Downloads) plus
the Core and Spotify debug log switches.

## Settings sections

1. **Metadata and search**: Metadata Extension (built-in Spotify, installed music
   extensions, or None), Priority Mode, Quality first, Preferred Stream Extension
   and up to 9 backup audio extensions.
2. **Spotify · General**: crop covers, clear metadata cache.
3. **Spotify · Home customization**: New Music Friday, Release Radar, hide podcasts,
   hide audiobooks, hide recommendations.
4. **Spotify · Diagnostics**: Spotify API diagnostic mode and report.
5. **Podcast**: "Podcast in Home e Ricerca", "Podcast in cima a Home".
6. **Nalivy Core · audio**: engine, follow Echo quality, song cache, First Available,
   debug log.
7. **Developer**: diagnostic mode, diagnostic report, copy/export.

## Install and update

1. Download the latest `.eapk` from
   [Releases](https://github.com/kekkox88/Nalivy-Neptune-Core/releases).
2. Install it in Echo (or Echo Neptune) as a music extension.
3. Enable the extension. The built-in Spotify metadata and Nalivy Core audio are
   already selected by default.
4. Echo checks the update URL in `gradle.properties` for new releases.

## Update the script

Copy `main.js` into `ext/src/main/resources/nalivy/main.js` and regenerate
`MainJs.java` (public class, so the unified extension can call it):

```bash
python tools/gen_mainjs.py [path/to/main.js]
```

## Build

```bash
./gradlew :ext:test :app:assembleDebug
cp app/build/outputs/apk/debug/app-debug.apk NalivyNeptuneCore-v1.1.0.eapk
```

## Credits and license

Nalivy Neptune Core by kekkox88, based on Nalivy Core (Aura Eclipse · Nuvola) and
Combine (TheNewGessiko). Built-in Spotify metadata merged from
echo-spotify-extension (TheNewGessiko; original contributors Brahmkshatriya,
TheWinner02, Luftnos, PwL, Adolar0042). YouTube Music / Video part: YouTube Music
Download Helper, Copyright (C) 2026 y-exe. GPL-3.0 — see `LICENSE.md`.

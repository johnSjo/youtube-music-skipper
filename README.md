# YouTube Music Skipper

A small Chromium browser extension (Manifest V3) that automatically skips any
YouTube video or YouTube Music track that was uploaded on or after
**2025-01-01**.

## Purpose

YouTube's autoplay and radio queues recommend music based on similarity and
listening history, with no way to limit them by date. This extension adds that
missing filter: when a newly uploaded track starts playing, it clicks Next, so
autoplay only settles on older uploads.

Note that this uses the video's **upload date**, not the song's release year.
Old songs that were re-uploaded recently will be skipped too.

## How it works

1. `manifest.json` injects `content.js` into `music.youtube.com` and
   `www.youtube.com`. It runs in the page's own JavaScript context
   (`"world": "MAIN"`), because the player object is not reachable from an
   isolated content script.
2. Every 500 ms the script checks whether the current video ID has changed.
3. For a new video it reads the upload date from the player response
   (`getPlayerResponse().microformat`).
4. If the date is on or after the cutoff, it clicks the player's Next button.

## Install (Brave, Chrome, Edge)

1. Open `brave://extensions` (or `chrome://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Reload any open YouTube or YouTube Music tabs. Content scripts only attach
   when a page loads.

## Usage

There is nothing to click. Play music as usual. Tracks uploaded in 2025 or
later are skipped a moment after they start. This also applies to tracks you
pick yourself, so disable the extension on the extensions page if you want to
play a newer one.

## Change the cutoff date

Edit `CUTOFF` at the top of `content.js` (ISO format, `YYYY-MM-DD`), then click
the reload icon on the extension's card in the extensions page.

## Limitations

- A newer track can play for a fraction of a second before it is skipped,
  because the upload date is only known once the track has loaded.
- It relies on undocumented player internals (`getPlayerResponse()` and the
  Next button selectors), so a YouTube update could break it.
- If there is no next item in the queue, nothing can be skipped to.
- If most recommendations are recent uploads, expect a lot of skipping. The
  extension filters what plays, not what YouTube recommends.

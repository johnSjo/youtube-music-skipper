# YouTube Music Skipper

A tiny Chromium extension that skips YouTube and YouTube Music videos uploaded
on or after **2025-01-01**.

## Why

AI-generated music is flooding YouTube, and it will only get worse from 2025
onward. Very little of it exists from 2024 and earlier, so a date cutoff is a
cheap way to keep autoplay mostly human.

The catch: it also skips genuine new music. Upload date is a blunt proxy for
"not AI", and a smarter filter is future work.

## Install (Brave, Chrome, Edge)

1. Open `brave://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Reload any open YouTube tabs.

Unpacked extensions don't sync between machines, so repeat this on each one.

## Use

Tracks uploaded on or after the cutoff are skipped after 3 seconds of playing,
including ones you pick yourself. A small banner counts down with two buttons:

- **Keep this one** plays that track (until you close the tab). Like it to keep
  it for good: liked tracks are never skipped.
- **Pause 30 min** turns skipping off for 30 minutes. A banner shows until it
  expires, with a **Resume** button.

Paused playback doesn't count towards the 3 seconds.

Every skip is logged (title, author, upload date, link) to the DevTools console
and to `localStorage`. To review it:

```js
console.table(JSON.parse(localStorage.ytMusicSkipperLog));
```

To change the cutoff, edit `CUTOFF` in `content.js` and reload the extension.

## How it works

`content.js` runs on `music.youtube.com` and `www.youtube.com`. When the video
changes, it reads the upload date from the player response and moves to the
next track if the date is on or after the cutoff and the track isn't liked.

It depends on undocumented player internals, so a YouTube update could break
it. If nothing is skipped, the player response or the Next button selector has
probably changed.

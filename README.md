# YouTube Music Skipper

A tiny Chromium extension that skips YouTube videos uploaded on or after
**2025-01-01**. It runs on `www.youtube.com` only; YouTube Music is not
supported.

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

Videos from channels you subscribe to are never skipped, just like liked ones.

Paused playback doesn't count towards the 3 seconds.

Every skip is logged (title, author, upload date, link) to the DevTools console
and to `localStorage`. To review it:

```js
console.table(JSON.parse(localStorage.ytMusicSkipperLog));
```

To change the cutoff, edit `CUTOFF` in `content.js` and reload the extension.

## How it works

When the video changes, `content.js` reads the upload date from the player
response and moves to the next video if the date is on or after the cutoff and
the video isn't liked.

It assumes you block ads (for example with Brave Shields). During an ad the
player reports "playing", so the countdown could run out before your video
starts.

It depends on undocumented player internals, so a YouTube update could break
it. If nothing is skipped, the player response or the Next button selector has
probably changed.

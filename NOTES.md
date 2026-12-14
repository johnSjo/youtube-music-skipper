# Notes

Things we found (mostly in a code review on 2026-12-11) and decided not to act
on yet. Each entry says why, and what would make us revisit it.

## The name clashes with YouTube Music

The extension is called "YouTube Music Skipper" because it is used to skip
videos while playing music on YouTube. YouTube also has a product called
YouTube Music (`music.youtube.com`), which this extension does not support, so
the name is misleading.

- **Why not acting:** undecided, to be thought over.
- **If renamed:** the extension name (`manifest.json`), README title and the
  `[YT Music Skipper]` console prefix are cheap to change. The folder and GitHub
  repo name are a separate step. Keep the storage keys `ytMusicSkipperLog` and
  `ytMusicSkipperPausedUntil` as they are, otherwise the stored log and pause
  setting are orphaned.

## Slow skip can cause a second skip

If the first skip is slow to change the video id (slow network, buffering), the
retry (`SKIP_RETRY_MS`, 1.5 s) also fires and can skip the next track too.

- **Why not acting:** not seen in practice. Only 2 skips logged in the first
  day, too little data.
- **Revisit when:** skip log entries show `attempts` above 1, or a track that
  should have played gets skipped.
- **Possible fix:** raise `SKIP_RETRY_MS`, or only retry once the player is
  clearly still on the same track.

## Pause ending does not re-check the current track

When the 30 minute pause expires (or Resume is pressed), the track already
playing is not re-checked. Skipping applies from the next track.

- **Why not acting:** this is intended. A re-check would start a countdown on a
  track you are evaluating, or cut a song off mid-play when the pause expires.
- **Revisit when:** a long mix playing through the end of a pause becomes
  annoying.

## Like button can show the previous track's state

The like state is read once, at the end of the 3 s countdown. If the page is
slow, the button may still show the previous track's state, so a track is
wrongly kept (previous was liked) or wrongly skipped (this one is liked).

- **Why not acting:** 3 s is usually enough for the page to update, and liked
  tracks worked in testing.
- **Revisit when:** a liked track gets skipped, or a new unliked track plays
  without a skip.
- **Possible fix:** read the like state from something tied to the current
  video, or wait until the button's state has changed since the track change.

## Ads on www.youtube.com may use up the countdown

During a pre-roll ad the player reports "playing", so the 3 s countdown could
finish during the ad. Not checked what `getVideoData()` returns during an ad.
This is a real issue for anyone who does not block ads. The README states the
assumption that ads are blocked.

- **Why not acting:** unverified, and Brave blocks most ads, so it has not shown
  up in practice (no ad seen between music videos so far).
- **Revisit when:** a post-cutoff video is skipped before it starts playing.
- **Possible fix:** don't count playing time while `#movie_player` has the
  `ad-showing` class.

## A corrupt log value stops skips from being logged

`logSkip` reads the stored log (`ytMusicSkipperLog`) with `JSON.parse` and
pushes to it. If the stored value is not valid JSON or not an array, that
throws, the catch swallows it, and no later skip is ever stored (the bad value
is never overwritten). The console line still prints.

- **Why not acting:** very unlikely. Only a manual edit in DevTools or another
  script writing the same key would do it (`localStorage` writes are atomic).
  Not discussed to a decision, so on hold.
- **Revisit when:** the stored log stops updating.
- **Possible fix:** a `readLog()` helper that returns `[]` for a missing,
  unparsable or non-array value, so the next skip overwrites it (about 10
  lines).

## Countdown progress carries over between visits to the same track

`pending` (the playing-time counter) is only reset when a different track
reaches the counting code. Tracks that exit earlier (kept, already checked,
skipper paused) leave `pending` pointing at the old track.

- **Why not acting:** not discussed to a decision, so on hold.
- **Example:** A gets 2 s credited, you move to a kept track B, then back to A.
  A resumes at 2 s of 3 s, so the window to press Keep is about 1 s.
- **Possible fix:** reset `pending` whenever the video id changes, before the
  early returns.

## The cutoff date is written in three places

`CUTOFF` in `content.js`, the `manifest.json` description and the README all
contain `2025-01-01`. Changing the cutoff leaves the other two stale.

- **Why not acting:** not discussed to a decision, so on hold.
- **Possible fix:** drop the date from the manifest description. The README can
  keep it, since it already says to edit `CUTOFF`.

## Subscribe button can show the previous channel's state

`isSubscribed()` reads the subscribe button once, at the end of the 3 s
countdown, the same way the like state is read. If the page is slow, the button
may still show the previous video's channel, so a video is wrongly kept
(previous channel subscribed) or wrongly skipped (this one subscribed).

Also, the newer button markup is detected by its label ("Subscribed"), so it
only works with YouTube set to English.

- **Why not acting:** worked in testing, and 3 s is usually enough.
- **Revisit when:** a subscribed channel's video gets skipped, or a video from
  an unsubscribed channel is kept, or you switch YouTube to another language.
- **Possible fix:** compare the button's channel link with
  `videoDetails.channelId` from the player response, which fixes both the stale
  state and the language dependence.

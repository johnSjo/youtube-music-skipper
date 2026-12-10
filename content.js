// Skips any track uploaded on or after CUTOFF. To change the cutoff, edit it
// here and reload the extension at brave://extensions.
//
// Runs in the page's own JS context ("world": "MAIN" in manifest.json) because
// the player object (#movie_player) and its getPlayerResponse() are not
// reachable from an isolated content script.

const CUTOFF = '2025-01-01'; // ISO dates compare correctly as plain strings
const POLL_MS = 500;
const LOG_KEY = 'ytMusicSkipperLog';
const LOG_MAX = 500; // keep only the most recent skips

let lastCheckedVideoId = null;

function getUploadDate(player, videoId) {
  const response = player.getPlayerResponse?.();

  // The response can still belong to the previous track right after a change.
  if (!response || response.videoDetails?.videoId !== videoId) {
    return null;
  }

  const microformat = response.microformat?.playerMicroformatRenderer;
  const date = microformat?.uploadDate ?? microformat?.publishDate;

  return date ? date.slice(0, 10) : null;
}

function skipTrack() {
  // YouTube Music and regular YouTube use different Next buttons.
  document
    .querySelector('ytmusic-player-bar .next-button, .ytp-next-button')
    ?.click();
}

function logSkip(entry) {
  console.log('[YT Music Skipper] skipped', entry);

  // Persist so the log survives reloads. localStorage is per origin, so
  // music.youtube.com and www.youtube.com keep separate logs.
  try {
    const log = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]');
    log.push(entry);
    localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-LOG_MAX)));
  } catch {
    // Storage unavailable or full: the console line above is still there.
  }
}

setInterval(() => {
  const player = document.getElementById('movie_player');
  const videoData = player?.getVideoData?.();
  const videoId = videoData?.video_id;

  if (!videoId || videoId === lastCheckedVideoId) {
    return;
  }

  const uploadDate = getUploadDate(player, videoId);

  if (!uploadDate) {
    return; // metadata not ready yet, try again on the next tick
  }

  lastCheckedVideoId = videoId;

  if (uploadDate >= CUTOFF) {
    logSkip({
      skippedAt: new Date().toISOString(),
      title: videoData.title,
      author: videoData.author,
      uploadDate,
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
    });
    skipTrack();
  }
}, POLL_MS);

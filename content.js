// Skips any track uploaded on or after CUTOFF, unless it is liked, from a
// channel you subscribe to, kept, or the skipper is paused. To change the cutoff, edit it here and reload the
// extension at brave://extensions.
//
// Runs in the page's own JS context ("world": "MAIN" in manifest.json) because
// the player object (#movie_player) and its getPlayerResponse() are not
// reachable from an isolated content script.
//
// Everything below is wrapped in a function so its names stay private. The
// script shares the page's global scope, and a generic name like render or
// toast could otherwise clash with a YouTube global. The only outside name it
// uses is YT_MUSIC_SKIPPER_TOAST_CSS from toast-styles.js, which the manifest
// loads first.
(() => {
  const CUTOFF = '2025-01-01'; // ISO dates compare correctly as plain strings
  const POLL_MS = 500;
  const LOG_KEY = 'ytMusicSkipperLog';
  const LOG_MAX = 500; // keep only the most recent skips
  const PAUSE_KEY = 'ytMusicSkipperPausedUntil';
  const PAUSE_MS = 30 * 60 * 1000;

  // A track past the cutoff must have been *playing* this long before it is
  // skipped. Paused time does not count. This is the window to press "Keep".
  const COUNTDOWN_MS = 3000;
  // The like and subscribe buttons can show the previous track's state, or not
  // exist yet. If one never shows up (e.g. YouTube changed its markup), treat
  // the track as not liked / not subscribed after this much playing time so
  // skipping keeps working.
  const LIKE_GIVE_UP_MS = 5000;
  // Ticks can arrive late (throttled tabs); never credit more than this per tick.
  const MAX_TICK_CREDIT_MS = 1000;

  // See NOTES.md ("Slow skip can cause a second skip") before changing this.
  const SKIP_RETRY_MS = 1500;
  const SKIP_MAX_ATTEMPTS = 3;

  let lastCheckedVideoId = null;
  let pending = { videoId: null, playedMs: 0, lastTickAt: 0 };
  let skipping = null; // { videoId, entry, attempts, lastAttemptAt }
  const keptVideoIds = new Set(); // "Keep this one", for this page session only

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

  // true / false from aria-pressed on the like button, null when the button is
  // not on the page yet.
  function isLiked() {
    const pressed = document
      .querySelector('like-button-view-model button')
      ?.getAttribute('aria-pressed');

    return pressed ? pressed === 'true' : null;
  }

  // true / false for the channel's subscribe button under the video, null when
  // the button is not on the page yet. Old markup sets a `subscribed` attribute
  // on the renderer. The newer view model has no such attribute, so there the
  // button's label is checked (its text is "Subscribe" until you subscribe, then
  // it changes), which depends on the page language being English.
  function isSubscribed() {
    const renderer = document.querySelector('#owner ytd-subscribe-button-renderer');

    if (renderer) {
      return renderer.hasAttribute('subscribed');
    }

    const button = document.querySelector('#owner yt-subscribe-button-view-model button');

    if (!button) {
      return null;
    }

    const label = (button.getAttribute('aria-label') || button.textContent).trim();

    return /^(subscribed|unsubscribe)/i.test(label);
  }

  // Player states: 1 playing, 2 paused, 3 buffering, -1 not started. If the API
  // is missing, assume playing so skipping still works.
  function isPlaying(player) {
    const state = player.getPlayerState?.();

    return state === undefined || state === 1;
  }

  function getPausedUntil() {
    try {
      const until = Number(localStorage.getItem(PAUSE_KEY));

      if (until > Date.now()) {
        return until;
      }

      if (until) {
        localStorage.removeItem(PAUSE_KEY);
      }
    } catch {
      // Storage unavailable: behave as not paused.
    }

    return 0;
  }

  function setPausedUntil(until) {
    try {
      if (until) {
        localStorage.setItem(PAUSE_KEY, String(until));
      } else {
        localStorage.removeItem(PAUSE_KEY);
      }
    } catch {
      // Storage unavailable: the pause simply won't stick.
    }
  }

  function clickNextButton() {
    document.querySelector('.ytp-next-button')?.click();
  }

  // Odd attempts use the player API, even attempts click the button, so if one
  // route is ignored the retry takes the other.
  function requestNext(player, attempt) {
    if (attempt % 2 === 1 && typeof player.nextVideo === 'function') {
      player.nextVideo();
    } else {
      clickNextButton();
    }
  }

  function logSkip(entry) {
    const label = entry.outcome === 'skipped' ? 'skipped' : 'skip failed';

    console.log(`[YT Music Skipper] ${label}`, entry);

    // Persist so the log survives reloads.
    try {
      const log = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]');
      log.push(entry);
      localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-LOG_MAX)));
    } catch {
      // Storage unavailable or full: the console line above is still there.
    }
  }

  // --- Toast (countdown + paused banner) -------------------------------------
  //
  // A fixed box at the top left of the viewport, inside a shadow root so
  // YouTube's CSS cannot touch it. It moves into the fullscreen element when
  // there is one, otherwise fullscreen would hide it.

  let toast = null; // { host, message, keepButton, pauseButton, resumeButton }
  let currentView = null;
  let renderedKey = '';

  function makeButton(label, className) {
    const button = document.createElement('button');

    button.type = 'button';
    button.className = className;
    button.textContent = label;

    return button;
  }

  function createToast() {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;top:72px;left:16px;z-index:2147483647;';

    const root = host.attachShadow({ mode: 'open' });

    // YouTube enforces Trusted Types, so assigning an HTML string to innerHTML
    // throws. Build the DOM with createElement/textContent instead, and set the
    // styles through the CSSOM (adoptedStyleSheets), which CSP does not block.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(YT_MUSIC_SKIPPER_TOAST_CSS); // defined in toast-styles.js
    root.adoptedStyleSheets = [sheet];

    const box = document.createElement('div');
    box.className = 'box';

    const message = document.createElement('span');
    message.className = 'message';

    const keepButton = makeButton('Keep this one', '');
    const pauseButton = makeButton('Pause 30 min', 'secondary');
    const resumeButton = makeButton('Resume', '');

    box.append(message, keepButton, pauseButton, resumeButton);
    root.append(box);

    const parts = { host, message, keepButton, pauseButton, resumeButton };

    parts.keepButton.addEventListener('click', () => {
      if (currentView?.mode === 'countdown') {
        keptVideoIds.add(currentView.videoId);
        render(null);
      }
    });

    parts.pauseButton.addEventListener('click', () => {
      setPausedUntil(Date.now() + PAUSE_MS);
      render(null);
    });

    parts.resumeButton.addEventListener('click', () => {
      setPausedUntil(0);
      render(null);
    });

    return parts;
  }

  function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  // Keep the banner inside the fullscreen element while there is one, otherwise
  // fullscreen hides it. Runs every tick because fullscreen can start or end
  // while the banner content is unchanged.
  function placeToast() {
    const parent = document.fullscreenElement ?? document.body;

    if (toast.host.parentElement !== parent) {
      parent.append(toast.host);
    }
  }

  function render(view) {
    const key = view
      ? JSON.stringify([view.mode, view.videoId, view.secondsLeft, view.until])
      : '';

    if (key === renderedKey) {
      if (view && toast) {
        placeToast();
      }

      return;
    }

    renderedKey = key;
    currentView = view;

    if (!view) {
      if (toast) {
        toast.host.style.display = 'none';
      }
      return;
    }

    toast ??= createToast();

    placeToast();

    const isCountdown = view.mode === 'countdown';

    toast.message.textContent = isCountdown
      ? `Skipping "${view.title}" (uploaded ${view.uploadDate}) in ${view.secondsLeft}s`
      : `Skipper paused until ${formatTime(view.until)}`;
    toast.keepButton.hidden = !isCountdown;
    toast.pauseButton.hidden = !isCountdown;
    toast.resumeButton.hidden = isCountdown;
    toast.host.style.display = '';
  }

  // --- Main loop --------------------------------------------------------------

  // Returns the toast view to show, or null for none.
  function decide(player, videoData, videoId, now) {
    if (skipping) {
      if (videoId && videoId !== skipping.videoId) {
        logSkip({ ...skipping.entry, outcome: 'skipped', attempts: skipping.attempts });
        skipping = null;
      } else if (now - skipping.lastAttemptAt >= SKIP_RETRY_MS) {
        if (skipping.attempts >= SKIP_MAX_ATTEMPTS) {
          logSkip({ ...skipping.entry, outcome: 'failed', attempts: skipping.attempts });
          skipping = null;
        } else {
          skipping.attempts += 1;
          skipping.lastAttemptAt = now;
          requestNext(player, skipping.attempts);
        }
      }

      if (skipping) {
        return null;
      }
    }

    if (!videoId || videoId === lastCheckedVideoId) {
      return null;
    }

    if (getPausedUntil() || keptVideoIds.has(videoId)) {
      lastCheckedVideoId = videoId;
      return null;
    }

    if (videoId !== pending.videoId) {
      pending = { videoId, playedMs: 0, lastTickAt: now };
    }

    const elapsed = Math.min(now - pending.lastTickAt, MAX_TICK_CREDIT_MS);
    pending.lastTickAt = now;

    if (isPlaying(player)) {
      pending.playedMs += elapsed;
    }

    const uploadDate = getUploadDate(player, videoId);

    if (!uploadDate) {
      return null; // metadata not ready yet, try again on the next tick
    }

    if (uploadDate < CUTOFF) {
      lastCheckedVideoId = videoId;
      return null;
    }

    const liked = isLiked();
    const subscribed = isSubscribed();
    const stillLoading = liked === null || subscribed === null;

    // A liked or subscribed track is kept, so there is no need to wait for the
    // other button in that case.
    if (
      pending.playedMs < COUNTDOWN_MS ||
      (!liked && !subscribed && stillLoading && pending.playedMs < LIKE_GIVE_UP_MS)
    ) {
      return {
        mode: 'countdown',
        videoId,
        title: videoData.title,
        uploadDate,
        secondsLeft: Math.max(1, Math.ceil((COUNTDOWN_MS - pending.playedMs) / 1000)),
      };
    }

    lastCheckedVideoId = videoId;

    if (liked || subscribed) {
      const reason = liked ? 'liked' : 'subscribed';

      console.log(`[YT Music Skipper] kept (${reason})`, videoData.title, uploadDate);
      return null;
    }

    skipping = {
      videoId,
      attempts: 1,
      lastAttemptAt: now,
      entry: {
        skippedAt: new Date().toISOString(),
        title: videoData.title,
        author: videoData.author,
        uploadDate,
        videoId,
        url: `https://www.youtube.com/watch?v=${videoId}`,
      },
    };
    requestNext(player, 1);

    return null;
  }

  setInterval(() => {
    const player = document.getElementById('movie_player');
    const videoData = player?.getVideoData?.();
    const videoId = videoData?.video_id;

    const view = player ? decide(player, videoData, videoId, Date.now()) : null;
    const pausedUntil = getPausedUntil();

    render(view ?? (pausedUntil ? { mode: 'paused', until: pausedUntil } : null));
  }, POLL_MS);
})();

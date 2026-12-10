// Styles for the countdown / paused banner built in content.js.
//
// Kept in a JS file, not a .css file, because the banner lives in a shadow root:
// page stylesheets (including the manifest's "css" field) cannot reach inside
// it, and a script running in the page's own context ("world": "MAIN") cannot
// fetch extension files. Both scripts run in the same context, so the constant
// below is visible to content.js. The manifest must list this file first.
//
// The long name avoids clashing with the page's own globals.

const YT_MUSIC_SKIPPER_TOAST_CSS = `
  .box {
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: 480px;
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(20, 20, 20, 0.92);
    color: #fff;
    font: 13px/1.4 system-ui, sans-serif;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
  }

  .message {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    padding: 6px 10px;
    border: 0;
    border-radius: 6px;
    background: #3ea6ff;
    color: #0b0b0b;
    font: inherit;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  button.secondary {
    background: #3a3a3a;
    color: #fff;
  }

  [hidden] {
    display: none !important;
  }
`;

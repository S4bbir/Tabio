(function () {
  "use strict";

  if (window.top !== window.self) {
    return;
  }
  if (window.__TABIO_FOCUS_MOUNTED__) {
    return;
  }
  if (!/^https?:$/i.test(window.location.protocol)) {
    return;
  }
  if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) {
    return;
  }
  window.__TABIO_FOCUS_MOUNTED__ = true;

  const STORAGE_KEY = "tabioStateV1";
  const LEGACY_STORAGE_KEY = "shortcutXStateV1";
  const NOTE_COLORS = ["#f59e0b", "#10b981", "#38bdf8", "#a855f7", "#fb7185"];

  const ICONS = {
    focus: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"></rect><path d="M9.5 4.5v15"></path><path d="M13 9.5h4"></path><path d="M13 13.5h3"></path>',
    checkSquare: '<path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>',
    note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><path d="M14 3v6h6"></path><path d="M8 13h8"></path><path d="M8 17h5"></path>',
    search: '<circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.8-3.8"></path>',
    close: '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>'
  };

  let tasks = [];
  let notes = [];
  let settings = { theme: "dark", accent: "#f8fafc", focusOnWebsites: true };
  let activeView = "tasks";
  let taskFilter = "all";
  let notesQuery = "";
  let isOpen = false;
  let isPinned = false;
  let closeTimer = 0;
  let notesSaveTimer = 0;
  let systemThemeQuery = null;

  const host = document.createElement("div");
  host.id = "tabio-focus-host";
  host.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483646; pointer-events: none;";
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      all: initial;
      font-family: "Segoe UI Variable", -apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    [hidden] {
      display: none !important;
    }

    .tb-root {
      --accent: #f8fafc;
      --accent-strong: #ffffff;
      --accent-ink: #0f172a;
      --surface: rgba(24, 27, 36, 0.66);
      --surface-solid: #141720;
      --surface-elevated: rgba(34, 38, 52, 0.78);
      --surface-muted: rgba(255, 255, 255, 0.06);
      --panel-bg: rgba(16, 19, 27, 0.78);
      --text: #f8fafc;
      --text-muted: #9ca6b8;
      --line: rgba(255, 255, 255, 0.12);
      --line-strong: rgba(255, 255, 255, 0.22);
      --glass-highlight: rgba(255, 255, 255, 0.16);
      --glass-inset: inset 0 1px 0 var(--glass-highlight);
      --danger-text: #fda4af;
      --danger-bg: rgba(225, 29, 72, 0.16);
      --danger-border: rgba(251, 113, 133, 0.34);
      --shadow-sm: 0 4px 14px rgba(0, 0, 0, 0.18);
      --shadow-md: 0 14px 34px rgba(0, 0, 0, 0.3);
      --shadow-lg: 0 28px 72px rgba(0, 0, 0, 0.46);
      --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
      color: var(--text);
      font-family: "Segoe UI Variable", -apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif;
      font-size: 14px;
      line-height: 1.45;
    }

    .tb-root[data-effective-theme="light"] {
      --accent-strong: #0f172a;
      --surface: rgba(255, 255, 255, 0.78);
      --surface-solid: #ffffff;
      --surface-elevated: rgba(255, 255, 255, 0.92);
      --surface-muted: rgba(15, 23, 42, 0.055);
      --panel-bg: rgba(250, 252, 255, 0.86);
      --text: #0f172a;
      --text-muted: #475569;
      --line: rgba(15, 23, 42, 0.11);
      --line-strong: rgba(15, 23, 42, 0.19);
      --glass-highlight: rgba(255, 255, 255, 0.8);
      --danger-text: #be123c;
      --danger-bg: rgba(225, 29, 72, 0.09);
      --danger-border: rgba(225, 29, 72, 0.28);
      --shadow-sm: 0 4px 14px rgba(15, 23, 42, 0.08);
      --shadow-md: 0 14px 34px rgba(15, 23, 42, 0.12);
      --shadow-lg: 0 26px 64px rgba(15, 23, 42, 0.2);
    }

    button, input, textarea {
      font: inherit;
      color: inherit;
    }

    button {
      cursor: pointer;
    }

    .icon {
      display: block;
      width: 17px;
      height: 17px;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.9;
    }

    .edge-trigger {
      position: fixed;
      top: 0;
      bottom: 0;
      left: 0;
      width: 14px;
      display: flex;
      align-items: center;
      padding-left: 4px;
      pointer-events: auto;
      cursor: pointer;
    }

    .edge-pill {
      display: block;
      width: 4px;
      height: 52px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--text) 28%, rgba(128, 128, 128, 0.45));
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.22);
      transition: transform 240ms var(--ease-spring), height 240ms var(--ease-spring), background-color 180ms ease;
    }

    .edge-trigger:hover .edge-pill {
      height: 82px;
      transform: scaleX(1.35);
      background: var(--accent);
    }

    .drawer {
      position: fixed;
      top: 12px;
      left: 12px;
      display: flex;
      flex-direction: column;
      width: min(444px, calc(100vw - 24px));
      height: calc(100vh - 24px);
      height: calc(100dvh - 24px);
      overflow: hidden;
      border: 1px solid var(--line-strong);
      border-radius: 26px;
      background: var(--panel-bg);
      box-shadow: var(--glass-inset), var(--shadow-lg);
      -webkit-backdrop-filter: blur(34px) saturate(180%);
      backdrop-filter: blur(34px) saturate(180%);
      opacity: 0;
      pointer-events: none;
      transform: translateX(calc(-100% - 28px)) scale(0.985);
      transition: transform 320ms var(--ease-spring), opacity 210ms ease;
    }

    .drawer.is-open {
      opacity: 1;
      pointer-events: auto;
      transform: translateX(0) scale(1);
    }

    .drawer-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 18px 20px 14px;
      border-bottom: 1px solid var(--line);
    }

    .title-wrap {
      display: flex;
      align-items: center;
      gap: 11px;
      min-width: 0;
    }

    .badge {
      display: grid;
      flex: 0 0 auto;
      place-items: center;
      width: 36px;
      height: 36px;
      border: 1px solid color-mix(in srgb, var(--accent) 28%, var(--line));
      border-radius: 12px;
      background: linear-gradient(
        145deg,
        color-mix(in srgb, var(--accent) 18%, var(--surface-elevated)),
        color-mix(in srgb, var(--accent) 6%, var(--surface))
      );
      color: var(--accent-strong);
      box-shadow: var(--glass-inset);
    }

    .heading {
      min-width: 0;
    }

    .heading strong {
      display: block;
      font-size: 1.08rem;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.15;
    }

    .heading span {
      display: block;
      margin-top: 2px;
      color: var(--text-muted);
      font-size: 0.78rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .close-btn {
      display: inline-grid;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 10px;
      background: var(--surface-muted);
      color: var(--text-muted);
      transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
    }

    .close-btn:hover {
      border-color: var(--line);
      background: var(--surface-elevated);
      color: var(--text);
    }

    .tabs {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4px;
      margin: 13px 18px 0;
      padding: 4px;
      border: 1px solid var(--line);
      border-radius: 14px;
      background: var(--surface-muted);
    }

    .tab-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      min-height: 35px;
      padding: 0 10px;
      border: 1px solid transparent;
      border-radius: 10px;
      background: transparent;
      color: var(--text-muted);
      font-size: 0.83rem;
      font-weight: 600;
      transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
    }

    .tab-btn:hover {
      color: var(--text);
    }

    .tab-btn.is-active {
      border-color: color-mix(in srgb, var(--accent) 34%, var(--line));
      background: color-mix(in srgb, var(--accent) 16%, var(--surface-solid));
      color: var(--text);
      box-shadow: var(--glass-inset), 0 2px 8px rgba(0, 0, 0, 0.14);
    }

    .tab-icon .icon {
      width: 15px;
      height: 15px;
      opacity: 0.85;
    }

    .count-pill {
      display: inline-grid;
      place-items: center;
      min-width: 20px;
      height: 20px;
      padding: 0 6px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--accent) 20%, var(--surface-muted));
      color: var(--text);
      font-size: 0.72rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .body {
      display: flex;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      padding: 15px 18px 18px;
    }

    .view {
      display: none;
    }

    .view.is-active {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 11px;
      min-height: 0;
    }

    /* Tasks */

    .progress-card {
      display: grid;
      gap: 7px;
      padding: 11px 13px;
      border: 1px solid var(--line);
      border-radius: 15px;
      background: color-mix(in srgb, var(--surface) 66%, transparent);
      box-shadow: var(--glass-inset);
    }

    .progress-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.77rem;
    }

    .progress-head span {
      color: var(--text-muted);
      font-weight: 600;
    }

    .progress-head strong {
      font-size: 0.82rem;
      font-variant-numeric: tabular-nums;
    }

    .progress-track {
      width: 100%;
      height: 6px;
      overflow: hidden;
      border-radius: 999px;
      background: var(--surface-muted);
    }

    .progress-fill {
      width: 0%;
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 70%, #38bdf8));
      transition: width 320ms var(--ease-spring);
    }

    .task-form {
      display: flex;
      flex: 0 0 auto;
      align-items: center;
      gap: 8px;
      padding: 5px 5px 5px 13px;
      border: 1px solid var(--line-strong);
      border-radius: 15px;
      background: color-mix(in srgb, var(--surface-solid) 68%, transparent);
      box-shadow: var(--glass-inset), var(--shadow-sm);
      transition: border-color 160ms ease, box-shadow 160ms ease;
    }

    .task-form:focus-within {
      border-color: color-mix(in srgb, var(--accent) 62%, var(--line-strong));
      box-shadow: var(--glass-inset), 0 0 0 3px color-mix(in srgb, var(--accent) 16%, transparent);
    }

    .task-form input {
      flex: 1;
      min-width: 0;
      height: 36px;
      border: 0;
      outline: 0;
      background: transparent;
      font-size: 0.88rem;
    }

    .task-form input::placeholder {
      color: var(--text-muted);
    }

    .primary-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 35px;
      padding: 0 14px;
      border: 1px solid color-mix(in srgb, var(--accent) 72%, rgba(0, 0, 0, 0.14));
      border-radius: 11px;
      background: var(--accent);
      color: var(--accent-ink);
      font-size: 0.81rem;
      font-weight: 700;
      white-space: nowrap;
      transition: filter 150ms ease, transform 160ms var(--ease-spring);
    }

    .primary-btn:hover {
      filter: brightness(1.06);
      transform: translateY(-1px);
    }

    .primary-btn:active {
      transform: scale(0.97);
    }

    .controls-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .filters {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 3px;
      border: 1px solid var(--line);
      border-radius: 11px;
      background: var(--surface-muted);
    }

    .filter-chip {
      min-height: 25px;
      padding: 0 10px;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--text-muted);
      font-size: 0.75rem;
      font-weight: 600;
    }

    .filter-chip:hover {
      color: var(--text);
    }

    .filter-chip.is-active {
      border-color: color-mix(in srgb, var(--accent) 30%, var(--line));
      background: color-mix(in srgb, var(--accent) 16%, var(--surface-solid));
      color: var(--text);
    }

    .clear-btn {
      padding: 4px 8px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--text-muted);
      font-size: 0.75rem;
      font-weight: 600;
    }

    .clear-btn:hover {
      background: var(--danger-bg);
      color: var(--danger-text);
    }

    .task-surface {
      display: grid;
      flex: 1;
      align-content: start;
      min-height: 0;
      overflow-y: auto;
      padding: 9px;
      border: 1px solid var(--line);
      border-radius: 17px;
      background: color-mix(in srgb, var(--surface) 44%, transparent);
      box-shadow: var(--glass-inset);
      scrollbar-width: thin;
      scrollbar-color: var(--line-strong) transparent;
    }

    .task-list {
      display: grid;
      gap: 7px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .task-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      min-height: 44px;
      padding: 8px 9px 8px 11px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: color-mix(in srgb, var(--surface-solid) 66%, transparent);
      box-shadow: var(--glass-inset);
      transition: opacity 180ms ease, border-color 150ms ease, transform 180ms var(--ease-spring);
    }

    .task-item:hover {
      border-color: var(--line-strong);
      transform: translateY(-1px);
    }

    .task-label {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 10px;
      min-width: 0;
      font-size: 0.87rem;
      font-weight: 500;
      cursor: pointer;
    }

    .task-label input[type="checkbox"] {
      -webkit-appearance: none;
      appearance: none;
      flex: 0 0 auto;
      display: grid;
      place-items: center;
      width: 19px;
      height: 19px;
      margin: 0;
      border: 1.6px solid var(--line-strong);
      border-radius: 999px;
      background: transparent;
      cursor: pointer;
      transition: background-color 150ms ease, border-color 150ms ease;
    }

    .task-label input[type="checkbox"]::after {
      content: "";
      width: 9px;
      height: 5px;
      border-left: 2px solid var(--accent-ink);
      border-bottom: 2px solid var(--accent-ink);
      transform: rotate(-45deg) scale(0) translateY(-1px);
      transition: transform 180ms var(--ease-spring);
    }

    .task-label input[type="checkbox"]:checked {
      border-color: var(--accent);
      background: var(--accent);
    }

    .task-label input[type="checkbox"]:checked::after {
      transform: rotate(-45deg) scale(1) translateY(-1px);
    }

    .task-text {
      overflow-wrap: anywhere;
    }

    .task-item.is-complete {
      opacity: 0.54;
    }

    .task-item.is-complete .task-text {
      color: var(--text-muted);
      text-decoration: line-through;
    }

    .remove-btn {
      display: grid;
      flex: 0 0 auto;
      width: 25px;
      height: 25px;
      padding: 0;
      place-items: center;
      border: 1px solid transparent;
      border-radius: 7px;
      background: transparent;
      color: var(--text-muted);
      opacity: 0.42;
      transition: opacity 140ms ease, background-color 140ms ease, color 140ms ease, border-color 140ms ease;
    }

    .task-item:hover .remove-btn,
    .task-item:focus-within .remove-btn,
    .note-card:hover .remove-btn,
    .note-card:focus-within .remove-btn {
      opacity: 1;
    }

    .remove-btn:hover {
      border-color: var(--danger-border);
      background: var(--danger-bg);
      color: var(--danger-text);
    }

    .remove-btn .icon {
      width: 14px;
      height: 14px;
    }

    .empty-box {
      display: grid;
      align-content: center;
      justify-items: center;
      gap: 7px;
      min-height: 200px;
      padding: 26px 16px;
      color: var(--text-muted);
      text-align: center;
    }

    .empty-orb {
      display: grid;
      place-items: center;
      width: 50px;
      height: 50px;
      margin-bottom: 4px;
      border: 1px solid var(--line-strong);
      border-radius: 16px;
      background: color-mix(in srgb, var(--accent) 12%, var(--surface));
      color: var(--accent-strong);
    }

    .empty-orb .icon {
      width: 22px;
      height: 22px;
    }

    .empty-box strong {
      color: var(--text);
      font-size: 0.94rem;
      font-weight: 600;
    }

    .empty-box p {
      margin: 0;
      max-width: 230px;
      font-size: 0.8rem;
    }

    /* Notes */

    .notes-toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .search-wrap {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 8px;
      height: 38px;
      padding: 0 11px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: color-mix(in srgb, var(--surface-solid) 68%, transparent);
    }

    .search-wrap:focus-within {
      border-color: color-mix(in srgb, var(--accent) 62%, var(--line-strong));
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 16%, transparent);
    }

    .search-wrap .icon {
      width: 14px;
      height: 14px;
      color: var(--text-muted);
    }

    .search-wrap input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: 0;
      outline: 0;
      background: transparent;
      font-size: 0.84rem;
    }

    .search-wrap input::placeholder {
      color: var(--text-muted);
    }

    .notes-grid {
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 2px;
      scrollbar-width: thin;
      scrollbar-color: var(--line-strong) transparent;
    }

    .note-card {
      position: relative;
      display: grid;
      gap: 7px;
      padding: 13px 14px 11px;
      border: 1px solid color-mix(in srgb, var(--note-accent, #f59e0b) 28%, var(--line));
      border-radius: 17px;
      background: linear-gradient(
        145deg,
        color-mix(in srgb, var(--note-accent, #f59e0b) 13%, var(--surface-solid)),
        color-mix(in srgb, var(--note-accent, #f59e0b) 5%, var(--surface))
      );
      box-shadow: var(--glass-inset), var(--shadow-sm);
    }

    .note-card::before {
      content: "";
      position: absolute;
      top: 13px;
      left: 0;
      width: 3px;
      height: 22px;
      border-radius: 0 4px 4px 0;
      background: var(--note-accent, #f59e0b);
    }

    .note-color-0 { --note-accent: #f59e0b; }
    .note-color-1 { --note-accent: #10b981; }
    .note-color-2 { --note-accent: #38bdf8; }
    .note-color-3 { --note-accent: #a855f7; }
    .note-color-4 { --note-accent: #fb7185; }

    .note-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .note-title {
      flex: 1;
      min-width: 0;
      padding: 0;
      border: 0;
      outline: 0;
      background: transparent;
      font-size: 0.93rem;
      font-weight: 700;
    }

    .note-title::placeholder {
      color: var(--text-muted);
      opacity: 0.72;
    }

    .note-body {
      width: 100%;
      min-height: 70px;
      padding: 0;
      resize: vertical;
      border: 0;
      outline: 0;
      background: transparent;
      font-size: 0.84rem;
      line-height: 1.5;
      opacity: 0.92;
    }

    .note-body::placeholder {
      color: var(--text-muted);
      opacity: 0.65;
    }

    .note-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-top: 7px;
      border-top: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
    }

    .color-dots {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .color-dot {
      width: 13px;
      height: 13px;
      padding: 0;
      border: 1.5px solid transparent;
      border-radius: 999px;
      background: var(--dot-color);
      opacity: 0.62;
      transition: transform 150ms var(--ease-spring), opacity 140ms ease;
    }

    .color-dot:hover {
      opacity: 1;
      transform: scale(1.18);
    }

    .color-dot.is-active {
      opacity: 1;
      border-color: var(--surface-solid);
      box-shadow: 0 0 0 2px var(--dot-color);
    }

    .note-stamp {
      color: var(--text-muted);
      font-size: 0.72rem;
    }

    .notes-foot {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
      color: var(--text-muted);
      font-size: 0.74rem;
    }

    .save-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: #10b981;
    }

    .save-dot.is-saving {
      background: #f59e0b;
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition-duration: 0.01ms !important;
      }
    }
  `;

  const root = document.createElement("div");
  root.className = "tb-root";
  root.innerHTML = `
    <div class="edge-trigger" id="edgeTrigger" aria-hidden="true">
      <span class="edge-pill"></span>
    </div>
    <section class="drawer" id="drawer" aria-hidden="true" aria-label="Tabio Focus — Tasks and notes">
      <header class="drawer-header">
        <div class="title-wrap">
          <span class="badge">${svg("focus")}</span>
          <div class="heading">
            <strong>Focus</strong>
            <span id="subtitle">Stay clear and organized</span>
          </div>
        </div>
        <button class="close-btn" id="closeBtn" type="button" title="Close (Esc)" aria-label="Close Focus">${svg("close")}</button>
      </header>
      <nav class="tabs" role="tablist" aria-label="Focus tools">
        <button class="tab-btn is-active" id="tasksTab" type="button" role="tab" aria-selected="true">
          <span class="tab-icon">${svg("checkSquare")}</span>
          <span>Tasks</span>
          <span class="count-pill" id="taskCount">0</span>
        </button>
        <button class="tab-btn" id="notesTab" type="button" role="tab" aria-selected="false">
          <span class="tab-icon">${svg("note")}</span>
          <span>Notes</span>
          <span class="count-pill" id="noteCount">0</span>
        </button>
      </nav>
      <div class="body">
        <section class="view is-active" id="tasksView" role="tabpanel">
          <div class="progress-card" id="progressCard" hidden>
            <div class="progress-head">
              <span id="progressLabel">0 of 0 completed</span>
              <strong id="progressPercent">0%</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" id="progressFill"></div></div>
          </div>
          <form class="task-form" id="taskForm" autocomplete="off">
            <input id="taskInput" type="text" maxlength="120" placeholder="What needs to get done?" aria-label="Add a task">
            <button class="primary-btn" type="submit">Add</button>
          </form>
          <div class="controls-bar" id="controlsBar" hidden>
            <div class="filters" role="tablist">
              <button class="filter-chip is-active" type="button" data-filter="all">All</button>
              <button class="filter-chip" type="button" data-filter="active">Active</button>
              <button class="filter-chip" type="button" data-filter="completed">Done</button>
            </div>
            <button class="clear-btn" id="clearDoneBtn" type="button" hidden>Clear done</button>
          </div>
          <div class="task-surface">
            <ul class="task-list" id="taskList"></ul>
            <div class="empty-box" id="taskEmpty">
              <div class="empty-orb">${svg("checkSquare")}</div>
              <strong id="emptyTitle">All clear for now</strong>
              <p id="emptyCopy">Capture a quick task above to keep your day moving.</p>
            </div>
          </div>
        </section>
        <section class="view" id="notesView" role="tabpanel" hidden>
          <div class="notes-toolbar">
            <div class="search-wrap">
              ${svg("search")}
              <input id="notesSearch" type="search" maxlength="60" placeholder="Search notes..." aria-label="Search notes">
            </div>
            <button class="primary-btn" id="addNoteBtn" type="button">+ New</button>
          </div>
          <div class="notes-grid" id="notesGrid"></div>
          <div class="notes-foot">
            <span class="save-dot" id="saveDot"></span>
            <span id="saveStatus">Saved automatically</span>
          </div>
        </section>
      </div>
    </section>
  `;

  shadow.append(style, root);

  const el = {
    edgeTrigger: shadow.getElementById("edgeTrigger"),
    drawer: shadow.getElementById("drawer"),
    subtitle: shadow.getElementById("subtitle"),
    closeBtn: shadow.getElementById("closeBtn"),
    tasksTab: shadow.getElementById("tasksTab"),
    notesTab: shadow.getElementById("notesTab"),
    taskCount: shadow.getElementById("taskCount"),
    noteCount: shadow.getElementById("noteCount"),
    tasksView: shadow.getElementById("tasksView"),
    notesView: shadow.getElementById("notesView"),
    progressCard: shadow.getElementById("progressCard"),
    progressLabel: shadow.getElementById("progressLabel"),
    progressPercent: shadow.getElementById("progressPercent"),
    progressFill: shadow.getElementById("progressFill"),
    taskForm: shadow.getElementById("taskForm"),
    taskInput: shadow.getElementById("taskInput"),
    controlsBar: shadow.getElementById("controlsBar"),
    clearDoneBtn: shadow.getElementById("clearDoneBtn"),
    taskList: shadow.getElementById("taskList"),
    taskEmpty: shadow.getElementById("taskEmpty"),
    emptyTitle: shadow.getElementById("emptyTitle"),
    emptyCopy: shadow.getElementById("emptyCopy"),
    notesSearch: shadow.getElementById("notesSearch"),
    addNoteBtn: shadow.getElementById("addNoteBtn"),
    notesGrid: shadow.getElementById("notesGrid"),
    saveDot: shadow.getElementById("saveDot"),
    saveStatus: shadow.getElementById("saveStatus"),
    filterBtns: Array.from(shadow.querySelectorAll("[data-filter]"))
  };

  function svg(name) {
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  }

  function uid() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
      return globalThis.crypto.randomUUID();
    }
    return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function safeColor(value, fallback) {
    return /^#[0-9a-f]{6}$/i.test(String(value || "")) ? value : fallback;
  }

  function readableTextColor(hex) {
    const color = safeColor(hex, "#f8fafc").slice(1);
    const r = parseInt(color.slice(0, 2), 16);
    const g = parseInt(color.slice(2, 4), 16);
    const b = parseInt(color.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 145 ? "#0f172a" : "#ffffff";
  }

  function normalizeTasks(raw) {
    return (Array.isArray(raw) ? raw : [])
      .map((t) => ({
        id: String((t && t.id) || uid()),
        text: String((t && t.text) || "").trim().slice(0, 120),
        completed: Boolean(t && t.completed)
      }))
      .filter((t) => t.text);
  }

  function normalizeNotes(raw) {
    if (typeof raw === "string") {
      const text = raw.slice(0, 30000);
      return text.trim() ? [{ id: uid(), title: "", text, color: 0, updatedAt: Date.now() }] : [];
    }
    return (Array.isArray(raw) ? raw : []).slice(0, 100).map((n, index) => ({
      id: String((n && n.id) || uid()),
      title: String((n && n.title) || "").slice(0, 80),
      text: String((n && n.text) || "").slice(0, 5000),
      color: Math.min(4, Math.max(0, Number.isFinite(Number(n && n.color)) ? Number(n.color) : index % 5)),
      updatedAt: Number.isFinite(Number(n && n.updatedAt)) ? Number(n.updatedAt) : 0
    }));
  }

  function applyTheme() {
    const enabled = settings.focusOnWebsites !== false;
    host.style.display = enabled ? "" : "none";
    if (!enabled && isOpen) {
      closeDrawer();
    }
    const systemDark = typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const effective = settings.theme === "light" ? "light" : settings.theme === "dark" ? "dark" : systemDark ? "dark" : "light";
    root.dataset.effectiveTheme = effective;
    const accent = safeColor(settings.accent, "#f8fafc");
    root.style.setProperty("--accent", accent);
    root.style.setProperty("--accent-ink", readableTextColor(accent));
  }

  function applyStatePayload(raw) {
    const data = raw && typeof raw === "object" ? raw : {};
    const rawSettings = data.settings && typeof data.settings === "object" ? data.settings : {};
    settings = {
      theme: ["system", "light", "dark"].includes(rawSettings.theme) ? rawSettings.theme : "dark",
      accent: safeColor(rawSettings.accent, "#f8fafc"),
      focusOnWebsites: rawSettings.focusOnWebsites !== false
    };
    tasks = normalizeTasks(data.tasks);
    const editingNote = Boolean(notesSaveTimer) || (shadow.activeElement && el.notesGrid.contains(shadow.activeElement));
    if (!editingNote) {
      notes = normalizeNotes(data.notes);
      renderNotes();
    }
    applyTheme();
    renderTasks();
  }

  async function loadInitialState() {
    try {
      const result = await chrome.storage.local.get([STORAGE_KEY, LEGACY_STORAGE_KEY]);
      const stored = result[STORAGE_KEY] || result[LEGACY_STORAGE_KEY] || {};
      applyStatePayload(stored);
    } catch (error) {
      // Extension context may be invalidated after reload.
    }
  }

  async function persistOrganizerPatch(patch) {
    try {
      const result = await chrome.storage.local.get([STORAGE_KEY, LEGACY_STORAGE_KEY]);
      const current = result[STORAGE_KEY] || result[LEGACY_STORAGE_KEY] || {};
      const next = { ...current, ...patch };
      await chrome.storage.local.set({ [STORAGE_KEY]: next });
    } catch (error) {
      // Ignore if extension context invalidated.
    }
  }

  function updateSubtitle() {
    if (activeView === "notes") {
      el.subtitle.textContent = notes.length === 0
        ? "Capture quick thoughts"
        : `${notes.length} ${notes.length === 1 ? "saved note" : "saved notes"}`;
      return;
    }
    const pending = tasks.filter((t) => !t.completed).length;
    if (tasks.length === 0) {
      el.subtitle.textContent = "Stay clear and organized";
    } else if (pending === 0) {
      el.subtitle.textContent = "All tasks completed";
    } else {
      el.subtitle.textContent = `${pending} ${pending === 1 ? "task" : "tasks"} remaining`;
    }
  }

  function renderTasks() {
    el.taskList.replaceChildren();
    const total = tasks.length;
    const done = tasks.filter((t) => t.completed).length;
    const pending = total - done;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    const visible = tasks.filter((t) => {
      if (taskFilter === "active") return !t.completed;
      if (taskFilter === "completed") return t.completed;
      return true;
    });

    visible.forEach((task) => {
      const li = document.createElement("li");
      li.className = `task-item${task.completed ? " is-complete" : ""}`;
      li.dataset.id = task.id;

      const label = document.createElement("label");
      label.className = "task-label";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = task.completed;
      const span = document.createElement("span");
      span.className = "task-text";
      span.textContent = task.text;
      label.append(cb, span);

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "remove-btn";
      rm.dataset.action = "remove";
      rm.setAttribute("aria-label", `Delete ${task.text}`);
      rm.innerHTML = svg("close");

      li.append(label, rm);
      el.taskList.append(li);
    });

    el.taskCount.textContent = String(pending);
    el.progressCard.hidden = total === 0;
    el.progressLabel.textContent = `${done} of ${total} completed`;
    el.progressPercent.textContent = `${pct}%`;
    el.progressFill.style.width = `${pct}%`;
    el.controlsBar.hidden = total === 0;
    el.clearDoneBtn.hidden = done === 0;
    el.taskEmpty.hidden = visible.length > 0;

    if (visible.length === 0) {
      if (total === 0) {
        el.emptyTitle.textContent = "All clear for now";
        el.emptyCopy.textContent = "Capture a quick task above to keep your day moving.";
      } else if (taskFilter === "active") {
        el.emptyTitle.textContent = "Everything is done";
        el.emptyCopy.textContent = "Nice work! All of your tasks are checked off.";
      } else {
        el.emptyTitle.textContent = "No completed tasks yet";
        el.emptyCopy.textContent = "Check off a task to see it appear here.";
      }
    }
    updateSubtitle();
  }

  function formatRelativeTime(timestamp) {
    if (!timestamp) return "Saved";
    const diff = Date.now() - timestamp;
    if (diff < 60000) return "Just now";
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(timestamp));
  }

  function renderNotes() {
    el.notesGrid.replaceChildren();
    el.noteCount.textContent = String(notes.length);
    updateSubtitle();

    const filtered = notesQuery
      ? notes.filter((n) => n.title.toLowerCase().includes(notesQuery) || n.text.toLowerCase().includes(notesQuery))
      : notes;

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "empty-box";
      const h = document.createElement("strong");
      h.textContent = notesQuery ? "No matching notes" : "No notes yet";
      const p = document.createElement("p");
      p.textContent = notesQuery
        ? "Try another keyword or clear search."
        : "Click + New above to jot down ideas, links, or reminders.";
      empty.append(h, p);
      el.notesGrid.append(empty);
      return;
    }

    filtered.forEach((note, idx) => {
      const card = document.createElement("article");
      card.className = `note-card note-color-${note.color}`;
      card.dataset.id = note.id;

      const head = document.createElement("div");
      head.className = "note-head";

      const titleInput = document.createElement("input");
      titleInput.type = "text";
      titleInput.className = "note-title";
      titleInput.maxLength = 80;
      titleInput.value = note.title || "";
      titleInput.placeholder = "Untitled note";
      titleInput.setAttribute("aria-label", `Note ${idx + 1} title`);

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "remove-btn";
      rm.dataset.action = "delete";
      rm.setAttribute("aria-label", "Delete note");
      rm.innerHTML = svg("close");
      head.append(titleInput, rm);

      const body = document.createElement("textarea");
      body.className = "note-body";
      body.maxLength = 5000;
      body.value = note.text;
      body.placeholder = "Write something...";
      body.setAttribute("aria-label", `Note ${idx + 1} content`);

      const foot = document.createElement("div");
      foot.className = "note-foot";

      const dots = document.createElement("div");
      dots.className = "color-dots";
      NOTE_COLORS.forEach((hex, cIdx) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = `color-dot${note.color === cIdx ? " is-active" : ""}`;
        dot.style.setProperty("--dot-color", hex);
        dot.dataset.action = "color";
        dot.dataset.color = String(cIdx);
        dot.setAttribute("aria-label", `Note color ${cIdx + 1}`);
        dots.append(dot);
      });

      const stamp = document.createElement("span");
      stamp.className = "note-stamp";
      stamp.textContent = formatRelativeTime(note.updatedAt);

      foot.append(dots, stamp);
      card.append(head, body, foot);
      el.notesGrid.append(card);
    });
  }

  function setView(view) {
    activeView = view === "notes" ? "notes" : "tasks";
    const showTasks = activeView === "tasks";
    el.tasksView.hidden = !showTasks;
    el.notesView.hidden = showTasks;
    el.tasksView.classList.toggle("is-active", showTasks);
    el.notesView.classList.toggle("is-active", !showTasks);
    el.tasksTab.classList.toggle("is-active", showTasks);
    el.notesTab.classList.toggle("is-active", !showTasks);
    el.tasksTab.setAttribute("aria-selected", String(showTasks));
    el.notesTab.setAttribute("aria-selected", String(!showTasks));
    updateSubtitle();
  }

  function clearCloseTimer() {
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = 0;
    }
  }

  function scheduleClose() {
    if (closeTimer || !isOpen || isPinned) {
      return;
    }
    closeTimer = setTimeout(() => {
      closeTimer = 0;
      if (!isPinned) {
        closeDrawer();
      }
    }, 220);
  }

  function openDrawer(pin = false) {
    clearCloseTimer();
    if (settings.focusOnWebsites === false) {
      return;
    }
    if (pin) {
      isPinned = true;
    }
    if (isOpen) {
      return;
    }
    isOpen = true;
    isPinned = Boolean(pin);
    el.drawer.classList.add("is-open");
    el.drawer.setAttribute("aria-hidden", "false");
  }

  function closeDrawer() {
    clearCloseTimer();
    isPinned = false;
    if (!isOpen) {
      return;
    }
    isOpen = false;
    if (notesSaveTimer) {
      clearTimeout(notesSaveTimer);
      notesSaveTimer = 0;
      persistOrganizerPatch({ notes });
      el.saveStatus.textContent = "Saved automatically";
      el.saveDot.classList.remove("is-saving");
    }
    el.drawer.classList.remove("is-open");
    el.drawer.setAttribute("aria-hidden", "true");
  }

  // Edge hover + click-to-pin + hover-away auto-close when unpinned
  el.edgeTrigger.addEventListener("pointerenter", () => openDrawer(false));
  el.edgeTrigger.addEventListener("click", () => openDrawer(true));
  el.drawer.addEventListener("pointerenter", clearCloseTimer);
  el.drawer.addEventListener("pointerdown", (event) => {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    if (path.includes(el.closeBtn)) {
      return;
    }
    clearCloseTimer();
    isPinned = true;
  });
  el.closeBtn.addEventListener("click", closeDrawer);

  document.addEventListener("pointermove", (event) => {
    if (!isOpen || isPinned) {
      return;
    }
    const panelRight = 12 + el.drawer.offsetWidth;
    const inSafeZone =
      event.clientX <= panelRight + 18 &&
      event.clientY >= 0 &&
      event.clientY <= window.innerHeight;
    if (inSafeZone) {
      clearCloseTimer();
    } else {
      scheduleClose();
    }
  }, { passive: true });

  document.documentElement.addEventListener("pointerleave", () => {
    if (isOpen && !isPinned) {
      scheduleClose();
    }
  });

  document.addEventListener("pointerdown", (event) => {
    if (!isOpen) {
      return;
    }
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    if (!path.includes(el.drawer) && !path.includes(el.edgeTrigger)) {
      closeDrawer();
    }
  });

  // Prevent host site keyboard shortcuts from firing while typing inside Focus
  ["keydown", "keyup", "keypress"].forEach((evtName) => {
    el.drawer.addEventListener(evtName, (event) => {
      if (evtName === "keydown" && event.key === "Escape") {
        event.stopPropagation();
        closeDrawer();
        return;
      }
      event.stopPropagation();
    });
  });

  el.tasksTab.addEventListener("click", () => setView("tasks"));
  el.notesTab.addEventListener("click", () => setView("notes"));

  el.filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      taskFilter = btn.dataset.filter || "all";
      el.filterBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
      renderTasks();
    });
  });

  el.taskForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = el.taskInput.value.trim();
    if (!text) return;
    tasks.unshift({ id: uid(), text: text.slice(0, 120), completed: false });
    el.taskInput.value = "";
    if (taskFilter === "completed") {
      taskFilter = "all";
      el.filterBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.filter === "all"));
    }
    renderTasks();
    await persistOrganizerPatch({ tasks });
    el.taskInput.focus();
  });

  el.taskList.addEventListener("change", async (event) => {
    if (event.target.type !== "checkbox") return;
    const id = event.target.closest(".task-item")?.dataset.id;
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    task.completed = event.target.checked;
    renderTasks();
    await persistOrganizerPatch({ tasks });
  });

  el.taskList.addEventListener("click", async (event) => {
    const rm = event.target.closest('[data-action="remove"]');
    if (!rm) return;
    const id = rm.closest(".task-item")?.dataset.id;
    tasks = tasks.filter((t) => t.id !== id);
    renderTasks();
    await persistOrganizerPatch({ tasks });
  });

  el.clearDoneBtn.addEventListener("click", async () => {
    tasks = tasks.filter((t) => !t.completed);
    renderTasks();
    await persistOrganizerPatch({ tasks });
  });

  el.notesSearch.addEventListener("input", (event) => {
    notesQuery = event.target.value.trim().toLowerCase();
    renderNotes();
  });

  el.addNoteBtn.addEventListener("click", async () => {
    if (notes.length >= 100) return;
    if (notesQuery) {
      notesQuery = "";
      el.notesSearch.value = "";
    }
    const note = { id: uid(), title: "", text: "", color: notes.length % 5, updatedAt: Date.now() };
    notes.unshift(note);
    renderNotes();
    await persistOrganizerPatch({ notes });
    el.notesGrid.querySelector(`[data-id="${note.id}"] .note-title`)?.focus();
  });

  el.notesGrid.addEventListener("input", (event) => {
    const card = event.target.closest(".note-card");
    if (!card) return;
    const note = notes.find((n) => n.id === card.dataset.id);
    if (!note) return;
    if (event.target.classList.contains("note-title")) {
      note.title = event.target.value.slice(0, 80);
    } else if (event.target.classList.contains("note-body")) {
      note.text = event.target.value.slice(0, 5000);
    } else {
      return;
    }
    note.updatedAt = Date.now();
    const stamp = card.querySelector(".note-stamp");
    if (stamp) stamp.textContent = "Just now";
    el.saveStatus.textContent = "Saving…";
    el.saveDot.classList.add("is-saving");
    clearTimeout(notesSaveTimer);
    notesSaveTimer = setTimeout(async () => {
      notesSaveTimer = 0;
      await persistOrganizerPatch({ notes });
      el.saveStatus.textContent = "Saved automatically";
      el.saveDot.classList.remove("is-saving");
    }, 450);
  });

  el.notesGrid.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const card = btn.closest(".note-card");
    if (!card) return;
    if (btn.dataset.action === "color") {
      const note = notes.find((n) => n.id === card.dataset.id);
      if (!note) return;
      const nextColor = Math.min(4, Math.max(0, Number(btn.dataset.color) || 0));
      note.color = nextColor;
      card.className = `note-card note-color-${nextColor}`;
      card.querySelectorAll(".color-dot").forEach((d) => {
        d.classList.toggle("is-active", Number(d.dataset.color) === nextColor);
      });
      await persistOrganizerPatch({ notes });
      return;
    }
    if (btn.dataset.action === "delete") {
      notes = notes.filter((n) => n.id !== card.dataset.id);
      renderNotes();
      await persistOrganizerPatch({ notes });
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    const updated = changes[STORAGE_KEY]?.newValue || changes[LEGACY_STORAGE_KEY]?.newValue;
    if (updated) {
      applyStatePayload(updated);
    }
  });

  if (typeof window.matchMedia === "function") {
    systemThemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    systemThemeQuery.addEventListener("change", applyTheme);
  }

  function mount() {
    if (!document.documentElement) return;
    document.documentElement.append(host);
    loadInitialState();
  }

  if (document.documentElement) {
    mount();
  } else {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  }
})();

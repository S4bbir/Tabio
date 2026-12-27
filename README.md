# Tabio

A Manifest V3 Chrome extension that replaces the New Tab page with a refined, frosted-glass shortcut launcher and productivity workspace.

![Tabio New Tab Preview](store-assets/tabio-preview.png)

## Features

- Unlimited shortcuts with drag-and-drop ordering and middle-click to open in a new tab
- Circular, rounded, or square glassmorphic shortcut tiles with brand-aware tinting
- Starter shortcuts for Google, YouTube, Facebook, LinkedIn, ChatGPT, and Email
- Local profile popover with custom username and uploaded avatar
- Automatic favicons, text badges, custom image URLs, or uploaded local icon images
- Smart brand color suggestions with manual overrides and one-click reset
- Saved groups with add, rename, delete, optional group tabs, and A–Z sorting
- Custom columns, icon size, spacing, shape, labels, and center/top page position
- Optional live clock (12h/24h, left/center/right alignment) and editable top links
- Dark, light, or system theme with automatic wallpaper luminance contrast detection
- Round color pickers with visible color names, curated presets, wallpaper upload/URL, and adjustable dim level
- Floating Focus drawer (left-edge hover or toolbar button) with persistent Tasks and autosaving sticky Notes
- Google search bar with exact shortcut matching (`Ctrl/Cmd + K`)
- Cached local weather from Open-Meteo using a chosen city or browser location
- JSON export/import backup and Chrome storage with `localStorage` fallback (plus automatic migration from legacy ShortcutX data)

## Load In Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder:

   `Tabio`

Open a new tab after loading it.

## Files

- `manifest.json` — Registers the Manifest V3 extension and New Tab override.
- `newtab.html` — New Tab workspace, floating Customize side panel, and Focus drawer.
- `styles.css` — Layered glassmorphism, animations, themes, typography, and responsive layouts.
- `app.js` — State storage/migration, shortcuts, groups, settings, weather, tasks, notes, import/export, and search.
- `focus-overlay.js` — Shadow-DOM Focus drawer (Tasks & Notes) accessible on websites.
- `assets/icon-*.png` — Extension icons.

## Support Tabio

Tabio is free. If it helps you, you can [support it on SupportKori](https://www.supportkori.com/s4bbir) with a card, bKash or Nagad.

# Write

A quiet place to write: one text area, a tiny menu, nothing else. Plain HTML/CSS/JS, no build step, hosted on GitHub Pages.

- What it does and why: [docs/spec.md](docs/spec.md)
- Vocabulary: [GLOSSARY.md](GLOSSARY.md)
- Decisions that look odd but are deliberate: [docs/adr/](docs/adr/)

## Run it locally

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000>. `localhost` counts as a secure context, so the service worker, File System Access API, clipboard and `CompressionStream` all work.

Tests for the pure modules (share links, line operations, file helpers) run in the browser: open <http://localhost:8000/test.html>. The tab title shows ✓ or ✗ with the count.

The service worker caches the site. While developing, it fetches from the network first, so a normal reload shows your changes. If something looks stale, DevTools → Application → Service workers → Unregister.

### Check it under a sub-path (like GitHub Pages)

GitHub Pages serves the site from `/<repo>/`, not `/`. All paths are relative, but to see it for yourself, serve the parent folder:

```bash
python3 -m http.server 8001 --directory ..
```

Then open <http://localhost:8001/write/> (use this folder's name).

## Keyboard

Cmd on macOS, Ctrl elsewhere.

| Keys | Action |
| --- | --- |
| Mod+K | Cut line (or every line the selection touches) |
| Mod+D | Duplicate line |
| Mod+↑ / Mod+↓ | Move line up / down |
| Mod+O | Open… |
| Mod+S | Save (in place, once a file is open or saved) |
| Mod+Shift+S | Save as… |
| Mod+Shift+L | Copy as link |

A "line" is everything between two newlines, so in prose it's a paragraph.

## Ship a change

Commit and push to `main`. GitHub Pages redeploys in about a minute. The service worker is network-first, so the next online load picks up the new version without a version bump.

## Regenerate the icons

```bash
python3 tools/make-icons.py
```

## Before calling it done

- [ ] Light/dark switch, caret colour, column width, autosave and caret position across reload
- [ ] Every shortcut, and Cmd+Z after each one
- [ ] Open/save on Chromium desktop (in place, the "changed on disk" prompt, CRLF file round-trip), and on Safari/Firefox (file input + download)
- [ ] Share links: emoji and Indonesian text round-trip, a long document, a deliberately truncated link
- [ ] Android, once live: install it, then send a share link to yourself on WhatsApp and Discord and open it. Check it opens in Chrome or the installed app, not a chat app's own browser (that has separate storage)

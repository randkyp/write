# Spec

A quiet place to write: one text area, almost no UI, zero settings. Personal use only, desktop and mobile, hosted as static files on GitHub Pages.

Vocabulary is defined in [GLOSSARY.md](../GLOSSARY.md). Hard-to-reverse decisions live in [adr/](adr/).

Status: **design settled** (grilling complete, 2026-11-29).

## Non-goals

- No accounts, backend, sync service or analytics.
- No rich text or Markdown preview.
- No spellchecker of our own. The platform's is used on mobile only (see Editor).
- No settings panel.
- No framework or build step. Plain HTML/CSS/JS.

## Hosting

- GitHub Pages, static files only, served from a sub-path (`/<repo>/`). All paths in HTML, CSS, manifest and service worker are relative so the repo name never appears in code.
- Installable PWA: `manifest.webmanifest` with `start_url: "./"` and `scope: "./"`; service worker registered as `./sw.js` (scope is the repo sub-path); icons 192, 512 and maskable.
- Service worker is **network-first**: online loads always fetch fresh files and refresh the cache; offline loads serve the cache. No version bumping, no "refresh to update" prompt.

## Editor

- A plain `<textarea>`, the only element on screen apart from the menu and transient toasts.
- Font: Source Sans 3 Regular (400) only, self-hosted woff2, subset Latin + Latin Extended, `font-display: swap`. Body ~18–19px on desktop, tuned on a phone.
- Theme: automatic light/dark via `prefers-color-scheme`. No toggle.
- Caret: steady, not blinking (`caret-animation: manual`; browsers without support still blink, and faking a caret isn't worth it). `caret-color` `#e84700` (light) / `#ff6a2b` (dark). The same orange is the only accent, used sparingly (focus ring, menu active state, open-file dot).
- Layout: full width with comfortable side padding on mobile; centred column of ~65–75 characters on desktop. Bottom padding so text never sits under the menu button.
- Viewport meta includes `interactive-widget=resizes-content` so fixed-bottom UI stays above the Android keyboard.
- Input attributes: `autocapitalize="sentences"`. Spellcheck off on desktop, on for touch devices (`(pointer: coarse)`), because Android keyboards drop autocorrect and suggestions when `spellcheck="false"`. `autocorrect="off"` on desktop only.
- No placeholder. Tab keeps its default focus-moving behaviour.
- No `text-wrap: pretty`: Safari re-balances the whole paragraph, so earlier lines shift while typing. Tried and rejected.
- Autofocus on desktop only (on mobile it would pop the keyboard).

## Persistence

- Autosave of the **Buffer** to localStorage, so nothing is lost on reload or crash.
- Caret and scroll position are saved and restored on reload.
- `navigator.storage.persist()` is requested to reduce eviction risk.
- The **Buffer** is per browser. A **Share link** lands in whichever browser opens it (on Android, the default browser), so the app should be installed from that same browser.
- Multiple tabs: when another tab saves, a background tab adopts the new text (`storage` event), so there is only ever one **Buffer**. The background tab loses its undo history; acceptable.

## Keyboard shortcuts

Cmd on macOS, Ctrl elsewhere. All call `preventDefault()` so they beat browser shortcuts.

| Shortcut | Action |
| --- | --- |
| Mod+K | Cut the current **Line**(s) to the clipboard |
| Mod+D | Duplicate the current **Line**(s) |
| Mod+Up / Mod+Down | Move the current **Line**(s) up / down |
| Mod+O | Open… |
| Mod+S | Save (back to the **Open file** if any, else Save as) |
| Mod+Shift+S | Save as… (always shows the picker) |
| Mod+Shift+L | Copy as link |

- Every line operation is exactly one undo step (see [ADR 0002](adr/0002-execcommand-for-undoable-edits.md)).
- Mobile: no shortcut UI. Handlers work if a hardware keyboard is paired.

### Line operation rules

- A **Line** is newline-delimited; in prose that is a whole paragraph.
- With a selection, operations act on every **Line** the selection touches, as a block.
- Each Mod+K replaces the clipboard (no kill-ring appending).
- Clipboard content after a cut is always the line text plus `"\n"`, even for the last line without a trailing newline.
- Cutting the last line also removes the newline before it, so no blank line is left behind.
- Cutting an empty line removes it; clipboard gets `"\n"`.
- After a cut, the caret is at the start of the line that took the cut line's place.
- Duplicate inserts the copy below and puts the caret on the copy, same column.
- Moving past the top or bottom does nothing.
- The clipboard is written **first**. If that fails or is denied, nothing is deleted and a toast says "Couldn't copy, line kept".

## Menu

The only persistent UI: a small "⋯" button, bottom-right, on every device.

- ~35% opacity at rest; fades out completely while typing; returns after ~1.5 s idle, or on mouse move or scroll.
- A real `<button>`, reachable with Tab from the textarea. Opens a small popover above itself with three items: **Copy as link**, **Open…**, **Save…**, plus **Restore previous** only while a **Previous** exists.
- Esc or clicking outside closes it; Up/Down move between items. After any action or close, focus returns to the textarea with the caret where it was.
- Below the items, a small non-interactive word count.
- A tiny orange dot on the button when the **Buffer** differs from the **Open file**'s last-read or last-written content. No **Open file**, no dot.

### Copy as link

- Builds a **Share link** only when chosen. The URL is never rewritten while typing.
- Payload format: see [ADR 0001](adr/0001-share-link-payload-in-fragment.md).
- After copying, a brief confirmation shows the link length, e.g. "Link copied · 1,812 chars".
  - Above 2,000 chars it adds "· too long for Discord" (Discord's message limit).
  - Above ~65,000 chars it adds "· too long for most chats" instead (WhatsApp's limit).
- The copy goes through `new ClipboardItem({'text/plain': promise})` so Safari still counts it as part of the click despite async compression.
- Empty **Buffer**: toast "Nothing to share", nothing copied.
- **Payload** is `1.` + base64url (`.` is not in the base64url alphabet, so the tag separates cleanly).
- On load with a payload: decode it, then clear the fragment with `history.replaceState` — also when decoding fails, so a reload doesn't repeat the error.
  - Damaged/truncated: "This link is incomplete or damaged. Your text wasn't changed."
  - Unknown version: "This link needs a newer version. Reload and try again."
  - The **Buffer** is never touched on failure.

### Incoming text (share link or opened file)

- Incoming text replaces the **Buffer** immediately. The old **Buffer** is kept as **Previous** (persisted, survives reload).
- A toast offers "Loaded from link · Undo" (or "Opened name.txt · Undo") for a few seconds.
- If the **Buffer** is empty or identical to the incoming text, it loads silently and **Previous** is not touched.
- **Restore previous** swaps **Buffer** and **Previous** (so neither is lost), including each one's **Open file** association.
- Text from a **Share link** drops the **Open file** association, so Mod+S can't overwrite a file with unrelated text.

### Open… / Save…

- File System Access API (`showOpenFilePicker` / `showSaveFilePicker`) where supported, so a file can be opened and saved back in place.
- Elsewhere: `<input type="file">` to open, a download to save (each save is a new download).
- On the fallback path the **Open file** still keeps its name, line ending and the open-file dot; saving downloads a file with the same name.
- Open accepts `.txt`, `.md` and any `text/*`.
- Save keeps an opened file's name and extension. A new file defaults to `.txt`, named after the first line of the **Buffer**, slugified, ~40 chars max (`a-quiet-place-to-write.txt`). If the first line is empty, it falls back to the date (`2026-11-29.txt`).
- The **Open file**'s name appears only in the tab title: `name.txt · Write`.
- Chromium: the file handle is kept in IndexedDB, so the **Open file** survives reload. The first Mod+S after a reload re-requests write permission (it is a user gesture).
- Before writing back, compare the file's `lastModified` with our last read/write. If it changed on disk, native `confirm("name.txt changed on disk. Overwrite?")`.
- Line endings: a CRLF file is saved back as CRLF; new files use LF. A UTF-8 BOM is stripped on open. The **Buffer** is written exactly, with no trailing newline added.

## Toasts

- One at a time, bottom-centre, above the keyboard. 3 s, or 8 s when it carries an Undo button. A new toast replaces the old one.
- `aria-live="polite"`. Tapping a toast doesn't steal focus from the textarea.

## Look

- Name: **Write** (tab title, manifest `name`, home-screen label).
- Icon: a single orange vertical caret bar on a rounded square in the background colour; plus a maskable variant with safe-zone padding. Drawn as SVG, exported to PNG.
- Light: background `#fbfaf7`, text `#1f1f1f`. Dark: background `#161616`, text `#e6e3dc`.
- Line-height 1.6, column `max-width: 68ch`. Desktop 19px; mobile 18px with 20px side padding.
- `theme-color` meta per scheme, matching the background.

## Code layout

Native ES modules, no build step.

- `index.html`, `style.css`
- `app.js` — wiring
- `lines.js` — pure line-operation logic (returns range + replacement)
- `link.js` — **Payload** encode/decode
- `file.js` — open/save, both API paths
- `sw.js`, `manifest.webmanifest`, `fonts/`, `icons/`
- `test.html` — imports the pure modules and runs plain assertions in the browser; no framework.

## Local development

- `python3 -m http.server 8000` from the repo root, open `http://localhost:8000` (a secure context).
- Sub-path check before deploying: serve the parent folder and open `http://localhost:8000/<repo>/`.

Copy-all is not a menu item; select-all + copy covers it.

## Testing checklist (before calling it done)

- Light/dark switch, caret colour, column width, autosave across reload, caret restore.
- Every shortcut, and undo after each one.
- Open/save on Chromium desktop and on the fallback path.
- Share links: round-trip emoji and Indonesian/non-ASCII text; a long document; a deliberately truncated link.
- Android phone once live, including a share link sent via WhatsApp (primary) and Discord. Check whether that app opens links in its own WebView: a WebView has separate storage, so the link lands in a throwaway **Buffer**.

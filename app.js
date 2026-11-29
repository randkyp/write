import { encode, decode } from './link.js';
import * as lines from './lines.js';
import * as files from './file.js';
import { getHandle, setHandle } from './idb.js';

// Vocabulary (see GLOSSARY.md): Buffer, Line, Previous, Open file, Share link, Payload.

const KEY = {
  buffer: 'write.buffer',
  view: 'write.view', // { s, e, top }: caret, selection and scroll
  file: 'write.file', // Open file description, or absent
  previous: 'write.previous', // { text, file }, or absent
};

const ta = document.getElementById('text');
const menu = document.getElementById('menu');
const menuButton = document.getElementById('menu-button');
const popover = document.getElementById('popover');
const dot = document.getElementById('dot');
const countEl = document.getElementById('count');
const restoreItem = popover.querySelector('[data-action="restore"]');
const toastEl = document.getElementById('toast');

const coarse = matchMedia('(pointer: coarse)').matches;
const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);

let file = null; // Open file description { name, eol, hash, lastModified }
let handle = null; // FileSystemFileHandle for the Open file, where supported

// ---- Storage ---------------------------------------------------------------

const store = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    } catch {
      // Quota or privacy mode: nothing sensible to do but keep going.
    }
  },
  json(key) {
    try {
      return JSON.parse(store.get(key));
    } catch {
      return null;
    }
  },
};

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 300);
}

function saveNow() {
  clearTimeout(saveTimer);
  store.set(KEY.buffer, ta.value);
  saveView();
  updateChrome();
}

function saveView() {
  store.set(KEY.view, { s: ta.selectionStart, e: ta.selectionEnd, top: ta.scrollTop });
}

function setBuffer(text) {
  ta.value = text;
  ta.setSelectionRange(0, 0);
  ta.scrollTop = 0;
  saveNow();
}

function setFile(newFile, newHandle) {
  file = newFile ?? null;
  handle = newHandle ?? null;
  store.set(KEY.file, file);
  setHandle('current', handle);
  updateChrome();
}

// Title shows the Open file's name; the dot shows it differs from the Buffer.
function updateChrome() {
  document.title = file ? `${file.name} · Write` : 'Write';
  dot.hidden = !(file && files.hash(ta.value) !== file.hash);
}

// ---- Incoming text: Share link or opened file --------------------------------

// Replace the Buffer, keeping the old one as Previous (unless it was empty or
// identical), and offer a one-tap undo.
async function receive(text, newFile, newHandle, message) {
  const current = ta.value;
  if (text === current) {
    if (newFile) setFile(newFile, newHandle);
    return;
  }
  const keepPrevious = current !== '';
  if (keepPrevious) {
    store.set(KEY.previous, { text: current, file });
    await setHandle('previous', handle);
  }
  setBuffer(text);
  setFile(newFile, newHandle);
  if (keepPrevious) toast(message, { label: 'Undo', run: restorePrevious });
}

// Swap Buffer and Previous (with their Open files), so neither is ever lost.
async function restorePrevious() {
  const prev = store.json(KEY.previous);
  if (!prev) return;
  const prevHandle = (await getHandle('previous')) ?? null;
  store.set(KEY.previous, { text: ta.value, file });
  await setHandle('previous', handle);
  setBuffer(prev.text);
  setFile(prev.file, prevHandle);
  toast('Restored previous', { label: 'Undo', run: restorePrevious });
}

async function receiveLink() {
  const payload = location.hash.slice(1);
  if (!payload) return;
  // Clear the fragment first, even on failure, so a reload can't replay it.
  history.replaceState(null, '', location.pathname + location.search);
  const result = await decode(payload);
  if (!result.ok) {
    toast(
      result.reason === 'version'
        ? 'This link needs a newer version. Reload and try again.'
        : "This link is incomplete or damaged. Your text wasn't changed.",
    );
    return;
  }
  await receive(result.text, null, null, 'Loaded from link');
}

// ---- Actions -----------------------------------------------------------------

async function copyLink() {
  const text = ta.value;
  if (!text) {
    toast('Nothing to share');
    return;
  }
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  const link = encode(text).then((payload) => `${base}#${payload}`);
  try {
    // Handing the clipboard a promise keeps Safari's user-gesture check happy
    // even though compression is async.
    await navigator.clipboard.write([
      new ClipboardItem({ 'text/plain': link.then((l) => new Blob([l], { type: 'text/plain' })) }),
    ]);
  } catch {
    try {
      await navigator.clipboard.writeText(await link);
    } catch {
      toast("Couldn't copy the link");
      return;
    }
  }
  const n = (await link).length;
  const warning = n > 65000 ? ' · too long for most chats' : n > 2000 ? ' · too long for Discord' : '';
  toast(`Link copied · ${n.toLocaleString('en-US')} chars${warning}`);
}

async function openFile() {
  let result;
  try {
    result = await files.open();
  } catch (err) {
    console.error(err);
    toast("Couldn't open the file");
    return;
  }
  if (result) await receive(result.text, result.file, result.handle, `Opened ${result.file.name}`);
}

async function saveFile({ as = false } = {}) {
  const inPlace = files.canSaveInPlace && handle && !as;
  try {
    const result = await files.save(ta.value, file, handle, { as });
    if (!result) return;
    setFile(result.file, result.handle);
    if (!inPlace) toast(files.canSaveInPlace ? `Saved ${result.file.name}` : `Downloaded ${result.file.name}`);
  } catch (err) {
    console.error(err);
    toast("Couldn't save the file");
  }
}

// Apply a Line edit as one native undo step (see docs/adr/0002).
function applyEdit(edit) {
  ta.focus();
  ta.setSelectionRange(edit.start, edit.end);
  const ok =
    edit.text === ''
      ? document.execCommand('delete')
      : document.execCommand('insertText', false, edit.text);
  if (!ok) {
    ta.setRangeText(edit.text, edit.start, edit.end);
    ta.dispatchEvent(new Event('input'));
  }
  ta.setSelectionRange(edit.selStart, edit.selEnd);
}

function lineOp(fn) {
  return () => {
    const edit = fn(ta.value, ta.selectionStart, ta.selectionEnd);
    if (edit) applyEdit(edit);
  };
}

// Clipboard first: if it fails, nothing is deleted.
async function cutLine() {
  const value = ta.value;
  const edit = lines.cut(value, ta.selectionStart, ta.selectionEnd);
  if (!edit) return;
  try {
    await navigator.clipboard.writeText(edit.clipboard);
  } catch {
    toast("Couldn't copy, line kept");
    return;
  }
  if (ta.value === value) applyEdit(edit);
}

const ACTIONS = {
  link: copyLink,
  open: openFile,
  save: () => saveFile(),
  restore: restorePrevious,
};

// ---- Keyboard ----------------------------------------------------------------

const SHORTCUTS = {
  k: { run: cutLine, inText: true },
  d: { run: lineOp(lines.duplicate), inText: true },
  ArrowUp: { run: lineOp(lines.moveUp), inText: true },
  ArrowDown: { run: lineOp(lines.moveDown), inText: true },
  o: { run: openFile },
  s: { run: () => saveFile() },
  'shift+s': { run: () => saveFile({ as: true }) },
  'shift+l': { run: copyLink },
};

document.addEventListener('keydown', (e) => {
  if (e.isComposing || e.altKey) return;
  const mod = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!mod) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const shortcut = SHORTCUTS[(e.shiftKey ? 'shift+' : '') + key];
  if (!shortcut || (shortcut.inText && e.target !== ta)) return;
  e.preventDefault();
  closeMenu();
  shortcut.run();
});

// ---- Menu --------------------------------------------------------------------

const modLabel = isMac ? '⌘' : 'Ctrl+';
const shiftLabel = isMac ? '⇧' : 'Shift+';
for (const kbd of popover.querySelectorAll('kbd')) {
  if (coarse) kbd.remove();
  else kbd.textContent = modLabel + kbd.dataset.keys.replace('shift+', shiftLabel);
}

function visibleItems() {
  return [...popover.querySelectorAll('[role="menuitem"]')].filter((b) => !b.hidden);
}

function openMenu() {
  const words = (ta.value.match(/\S+/g) || []).length;
  countEl.textContent = `${words.toLocaleString('en-US')} ${words === 1 ? 'word' : 'words'}`;
  restoreItem.hidden = !store.get(KEY.previous);
  popover.hidden = false;
  menu.classList.add('open');
  menuButton.setAttribute('aria-expanded', 'true');
  visibleItems()[0].focus();
}

// Return focus to the textarea on desktop; on touch that would pop the keyboard.
function closeMenu({ refocus = false } = {}) {
  if (popover.hidden) return;
  popover.hidden = true;
  menu.classList.remove('open');
  menuButton.setAttribute('aria-expanded', 'false');
  if (refocus && !coarse) ta.focus();
}

menuButton.addEventListener('click', () => (popover.hidden ? openMenu() : closeMenu({ refocus: true })));

popover.addEventListener('click', (e) => {
  const item = e.target.closest('[data-action]');
  if (!item) return;
  closeMenu({ refocus: true });
  ACTIONS[item.dataset.action]();
});

popover.addEventListener('keydown', (e) => {
  const items = visibleItems();
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const step = e.key === 'ArrowDown' ? 1 : -1;
    items[(i + step + items.length) % items.length].focus();
  } else if (e.key === 'Escape' || e.key === 'Tab') {
    e.preventDefault();
    closeMenu({ refocus: true });
  }
});

menuButton.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu({ refocus: true });
});

document.addEventListener('pointerdown', (e) => {
  if (!popover.hidden && !menu.contains(e.target)) closeMenu();
});

// Fade the menu out while typing; bring it back after a pause or on movement.
let typingTimer;
function stopTyping() {
  clearTimeout(typingTimer);
  document.body.classList.remove('typing');
}
ta.addEventListener('input', () => {
  document.body.classList.add('typing');
  clearTimeout(typingTimer);
  typingTimer = setTimeout(stopTyping, 1500);
});
document.addEventListener('mousemove', stopTyping, { passive: true });
ta.addEventListener('scroll', stopTyping, { passive: true });

// ---- Toast -------------------------------------------------------------------

let toastTimer;
function toast(message, action) {
  clearTimeout(toastTimer);
  toastEl.replaceChildren(message);
  if (action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action.label;
    // Don't take focus from the textarea.
    button.addEventListener('pointerdown', (e) => e.preventDefault());
    button.addEventListener('click', () => {
      hideToast();
      action.run();
    });
    toastEl.append(button);
  }
  toastEl.hidden = false;
  toastTimer = setTimeout(hideToast, action ? 8000 : 3000);
}

function hideToast() {
  clearTimeout(toastTimer);
  toastEl.hidden = true;
}

// ---- Startup -----------------------------------------------------------------

ta.spellcheck = coarse;
if (coarse) ta.removeAttribute('autocorrect');

ta.addEventListener('input', scheduleSave);
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNow();
});
let viewTimer;
ta.addEventListener('scroll', () => {
  clearTimeout(viewTimer);
  viewTimer = setTimeout(saveView, 300);
}, { passive: true });

// Another tab saved: adopt its state so there is only ever one Buffer.
addEventListener('storage', async (e) => {
  if (e.key === KEY.buffer && e.newValue !== null && e.newValue !== ta.value) {
    const { selectionStart: s, selectionEnd: end } = ta;
    ta.value = e.newValue;
    ta.setSelectionRange(Math.min(s, ta.value.length), Math.min(end, ta.value.length));
  }
  if (e.key === KEY.file) {
    file = store.json(KEY.file);
    handle = file ? ((await getHandle('current')) ?? null) : null;
  }
  updateChrome();
});

addEventListener('hashchange', receiveLink);

async function start() {
  ta.value = store.get(KEY.buffer) ?? '';
  file = store.json(KEY.file);
  if (file && files.canSaveInPlace) handle = (await getHandle('current')) ?? null;

  const view = store.json(KEY.view);
  if (view) {
    const len = ta.value.length;
    ta.setSelectionRange(Math.min(view.s, len), Math.min(view.e, len));
  }
  if (!coarse) ta.focus({ preventScroll: true });
  if (view) ta.scrollTop = view.top;
  updateChrome();

  await receiveLink();

  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker:', err));
  }
}

start();

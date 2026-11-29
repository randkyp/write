// Open / save. Uses the File System Access API where available (save in place),
// otherwise <input type="file"> and a download. An Open file is described by
// a plain object { name, eol, hash, lastModified } plus, where supported,
// a FileSystemFileHandle kept separately (it can't go into localStorage).

export const canSaveInPlace = 'showOpenFilePicker' in window && 'showSaveFilePicker' in window;

const PICKER_TYPES = [
  {
    description: 'Text',
    accept: { 'text/plain': ['.txt', '.text'], 'text/markdown': ['.md', '.markdown'] },
  },
];

// ---- Pure helpers ----------------------------------------------------------

// Strip a BOM, detect the line ending, normalise to LF (the textarea does too).
export function readText(raw) {
  const text = raw.replace(/^﻿/, '');
  const eol = /\r\n/.test(text) ? '\r\n' : '\n';
  return { text: text.replace(/\r\n?/g, '\n'), eol };
}

export function toDisk(text, eol) {
  return eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
}

// Default name for a new file: the first Line, slugified, or today's date.
export function suggestedName(text, today = new Date()) {
  const first = text.split('\n', 1)[0];
  let slug = first
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length > 40) {
    slug = slug.slice(0, 41);
    const cut = slug.lastIndexOf('-');
    slug = (cut > 10 ? slug.slice(0, cut) : slug.slice(0, 40)).replace(/-+$/, '');
  }
  if (!slug) {
    const pad = (n) => String(n).padStart(2, '0');
    slug = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  }
  return slug + '.txt';
}

// Cheap content fingerprint (FNV-1a) so we can tell whether the Buffer still
// matches the Open file without keeping a second copy of the text.
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + ':' + text.length;
}

// ---- Open --------------------------------------------------------------------

// Resolves to { text, file, handle } or null if the user cancelled.
export async function open() {
  if (canSaveInPlace) {
    let handle;
    try {
      [handle] = await window.showOpenFilePicker({ types: PICKER_TYPES, id: 'write' });
    } catch (err) {
      if (err.name === 'AbortError') return null;
      throw err;
    }
    return fromFile(await handle.getFile(), handle);
  }
  const f = await pickWithInput();
  return f ? fromFile(f, null) : null;
}

async function fromFile(f, handle) {
  const { text, eol } = readText(await f.text());
  return { text, handle, file: { name: f.name, eol, hash: hash(text), lastModified: f.lastModified } };
}

function pickWithInput() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,.text,.md,.markdown,text/*';
    input.addEventListener('change', () => resolve(input.files[0] || null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

// ---- Save --------------------------------------------------------------------

// Resolves to { file, handle } describing what was written, or null if cancelled.
// `file`/`handle` describe the current Open file (either may be null).
export async function save(text, file, handle, { as = false } = {}) {
  const eol = file?.eol ?? '\n';
  const name = file?.name ?? suggestedName(text);

  if (!canSaveInPlace) {
    download(toDisk(text, eol), name);
    return { file: { name, eol, hash: hash(text), lastModified: null }, handle: null };
  }

  let target = as ? null : handle;
  if (!target) {
    try {
      target = await window.showSaveFilePicker({ suggestedName: name, types: PICKER_TYPES, id: 'write' });
    } catch (err) {
      if (err.name === 'AbortError') return null;
      throw err;
    }
  } else {
    if (!(await ensureWritable(target))) return null;
    const onDisk = await target.getFile();
    if (file?.lastModified && onDisk.lastModified !== file.lastModified) {
      if (!confirm(`${target.name} changed on disk. Overwrite?`)) return null;
    }
  }

  const writable = await target.createWritable();
  await writable.write(toDisk(text, eol));
  await writable.close();
  const written = await target.getFile();
  return {
    file: { name: target.name, eol, hash: hash(text), lastModified: written.lastModified },
    handle: target,
  };
}

async function ensureWritable(handle) {
  const opts = { mode: 'readwrite' };
  if ((await handle.queryPermission(opts)) === 'granted') return true;
  return (await handle.requestPermission(opts)) === 'granted';
}

function download(content, name) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

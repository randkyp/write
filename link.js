// Share link Payload: "<version>." + base64url(deflate-raw(UTF-8 text)).
// See docs/adr/0001-share-link-payload-in-fragment.md. Never drop support for
// a version that has been issued: old links live on in chat histories.

const VERSION = '1';

export async function encode(text) {
  const bytes = new TextEncoder().encode(text);
  const compressed = await pipe(bytes, new CompressionStream('deflate-raw'));
  return `${VERSION}.${toBase64Url(compressed)}`;
}

// Returns { ok: true, text } or { ok: false, reason: 'damaged' | 'version' }.
export async function decode(payload) {
  const match = /^(\d+)\.([A-Za-z0-9_-]*)$/.exec(payload);
  if (!match) return { ok: false, reason: 'damaged' };
  if (match[1] !== VERSION) return { ok: false, reason: 'version' };
  try {
    const compressed = fromBase64Url(match[2]);
    const bytes = await pipe(compressed, new DecompressionStream('deflate-raw'));
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, text };
  } catch {
    return { ok: false, reason: 'damaged' };
  }
}

async function pipe(bytes, transform) {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s) {
  if (s.length % 4 === 1) throw new Error('bad base64 length');
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

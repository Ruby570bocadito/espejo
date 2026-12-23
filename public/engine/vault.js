// One secret opens everything, and it never reaches the server.
//
// A company's space is a random secret, and so is each of its teams. They travel only in
// the part of a link that browsers keep to themselves, after the #. Four things come out
// of a secret: the name the server files it under, the proof that you may use it, the key
// that locks what is inside, and the labels that let the server count without knowing
// what it is counting. The server only ever sees the name, the proof and the labels.

const utf8 = new TextEncoder();
const VERSION = utf8.encode('espejo v1');

export function toText(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
export const toBytes = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));

export const newSecret = () => toText(crypto.getRandomValues(new Uint8Array(16)));
export const isSecret = (text) => typeof text === 'string' && /^[\w-]{22}$/.test(text);

// What the server keeps instead of a proof. A proof is 256 random bits, so nobody can
// work back from this, and a stolen copy of the server cannot be used to get in.
export const fingerprint = async (proof) => toText(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8.encode(proof))));

export async function unlock(secret) {
  // Without https, a browser gives a page nothing to lock with.
  if (!globalThis.crypto?.subtle) throw new Error('insecure');
  if (!isSecret(secret)) throw new Error('That link is not complete.');
  const root = await crypto.subtle.importKey('raw', toBytes(secret), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const part = (purpose) => ({ name: 'HKDF', hash: 'SHA-256', salt: VERSION, info: utf8.encode(purpose) });
  const bits = async (purpose, bytes) => toText(new Uint8Array(await crypto.subtle.deriveBits(part(purpose), root, bytes * 8)));
  const [id, proof, lock, stamp] = await Promise.all([
    bits('name', 16),
    bits('proof', 32),
    crypto.subtle.deriveKey(part('contents'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    crypto.subtle.deriveKey(part('labels'), root, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']),
  ]);
  const bound = utf8.encode(id); // a sealed text only opens where it was sealed

  return {
    id,
    proof,
    async seal(value) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bound }, lock, utf8.encode(JSON.stringify(value))));
      const whole = new Uint8Array(iv.length + sealed.length);
      whole.set(iv);
      whole.set(sealed, iv.length);
      return toText(whole);
    },
    async open(text) {
      const whole = toBytes(text);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: whole.subarray(0, 12), additionalData: bound }, lock, whole.subarray(12));
      return JSON.parse(new TextDecoder().decode(plain));
    },
    label: async (text) => toText(new Uint8Array(await crypto.subtle.sign('HMAC', stamp, utf8.encode(text))).subarray(0, 12)),
  };
}

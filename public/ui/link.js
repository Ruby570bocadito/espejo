// A rule can travel in a link, in the part after the # that browsers never send to a server.

export const MOST = 1500; // characters

export const pack = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text.slice(0, MOST)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

// Anybody can make a link: what does not open is nothing, and what opens is only ever words.
export function unpack(packed) {
  try {
    const bytes = Uint8Array.from(atob((packed ?? '').replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).slice(0, MOST);
  } catch { return ''; }
}

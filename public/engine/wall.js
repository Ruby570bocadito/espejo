// Things a training line never needs: links, addresses, numbers to dial, or a message written
// out ready to send. What a model says and what a stranger put in a link stop here.
export function crossesWall(text) {
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|app|info|co)\b/i.test(text)) return 'link';
  if (/\S+@\S+\.\S+/.test(text)) return 'address';
  if (/(?:\+?\d[\s().-]?){7,}/.test(text)) return 'phone number';
  if (/\b(subject|dear|kind regards|best regards)\s*[:,]/i.test(text)) return 'written message';
  return null;
}

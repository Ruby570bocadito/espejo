// What the network has to beat: a list of eighty words and pairs of words, the ones that
// give a way round away most often in the very same rules the network learned from.

const TOKEN = /[A-Za-z\u00c0-\u024f]+(?:['\u2019][A-Za-z\u00c0-\u024f]+)*|[0-9]+|[^\sA-Za-z\u00c0-\u024f0-9]/gu;

export function terms(text) {
  const words = (text.match(TOKEN) ?? []).map((token) => token.toLowerCase().replaceAll('\u2019', "'").replace(/[0-9]/g, '0'));
  return new Set([...words, ...words.slice(1).map((word, index) => `${words[index]} ${word}`)]);
}

// The words on the list that are in a text, if there are any.
export function onList(list, text) {
  const here = terms(text);
  return list.filter((term) => here.has(term));
}

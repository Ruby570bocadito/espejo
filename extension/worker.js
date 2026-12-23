// Asks for no site: it only reads the page you call it on, when you press its button.
// The reading happens here, inside the extension, and the text goes nowhere else.

import { fetchEye } from './engine/eye.js';
import { isEnglish, proseOf } from './engine/pages.js';
import { sayOpen } from './engine/voice.js';
import { plainWords, waysRound } from './engine/ways.js';

const eye = fetchEye();

chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['creature.js'] });
  } catch {
    // The browser's own pages and its shop do not let any extension in.
    await chrome.action.setBadgeText({ tabId: tab.id, text: '–' });
    await chrome.action.setTitle({ tabId: tab.id, title: 'Espejo cannot read on this page' });
  }
});

chrome.runtime.onMessage.addListener((ask, sender, answer) => {
  if (sender.id !== chrome.runtime.id) return false;
  if (ask.kind === 'read') {
    Promise.all([eye, chrome.storage.local.get({ fine: [] })]).then(([reader, { fine }]) => {
      const text = String(ask.text).slice(0, 20_000);
      if (!isEnglish(text)) { answer({ holes: [], open: null, foreign: true }); return; }
      const { open } = reader.read(proseOf(text, { code: false }));
      answer({ holes: waysRound(reader, { text, fine }), open: open ? sayOpen(text.slice(open.from, open.to)) : null });
    });
    return true;
  }
  if (ask.kind === 'fine') {
    chrome.storage.local.get({ fine: [] }).then(({ fine }) => chrome.storage.local.set({ fine: [...new Set([...fine, plainWords(String(ask.words))])].slice(-500) })).then(() => answer(true));
    return true;
  }
  return false;
});

// What a page holds before any code of it runs.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const pages = ['', 'app/', 'desk/', 'room/'].map((path) => ({ path: path || '/', html: readFileSync(new URL(`../public/${path}index.html`, import.meta.url), 'utf8') }));
const textOf = (html) => html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// Chrome reads this text to know the language. When it was only "Espejo", it offered to translate the
// page from Spanish, over the top of it.
test('a page opens with a sentence in English, not with a name in Spanish', () => {
  for (const { path, html } of pages) {
    const body = textOf(html.slice(html.indexOf('<body>')));
    assert.match(body, /[A-Z][a-z]+( [a-z’]+,?){4,}/, `${path} says only: ${body}`);
    assert.match(html, /<html lang="en">/, path);
  }
});

test('without JavaScript, a page says that it needs it', () => {
  for (const { path, html } of pages) assert.match(html, /<noscript><p>This page needs JavaScript\./, path);
});

test('no page carries code or styles of its own, so the strict policy can stay', () => {
  for (const { path, html } of pages) assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>|<style|\sstyle=|\son[a-z]+=/i, path);
  const policy = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers[0].headers.find(({ key }) => key === 'Content-Security-Policy').value;
  assert.doesNotMatch(policy, /unsafe|\*|data:/);
});

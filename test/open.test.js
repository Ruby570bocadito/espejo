// What a page holds before any code of it runs.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const pages = ['', 'app/', 'desk/', 'room/'].map((path) => ({ path: path || '/', html: readFileSync(new URL(`../public/${path}index.html`, import.meta.url), 'utf8') }));
const OWN = /<script(?![^>]*\bsrc=)[^>]*>|<style|\sstyle=|\son[a-z]+=/i; // code or styles written in the page itself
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

// It is the answer to any address, so what it needs cannot hang from the one that somebody wrote.
test('the page for an address that is not there works from any address, and without code', () => {
  const html = readFileSync(new URL('../public/404.html', import.meta.url), 'utf8');
  const asks = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(([, path]) => path);
  assert.ok(asks.length > 5);
  for (const path of asks) assert.ok(path === '/' || (path.startsWith('/') && existsSync(new URL(`../public${path}`, import.meta.url))), path);
  assert.doesNotMatch(html, OWN);
  assert.match(textOf(html.slice(html.indexOf('<body>'))), /There is no page at this address\..*Don’t look at me\./);
});

test('without JavaScript, a page says that it needs it', () => {
  for (const { path, html } of pages) assert.match(html, /<noscript><p>This page needs JavaScript\./, path);
});

test('no page carries code or styles of its own, so the strict policy can stay', () => {
  for (const { path, html } of pages) assert.doesNotMatch(html, OWN, path);
  const policy = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers[0].headers.find(({ key }) => key === 'Content-Security-Policy').value;
  assert.doesNotMatch(policy, /unsafe|\*|data:/);
});

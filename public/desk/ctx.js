// What the sections share: the space that is open, the map of attacks and today's date.

import { today } from '../engine/practice.js';
import { getJson } from '../ui/dom.js';

const [map, recorded] = await Promise.all([getJson('../scenarios/signin.json'), getJson('../recordings/pages.json')]);

export const ctx = { map, pages: recorded.pages, day: today(), server: new URL('..', location.href).href, space: null, sample: false, draw: () => {}, go: () => {} };
export const company = () => ctx.space.state.company;

// Saves a change and draws the section again. If it cannot be saved, it says so.
export async function change(work) {
  await ctx.space.change(work);
  ctx.draw();
}

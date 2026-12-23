// One of the readers of the exam. It has a network to itself, so the page never waits for it.

import { look } from './exam.js';
import { fetchEye } from './eye.js';

const eye = await fetchEye();
onmessage = ({ data }) => postMessage(data.map((text) => look(eye, text).length > 0));
postMessage('ready');

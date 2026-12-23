// The network in a worker of its own. First it is given the file, so that the page asks for it only
// once, and then texts: it answers whether it grins at each.

import { look } from './exam.js';
import { createEye } from './eye.js';

let eye = null;

onmessage = ({ data }) => {
  if (eye) {
    postMessage(data.map((text) => look(eye, text).length > 0));
    return;
  }
  eye = createEye(data);
  postMessage('ready');
};

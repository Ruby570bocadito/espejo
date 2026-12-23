// The network in a worker of its own. First it is given the file, so that the page asks for it only
// once, and then texts: it answers how sure it is of each, and 0 is quiet.

import { sureness } from './exam.js';
import { createEye } from './eye.js';

let eye = null;

onmessage = ({ data }) => {
  if (eye) {
    postMessage(data.map((text) => sureness(eye, text)));
    return;
  }
  eye = createEye(data);
  postMessage('ready');
};

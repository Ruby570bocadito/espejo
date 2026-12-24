// An address with no page behind it. The words are in the page already, and here it only shrugs them off.

import { $, speakingTime } from './ui/dom.js';
import { createMirror } from './ui/mirror.js';

const mirror = createMirror($('dani'), $('reflection'));
mirror.it('shrug');
mirror.copying(false);
mirror.talk(speakingTime($('line').textContent) / 1000 + 0.3);

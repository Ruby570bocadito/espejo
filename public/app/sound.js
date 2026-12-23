// A ring, and a voice that is already on this phone. Neither sounds until you ask for it.

const voicesFor = (language) => (globalThis.speechSynthesis?.getVoices() ?? []).filter(({ lang, localService }) => localService && lang.toLowerCase().startsWith(language));
export const canSpeak = (language) => voicesFor(language).length > 0;
// Some browsers only fill the list once somebody has asked for it.
globalThis.speechSynthesis?.getVoices();

export function speak(line, language, moving) {
  const [voice] = voicesFor(language);
  if (!voice) return;
  speechSynthesis.cancel();
  const said = Object.assign(new SpeechSynthesisUtterance(line), { voice, lang: voice.lang, pitch: 0.75, rate: 1.05 });
  said.onstart = () => moving(30);
  said.onend = () => moving(0);
  speechSynthesis.speak(said);
}
export const hush = () => globalThis.speechSynthesis?.cancel();

// Two short rings and a rest, until somebody picks up. Returns how to stop it. A call that a
// link opens rings before anybody has touched the page, and until then no browser lets it buzz.
export function ring(aloud) {
  const buzz = (times) => { if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate?.(times); };
  buzz([380, 180, 380]);
  const again = setInterval(buzz, 3000, [380, 180, 380]);
  const stop = [() => clearInterval(again), () => buzz(0)];
  if (aloud) {
    const sound = new AudioContext();
    const loud = new GainNode(sound, { gain: 0 });
    loud.connect(sound.destination);
    for (const frequency of [440, 480]) {
      const tone = new OscillatorNode(sound, { frequency });
      tone.connect(loud);
      tone.start();
    }
    for (let at = 0; at < 60; at += 3) for (const start of [at, at + 0.56]) {
      loud.gain.setTargetAtTime(0.08, sound.currentTime + start, 0.012);
      loud.gain.setTargetAtTime(0, sound.currentTime + start + 0.38, 0.02);
    }
    stop.push(() => sound.close());
  }
  return () => { for (const one of stop.splice(0)) one(); };
}

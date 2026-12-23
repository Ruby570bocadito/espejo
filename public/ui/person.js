// Dani, drawn once and used twice: the second copy is flipped by the page.
// Flat shapes, one light from the top left, colours by class. A pose is a list
// of numbers and frame() turns the numbers into attributes.

export const REST = {
  shrug: 0, lean: 0, headX: 0, headY: 0, tilt: 0,
  turn: 0.9, // 1 faces the mirror, 0 faces the player
  nod: 0, lookX: 0.55, lookY: 0.05, open: 1, squint: 0, blink: 0,
  browL: 0, browR: 0, angleL: 0, angleR: 0,
  smile: 0.6, wide: 1, gap: 0, smirk: 0,
};

const n = (value) => Math.round(value * 10) / 10;

export function person(id, badge) {
  const eye = (side, x) => `
    <g data-p="eye${side}">
      <ellipse class="white" rx="20" ry="23"/>
      <g data-p="pupil${side}"><circle class="iris" r="12"/><circle class="pupil" r="7.5"/><circle class="glint" cx="-4" cy="-4.5" r="3.6"/></g>
      <clipPath id="${id}${side}"><ellipse rx="21" ry="24"/></clipPath>
      <g clip-path="url(#${id}${side})"><path class="lid" data-p="lid${side}" d="M-34 -84H34V0Q0 7 -34 0Z"/><path class="lid" data-p="low${side}" d="M-34 84H34V0Q0 -8 -34 0Z"/></g>
    </g>
    <path class="hair" data-p="brow${side}" d="M${x} 4C-12 -9 6 -9 21 -2C24 2 21 6 17 5C4 1 -8 2 -18 9C-23 10 -25 7 ${x} 4Z"/>`;
  return `
  <svg class="person" viewBox="0 0 420 480" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" focusable="false">
    <g class="window"><path class="sky" d="M18 46H196V262H18Z"/><circle class="sun" cx="76" cy="108" r="30"/><circle class="bite" cx="90" cy="98" r="28"/><path class="bar" d="M101 46H113V262H101ZM18 172H196V184H18Z"/></g>
    <g class="breath">
      <path class="cloth" data-p="torso"/>
      <path class="cloth2" data-p="fold"/>
      <path class="skin2" d="M176 262V326Q210 366 246 326V262Z"/>
      <path class="cloth2" data-p="collar" d="M158 328Q210 380 264 328Q272 340 262 352Q210 400 160 352Q150 340 158 328Z"/>
      <path class="strap" d="M172 350L203 408M250 350L217 408"/>
      <g class="badge"><path class="card" d="M174 402H246V446H174Z"/><path class="strap2" d="M174 402H246V413H174Z"/><text x="210" y="436" text-anchor="middle">${badge}</text></g>
      <g data-p="head">
        <path class="hair" data-p="back" d="M106 192C98 108 150 72 212 72C280 72 322 116 315 194C313 240 308 270 294 296C268 312 150 312 126 296C112 270 108 240 106 192Z"/>
        <g data-p="far"><path class="gear" d="M-15 -14A15 15 0 0 1 15 -14V22A15 15 0 0 1 -15 22Z"/></g>
        <path class="skin" d="M126 180C126 128 160 102 211 102C264 102 297 132 298 182C299 242 263 298 213 298C161 298 126 242 126 180Z"/>
        <path class="skin2" d="M298 182C299 242 263 298 213 298C192 298 175 290 162 278C232 284 270 246 274 188C276 152 268 126 254 110C284 124 297 150 298 182Z"/>
        <g data-p="face">
          <path class="nose" data-p="nose" d="M-2 10Q13 26 -5 30"/>
          ${eye('L', -22)}
          ${eye('R', -22)}
          <path class="mouth" data-p="mouth"/><path class="teeth" data-p="teeth"/>
        </g>
        <path class="hair" data-p="front" d="M116 204C104 132 140 84 206 82C204 58 224 42 252 46C240 56 240 70 246 86C292 96 316 134 308 192C302 172 290 158 274 148C258 168 228 174 194 160C172 151 158 158 149 178C143 192 139 206 132 218C124 218 118 214 116 204Z"/>
        <path class="shine" data-p="shine" d="M152 122C166 106 188 98 210 98C190 106 174 116 164 130C158 134 150 130 152 122Z"/>
        <path class="band" data-p="band"/>
        <path class="boom" data-p="boom"/>
        <ellipse class="gear" data-p="mic" rx="11" ry="8"/>
        <g data-p="near"><path class="gear" d="M-18 -16A18 18 0 0 1 18 -16V24A18 18 0 0 1 -18 24Z"/><path class="gear2" d="M-8 -10A8 8 0 0 1 8 -10V18A8 8 0 0 1 -8 18Z"/></g>
      </g>
    </g>
    <path class="desk" d="M0 456H420V480H0Z"/>
    <g class="phone"><path class="gear" d="M322 456L332 424H398L408 456Z"/><path class="gear2" d="M346 434H384V446H346Z"/><path class="gear" d="M320 424C320 408 336 404 346 412H384C394 404 410 408 410 424C402 428 394 426 390 420H340C336 426 328 428 320 424Z"/></g>
  </svg>`;
}

// For a picture that does not move.
export function stand(root, pose = REST) {
  for (const [part, values] of Object.entries(frame(pose))) for (const [name, value] of Object.entries(values)) root.querySelector(`[data-p="${part}"]`)?.setAttribute(name, value);
}

export function frame(v) {
  const s = v.shrug;
  const near = 126 + v.turn * 24;
  const far = 298 - v.turn * 18;
  const faceX = 210 + v.turn * 23;
  const faceY = 202 + v.nod * 12;
  const open = Math.max(0, Math.min(1.1, v.open)) * (1 - v.blink);
  const w = 25 * v.wide;
  const up = v.smile * 15;
  const [lx, ly, rx, ry] = [-w, -v.smile * 6 + v.smirk * 4, w, -v.smile * 6 - v.smirk * 10];
  const eye = (x, squeeze) => `translate(${n(x)} -2) scale(${n(1 - squeeze) || 1} 1)`;
  return {
    torso: { d: `M40 470C42 ${n(406 - 20 * s)} 80 ${n(354 - 34 * s)} 158 ${n(332 - 6 * s)}H264C342 ${n(354 - 34 * s)} 378 ${n(406 - 20 * s)} 380 470Z` },
    fold: { d: `M380 470C378 ${n(406 - 20 * s)} 342 ${n(354 - 34 * s)} 264 ${n(332 - 6 * s)}C300 ${n(360 - 20 * s)} 322 410 318 470Z` },
    head: { transform: `translate(${n(v.headX + v.lean * 16)} ${n(v.headY - v.lean * 3)}) rotate(${n(v.tilt + v.lean * 4)} 210 306)` },
    back: { transform: `translate(${n(-v.turn * 6)} 0)` },
    front: { transform: `translate(${n(v.turn * 7)} ${n(v.nod * 3)})` },
    shine: { transform: `translate(${n(v.turn * 7)} ${n(v.nod * 3)})` },
    face: { transform: `translate(${n(faceX)} ${n(faceY)})` },
    nose: { transform: `translate(${n(v.turn * 9)} 0)` },
    eyeL: { transform: eye(-37 + v.turn * 3, 0) },
    eyeR: { transform: eye(37 - v.turn * 5, v.turn * 0.24) },
    pupilL: { transform: `translate(${n(v.lookX * 8)} ${n(v.lookY * 9)})` },
    pupilR: { transform: `translate(${n(v.lookX * 8)} ${n(v.lookY * 9)})` },
    lidL: { transform: `translate(0 ${n(-27 + (1 - open) * 50)}) rotate(${n(v.angleL * 0.7)})` },
    lidR: { transform: `translate(0 ${n(-27 + (1 - open) * 50)}) rotate(${n(v.angleR * 0.7)})` },
    lowL: { transform: `translate(0 ${n(27 - v.squint * 16)})` },
    lowR: { transform: `translate(0 ${n(27 - v.squint * 16)})` },
    browL: { transform: `translate(${n(-38 + v.turn * 3)} ${n(-38 - v.browL * 11)}) rotate(${n(v.angleL)})` },
    browR: { transform: `translate(${n(37 - v.turn * 5)} ${n(-38 - v.browR * 11)}) scale(-1 1) rotate(${n(-v.angleR)})` },
    mouth: {
      transform: `translate(${n(v.turn * 3)} 58)`,
      d: `M${n(lx)} ${n(ly)}Q0 ${n(up)} ${n(rx)} ${n(ry)}Q0 ${n(up + v.gap * 40)} ${n(lx)} ${n(ly)}Z`,
    },
    teeth: {
      transform: `translate(${n(v.turn * 3)} 58)`,
      d: v.gap > 0.25 ? `M${n(lx * 0.72)} ${n(ly * 0.5 + up * 0.42)}Q0 ${n(up + 3)} ${n(rx * 0.72)} ${n(ry * 0.5 + up * 0.42)}Q0 ${n(up + v.gap * 17)} ${n(lx * 0.72)} ${n(ly * 0.5 + up * 0.42)}Z` : '',
    },
    near: { transform: `translate(${n(near)} 204)` },
    far: { transform: `translate(${n(far)} 200)` },
    band: { d: `M${n(near)} 184C${n(near - 6)} 50 ${n(far + 14)} 44 ${n(far + 6)} ${n(184 - v.turn * 62)}` },
    boom: { d: `M${n(near)} 226C${n(near - 2)} 262 ${n(faceX - 84)} 276 ${n(faceX - 58)} ${n(faceY + 76)}` },
    mic: { transform: `translate(${n(faceX - 53)} ${n(faceY + 77)}) rotate(8)` },
  };
}

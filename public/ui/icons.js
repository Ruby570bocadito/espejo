// One flat shape per channel, on a 24 by 24 grid.
const SHAPES = {
  Email: 'M2 5H22L12 13.5ZM2 8.2V19H22V8.2L12 16.6Z',
  Text: 'M2 3H22V17H12L6 22V17H2ZM6.5 8.7V11.3H9V8.7ZM10.8 8.7V11.3H13.3V8.7ZM15 8.7V11.3H17.5V8.7Z',
  Social: 'M12 2.5A4.8 4.8 0 1 1 12 12.1A4.8 4.8 0 1 1 12 2.5ZM2.5 21.5C2.5 16.6 6.6 14 12 14S21.5 16.6 21.5 21.5Z',
  Phone: 'M3 4.6L8.2 2L11 8L8.1 10.4C9.3 13 11 14.7 13.6 15.9L16 13L22 15.8L19.4 21C9.6 21.6 2.4 14.4 3 4.6Z',
  Ticket: 'M2 6H22V9.6A2.4 2.4 0 0 0 22 14.4V18H2V14.4A2.4 2.4 0 0 0 2 9.6ZM14 8.5V10.5H15.6V8.5ZM14 13.5V15.5H15.6V13.5Z',
  Chat: 'M2 3H16V12H8.5L4.5 15.5V12H2ZM18 8H22V17.5H20V21.5L15.4 17.5H9V14H18Z',
  Prompt: 'M2 3H22V21H2ZM4.4 7.5V18.6H19.6V7.5ZM7 13L8.8 11.2L11 13.4L15.4 9L17.2 10.8L11 17Z',
  Remote: 'M2 3H22V17H14V19H17.5V21.5H6.5V19H10V17H2ZM4.4 5.4V14.6H19.6V5.4ZM9 6.4L15.6 10.4L12.5 11.2L11 14Z',
  'Sign-in': 'M11 2H21.5V22H11V19H18.5V5H11ZM2.5 10.4H9.6V6.8L15 12L9.6 17.2V13.6H2.5Z',
};

const SVG = 'http://www.w3.org/2000/svg';

export function icon(channel) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', channel);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', SHAPES[channel] ?? SHAPES.Chat);
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}

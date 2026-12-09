/**
 * Draws the README hero image, assets/lock-gate-hero.svg.
 *
 *   node scripts/hero-image.mjs
 *
 * Your app, then time away, then your own lock screen in three designs: the
 * library decides when, the app decides what it looks like. Drawn in code so a
 * change of wording or colour is one edit. System fonts only as fallback:
 * GitHub shows the SVG through <img>, which cannot load web fonts.
 */
import { writeFileSync } from 'node:fs';

// The author's site tokens (pathikgandhi.com, app/globals.css, dark theme).
const C = {
  bg: '#1a1a18', // --bg-primary
  text: '#ffffff', // --text-bright
  dim: 'rgba(255, 255, 255, 0.6)', // --text-muted
  faint: 'rgba(255, 255, 255, 0.4)', // --text-dim
  accent: '#f59e0b', // --accent
  line: 'rgba(255, 255, 255, 0.1)', // --border-default
  phone: '#20201e', // --card-bg over --bg-primary
  app: '#252523',
  appLine: 'rgba(255, 255, 255, 0.12)',
  key: 'rgba(255, 255, 255, 0.07)', // PIN keys, input fields, app cards
  off: 'rgba(255, 255, 255, 0.18)', // unlit pattern dots
};
const SANS = `Geist, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;
const MONO = `'Geist Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;
const t = (x, y, s, size, fill, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${s}</text>`;

const lockIcon = (cx, cy, col, s = 1) =>
  `<g transform="translate(${cx} ${cy}) scale(${s})">
    <rect x="-15" y="0" width="30" height="24" rx="6" fill="none" stroke="${col}" stroke-width="2.6"/>
    <path d="M -9 0 v -7 a 9 9 0 0 1 18 0 v 7" fill="none" stroke="${col}" stroke-width="2.6"/></g>`;

// A phone at (x,y), w x h, with `screen` drawn inside a clip.
function phone(id, x, y, w, h, screen) {
  const i = 9;
  return `<clipPath id="${id}"><rect x="${x + i}" y="${y + i}" width="${w - 2 * i}" height="${h - 2 * i}" rx="26"/></clipPath>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="34" fill="${C.phone}" stroke="${C.line}" stroke-width="2"/>
    <g clip-path="url(#${id})">${screen(x + i, y + i, w - 2 * i, h - 2 * i)}</g>`;
}

const pinScreen = (x, y, w) => {
  const cx = x + w / 2;
  let s = lockIcon(cx, y + 70, C.dim, 0.9);
  for (let i = 0; i < 4; i++)
    s += `<circle cx="${cx - 33 + i * 22}" cy="${y + 130}" r="6" fill="${i < 2 ? C.dim : 'none'}" stroke="${C.dim}" stroke-width="2"/>`;
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++)
      if (!(r === 3 && c !== 1))
        s += `<circle cx="${cx - 52 + c * 52}" cy="${y + 185 + r * 52}" r="19" fill="${C.key}"/>`;
  return s;
};

const passScreen = (x, y, w) => {
  const cx = x + w / 2;
  return `${lockIcon(cx, y + 70, C.dim, 0.9)}
    <circle cx="${cx}" cy="${y + 175}" r="34" fill="none" stroke="${C.dim}" stroke-width="2.4" stroke-dasharray="14 8"/>
    <circle cx="${cx - 11}" cy="${y + 168}" r="3" fill="${C.dim}"/><circle cx="${cx + 11}" cy="${y + 168}" r="3" fill="${C.dim}"/>
    <path d="M ${cx - 12} ${y + 184} q 12 10 24 0" fill="none" stroke="${C.dim}" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="${x + 22}" y="${y + 250}" width="${w - 44}" height="40" rx="10" fill="${C.key}"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${x + 44 + i * 18}" cy="${y + 270}" r="4.5" fill="${C.dim}"/>`).join('')}
    <rect x="${x + 22}" y="${y + 306}" width="${w - 44}" height="40" rx="10" fill="${C.accent}" fill-opacity="0.5"/>`;
};

const patternScreen = (x, y, w) => {
  const cx = x + w / 2;
  const lit = ['0,0', '1,0', '1,1', '2,2'];
  let s = `${lockIcon(cx, y + 70, '#fff', 0.9)}
    <polyline points="${cx - 50},${y + 170} ${cx},${y + 170} ${cx},${y + 220} ${cx + 50},${y + 270}" fill="none" stroke="${C.accent}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++) {
      const on = lit.includes(`${c},${r}`);
      s += `<circle cx="${cx - 50 + c * 50}" cy="${y + 170 + r * 50}" r="${on ? 10 : 7}" fill="${on ? C.accent : C.off}"/>`;
    }
  return s;
};

const appScreen = (x, y, w, h) => {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.app}"/>
    <rect x="${x + 18}" y="${y + 24}" width="100" height="12" rx="6" fill="${C.appLine}"/>`;
  for (let i = 0; i < 5; i++) {
    const cy = y + 56 + i * 74;
    s += `<rect x="${x + 12}" y="${cy}" width="${w - 24}" height="62" rx="12" fill="${C.key}"/>
      <circle cx="${x + 40}" cy="${cy + 31}" r="14" fill="${C.appLine}"/>
      <rect x="${x + 64}" y="${cy + 18}" width="${[100, 80, 110, 70, 90][i]}" height="10" rx="5" fill="${C.appLine}"/>
      <rect x="${x + 64}" y="${cy + 36}" width="${[60, 90, 50, 80, 65][i]}" height="8" rx="4" fill="${C.key}"/>`;
  }
  return s;
};

// Phones are drawn 220 x 430 and scaled.
const S = 0.7,
  PW = 220,
  PH = 430;
const placed = (id, cx, bottom, deg, screen) =>
  `<g transform="rotate(${deg} ${cx} ${bottom}) translate(${cx - (PW * S) / 2} ${bottom - PH * S}) scale(${S})">${phone(id, 0, 0, PW, PH, screen)}</g>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="627" viewBox="0 0 1200 627" font-family="${SANS}">
  <title>react-native-lock-gate: you design the lock, it decides when</title>
  <rect x="0.5" y="0.5" width="1199" height="626" rx="20" fill="${C.bg}" stroke="${C.line}"/>
  <circle cx="975" cy="320" r="210" fill="${C.accent}" fill-opacity="0.05"/>

  ${t(64, 178, 'react-native-lock-gate', 18, C.accent, `font-family="${MONO}" font-weight="600"`)}
  ${t(64, 248, 'You design the lock.', 44, C.text, 'font-weight="700"')}
  ${t(64, 308, 'We decide when.', 44, C.text, 'font-weight="700"')}
  ${t(64, 360, 'An app lock for React Native.', 19, C.dim)}
  ${t(64, 388, 'No UI included: bring your own lock screen.', 19, C.dim)}
  <rect x="64" y="434" width="392" height="44" rx="10" fill="${C.key}" stroke="${C.line}"/>
  ${t(84, 462, 'npm install react-native-lock-gate', 16, C.text, `font-family="${MONO}"`)}

  ${placed('app', 645, 475, 0, appScreen)}

  <line x1="728" y1="320" x2="822" y2="320" stroke="${C.accent}" stroke-width="2.5" stroke-dasharray="6 7"/>
  <polyline points="810,312 822,320 810,328" fill="none" stroke="${C.accent}" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="768" cy="320" r="25" fill="${C.bg}" stroke="${C.accent}" stroke-width="2.5"/>
  <circle cx="768" cy="320" r="12" fill="none" stroke="${C.accent}" stroke-width="2.4"/>
  <polyline points="768,313 768,320 773,323" fill="none" stroke="${C.accent}" stroke-width="2.4" stroke-linecap="round"/>

  ${placed('pin', 918, 482, -8, pinScreen)}
  ${placed('pass', 1068, 482, 8, passScreen)}
  ${placed('pattern', 993, 478, 0, patternScreen)}
</svg>
`;
writeFileSync(new URL('../assets/lock-gate-hero.svg', import.meta.url), svg);

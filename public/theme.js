// Theme preferences use the existing Firestore {mode, accent} schema.
// Derived surfaces are computed locally; never store CSS or HTML in preferences.
export const defaultTheme = { mode: 'light', accent: '#6b1f2e' };

export function normalizeTheme(value) {
  return {
    mode: value?.mode === 'dark' ? 'dark' : 'light',
    accent: /^#[0-9a-f]{6}$/i.test(value?.accent || '') ? value.accent.toLowerCase() : defaultTheme.accent
  };
}

const rgb = hex => hex.slice(1).match(/../g).map(part => parseInt(part, 16));
export function mix(base, tint, amount) {
  const b = rgb(base), t = rgb(tint);
  return '#' + b.map((v, i) => Math.round(v + (t[i] - v) * amount).toString(16).padStart(2, '0')).join('');
}
export function luminance(hex) {
  const [r, g, b] = rgb(hex).map(n => n / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}
export function contrastRatio(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}
export function contrastText(hex) {
  return contrastRatio('#000000', hex) >= contrastRatio('#ffffff', hex) ? '#000000' : '#ffffff';
}
function readable(candidate, surfaces, fallback) {
  for (let i = 0; i <= 10; i++) {
    const next = mix(candidate, fallback, i / 10);
    if (surfaces.every(surface => contrastRatio(next, surface) >= 4.5)) return next;
  }
  return fallback;
}

export function themePalette(value) {
  const { mode, accent } = normalizeTheme(value);
  const dark = mode === 'dark';
  const monochrome = accent === '#171717';
  const tint = monochrome ? (dark ? '#929292' : '#716e69') : accent;
  const signature=accent==='#6b1f2e';
  const background = signature&&!dark?'#f4e6d2':mix(dark ? '#0b1a2b' : '#f7f3ed', tint, dark ? .25 : .17);
  const surface = mix(dark ? '#172333' : '#fffdf8', tint, dark ? .23 : .09);
  const panel = mix(dark ? '#1a2938' : '#f4e6d2', tint, dark ? .32 : .18);
  const subtle = mix(dark ? '#263443' : '#f4e6d2', tint, .24);
  const input = mix(dark ? '#0b1a2b' : '#fffdf8', tint, .15);
  const surfaces = [background, surface, panel, subtle, input];
  const fallback = dark ? '#f0eeea' : '#1c1c1c';
  const ink = readable(dark ? '#dfdfdb' : '#242424', surfaces, fallback);
  const muted = readable(dark ? '#b8b8b4' : '#62605b', surfaces, fallback);
  const action = monochrome && dark ? '#d2d1cd' : accent;
  const accentInk = readable(action, surfaces, fallback);
  const secondary = signature?'#0b1a2b':mix(action, dark ? '#c6a9d9' : '#0b1a2b', .45);
  return {
    background, surface, panel, subtle, input, secondary,
    text: ink, muted, 'panel-ink': ink, accent: action,
    'accent-ink': accentInk, 'on-accent': contrastText(action),
    border: mix(panel, ink, dark ? .24 : .19), focus: accentInk,
    danger: '#843844', 'on-danger': '#fff1ee'
  };
}

export function applyTheme(value) {
  const theme = normalizeTheme(value);
  const root = document.documentElement;
  root.dataset.theme = theme.mode;
  const palette = themePalette(theme);
  for (const [key, color] of Object.entries(palette)) root.style.setProperty(`--${key}`, color);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0B1A2B');
  return theme;
}

// Theme preferences use the existing Firestore {mode, accent} schema.
// Derived surfaces are computed locally; never store CSS or HTML in preferences.
export const defaultTheme = { mode: 'light', accent: '#800000' };

export function normalizeTheme(value) {
  return {
    mode: value?.mode === 'dark' ? 'dark' : 'light',
    accent: defaultTheme.accent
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
  const dark = normalizeTheme(value).mode === 'dark';
  return dark ? {
    background:'#080f26',surface:'#111b36',panel:'#182440',subtle:'#202d48',input:'#111b36',secondary:'#000080',text:'#ffffff',muted:'#b8c6dc','panel-ink':'#ffffff',accent:'#800000','accent-ink':'#ffc2c2','on-accent':'#ffffff',border:'#3c4a65',focus:'#ffc2c2',danger:'#800000','on-danger':'#ffffff'
  } : {
    background:'#ffffff',surface:'#ffffff',panel:'#f1f4fa',subtle:'#e8edf5',input:'#ffffff',secondary:'#000080',text:'#111b36',muted:'#47546b','panel-ink':'#111b36',accent:'#800000','accent-ink':'#800000','on-accent':'#ffffff',border:'#d3dbe8',focus:'#800000',danger:'#800000','on-danger':'#ffffff'
  };
}
export function applyTheme(value) {
  const theme = normalizeTheme(value);
  const root = document.documentElement;
  root.dataset.theme = theme.mode;
  const palette = themePalette(theme);
  for (const [key, color] of Object.entries(palette)) root.style.setProperty(`--${key}`, color);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#000080');
  return theme;
}

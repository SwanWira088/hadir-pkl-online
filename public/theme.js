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
    background:'#101c30',surface:'#19283d',panel:'#182440',subtle:'#202d48',input:'#19283d',secondary:'#101c30',text:'#ffffff',muted:'#c2cbd8','panel-ink':'#ffffff',accent:'#632b39','accent-ink':'#f2bdc9','on-accent':'#ffffff',border:'#405067',focus:'#f2bdc9',danger:'#632b39','on-danger':'#ffffff'
  } : {
    background:'#f3f5f7',surface:'#ffffff',panel:'#edf0f4',subtle:'#e7ebf0',input:'#ffffff',secondary:'#101c30',text:'#19283d',muted:'#47546b','panel-ink':'#19283d',accent:'#632b39','accent-ink':'#632b39','on-accent':'#ffffff',border:'#d3dbe8',focus:'#632b39',danger:'#632b39','on-danger':'#ffffff'
  };
}
export function applyTheme(value) {
  const theme = normalizeTheme(value);
  const root = document.documentElement;
  root.dataset.theme = theme.mode;
  const palette = themePalette(theme);
  for (const [key, color] of Object.entries(palette)) root.style.setProperty(`--${key}`, color);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#101c30');
  return theme;
}

// Design tokens at run time (web only: this file touches the DOM). The restaurant's branding becomes CSS variables on <html>;
// index.css reads them with today's look as the fallback, so removing a variable brings the default back. See docs/design-tokens.md.
import { contrastRatio, DEFAULT_TOKENS, DENSITY_SCALE, mix, RADIUS_SCALE, readableOn, type BrandingTokens } from '@dineos/shared';

const VARS = ['primary', 'primary-fg', 'accent', 'background', 'surface', 'text', 'chip', 'chip2', 'line', 'line2', 'edge', 'muted', 'dim', 'radius', 'density', 'font'] as const;
const LINK_ID = 'brand-font';
const FONT_WAIT_MS = 1500;

/** How far each derived neutral sits between two of the three base colours (these reproduce the default palette exactly) */
const FROM_SURFACE_TO_TEXT = { chip: 0.027, chip2: 0.08, line: 0.049, line2: 0.08, edge: 0.12 } as const;
const FROM_TEXT_TO_BACKGROUND = { muted: 0.35, dim: 0.446 } as const;

const isLight = (bg: string) => contrastRatio(bg, '#000000') > contrastRatio(bg, '#ffffff');

/** Puts the Google font link in the head (one link, replaced when the font changes); Inter is already loaded by index.html */
function loadFont(name: string): Promise<void> {
  const head = document.head;
  const old = document.getElementById(LINK_ID) as HTMLLinkElement | null;
  const href = name === 'Inter' ? '' : `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@${name === 'Comfortaa' ? '700' : '400;500;600;700'}&display=swap`;
  if (!href) { old?.remove(); return Promise.resolve(); }
  if (old?.getAttribute('href') !== href) {
    old?.remove();
    const link = document.createElement('link');
    link.id = LINK_ID; link.rel = 'stylesheet'; link.href = href;
    head.appendChild(link);
  }
  const ready = document.fonts?.load ? document.fonts.load(`700 1em "${name}"`).then(() => undefined, () => undefined) : Promise.resolve();
  return Promise.race([ready, new Promise<void>((r) => setTimeout(r, FONT_WAIT_MS))]);
}

function setMeta(name: string, content: string) {
  let m = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!m) { m = document.createElement('meta'); m.name = name; document.head.appendChild(m); }
  m.content = content;
}

/**
 * Applies a restaurant's design tokens. Only tokens that are provided set a variable; the rest are removed so the DineOS default shows.
 * Resolves when the brand font is ready (or after 1.5 s), so the first paint can wait for it.
 */
export function applyBranding(tokens: BrandingTokens | undefined): Promise<void> {
  const t = tokens ?? {};
  const root = document.documentElement;
  const set = (k: (typeof VARS)[number], v: string | undefined) => (v === undefined ? root.style.removeProperty(`--brand-${k}`) : root.style.setProperty(`--brand-${k}`, v));

  set('primary', t.primary);
  set('primary-fg', t.primary ? readableOn(t.primary) : undefined);   // no primary: white, as today
  set('accent', t.accent);
  set('background', t.background);
  set('surface', t.surface);
  set('text', t.text);
  set('radius', t.radius ? String(RADIUS_SCALE[t.radius]) : undefined);
  set('density', t.density ? String(DENSITY_SCALE[t.density]) : undefined);
  set('font', t.font && t.font !== DEFAULT_TOKENS.font ? `"${t.font}"` : undefined);

  // neutrals (chips, borders, muted text) follow the base colours, for dark and light restaurants alike
  const custom = !!(t.background || t.surface || t.text);
  const bg = t.background ?? DEFAULT_TOKENS.background, surface = t.surface ?? DEFAULT_TOKENS.surface, text = t.text ?? DEFAULT_TOKENS.text;
  for (const [k, w] of Object.entries(FROM_SURFACE_TO_TEXT)) set(k as (typeof VARS)[number], custom ? mix(surface, text, w) : undefined);
  for (const [k, w] of Object.entries(FROM_TEXT_TO_BACKGROUND)) set(k as (typeof VARS)[number], custom ? mix(text, bg, w) : undefined);

  root.style.colorScheme = isLight(bg) ? 'light' : 'dark';
  setMeta('theme-color', bg);
  return loadFont(t.font ?? DEFAULT_TOKENS.font);
}

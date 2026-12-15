/**
 * Turns a hotel's accent colour into the --primary token family for one
 * mode, keeping text readable: --primary-text reaches 4.5:1 on the surface
 * and on the tinted fills it sits on (--primary-soft pills and chips, the
 * dark sidebar's active row),
 * --on-primary is whichever of light/dark text reads better on --primary
 * (mid-tone accents are nudged until that reaches 4.5:1, hover included),
 * and in dark mode the accent is lifted until it stands out on charcoal.
 */
export type ThemeMode = 'light' | 'dark';

const SURFACE: Record<ThemeMode, string> = { light: '#ffffff', dark: '#1e1e1e' };
/** Dark-mode sidebar (--sidebar); its active row is --primary at 22% over it. */
const DARK_SIDEBAR = '#1a1a1a';
const INK: Record<ThemeMode, string> = { light: '#0f172a', dark: '#f2f2f2' };
const LIGHT_TEXT = '#ffffff';
const DARK_TEXT = '#1a0a05';

export function brandTokens(accent: string | null | undefined, mode: ThemeMode): Record<string, string> | null {
  if (!accent || !/^#[0-9a-f]{6}$/i.test(accent)) return null;
  const surface = SURFACE[mode];
  // Fills must stand out from the surface (3:1, the non-text minimum).
  let primary = accent.toLowerCase();
  if (mode === 'dark') primary = untilContrast(primary, '#ffffff', [surface], 3);

  // Button text must reach 4.5:1 on the fill. Mid tones where neither light
  // nor dark text does are nudged: darker under light text (light mode),
  // lighter under dark text (dark mode).
  if (Math.max(contrast(LIGHT_TEXT, primary), contrast(DARK_TEXT, primary)) < 4.5) {
    primary = mode === 'light' ? untilContrast(primary, '#000000', [LIGHT_TEXT], 4.5) : untilContrast(primary, '#ffffff', [DARK_TEXT], 4.5);
  }

  const primarySoft = mix(primary, surface, mode === 'dark' ? 0.18 : 0.1);

  // As text, the colour must reach 4.5:1 on every background it is used on:
  // darken (light) or lighten (dark) toward the ink.
  const textBackgrounds = [surface, primarySoft];
  if (mode === 'dark') textBackgrounds.push(mix(primary, DARK_SIDEBAR, 0.22));
  const primaryText = untilContrast(primary, INK[mode], textBackgrounds, 4.5);
  const onPrimary = contrast(LIGHT_TEXT, primary) >= contrast(DARK_TEXT, primary) ? LIGHT_TEXT : DARK_TEXT;
  // Hover moves away from the button text (darker under light text, lighter
  // under dark text), so the text never loses contrast on hover.
  const hover = mix(primary, onPrimary === LIGHT_TEXT ? '#000000' : '#ffffff', 0.85);

  return {
    '--primary': primary,
    '--primary-hover': hover,
    '--primary-soft': primarySoft,
    '--primary-text': primaryText,
    '--on-primary': onPrimary,
  };
}

/** Mixes `color` toward `target` in 5% steps until it has `ratio` contrast with every one of `bgs`. */
function untilContrast(color: string, target: string, bgs: string[], ratio: number): string {
  for (let keep = 1; keep >= 0; keep -= 0.05) {
    const candidate = mix(color, target, keep);
    if (bgs.every((bg) => contrast(candidate, bg) >= ratio)) return candidate;
  }
  return target;
}

/** `weight` of a, the rest of b (sRGB). */
export function mix(a: string, b: string, weight: number): string {
  const [ra, ga, ba] = rgb(a);
  const [rb, gb, bb] = rgb(b);
  const channel = (x: number, y: number) => Math.round(x * weight + y * (1 - weight)).toString(16).padStart(2, '0');
  return `#${channel(ra, rb)}${channel(ga, gb)}${channel(ba, bb)}`;
}

/** WCAG 2 contrast ratio. */
export function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

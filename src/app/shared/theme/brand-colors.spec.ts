import { brandTokens, contrast } from './brand-colors';

describe('brandTokens', () => {
  it('ignores missing or malformed colours (keeps the default palette)', () => {
    expect(brandTokens(null, 'light')).toBeNull();
    expect(brandTokens('teal', 'light')).toBeNull();
    expect(brandTokens('#0E749', 'dark')).toBeNull();
  });

  it('keeps every derived pair readable, for dark, light and very pale accents', () => {
    for (const accent of ['#0E7490', '#166534', '#FFE600', '#1A1A1A', '#FF7A59']) {
      for (const mode of ['light', 'dark'] as const) {
        const t = brandTokens(accent, mode)!;
        const surface = mode === 'light' ? '#ffffff' : '#1e1e1e';
        expect(contrast(t['--primary-text'], surface), `${accent} ${mode} text`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--primary-text'], t['--primary-soft']), `${accent} ${mode} text on soft`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t['--on-primary'], t['--primary']), `${accent} ${mode} on-primary`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('lifts a dark accent so it stands out on charcoal', () => {
    const t = brandTokens('#166534', 'dark')!;
    expect(contrast(t['--primary'], '#1e1e1e')).toBeGreaterThanOrEqual(3);
  });
});

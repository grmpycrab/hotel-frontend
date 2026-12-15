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

  it('keeps button text readable (4.5:1) for any accent, at rest and on hover', () => {
    const hex = (n: number) => n.toString(16).padStart(2, '0');
    const failures: string[] = [];
    for (let r = 0; r < 256; r += 32) {
      for (let g = 0; g < 256; g += 32) {
        for (let b = 0; b < 256; b += 32) {
          const accent = `#${hex(r)}${hex(g)}${hex(b)}`;
          for (const mode of ['light', 'dark'] as const) {
            const t = brandTokens(accent, mode)!;
            const surface = mode === 'light' ? '#ffffff' : '#1e1e1e';
            if (contrast(t['--on-primary'], t['--primary']) < 4.5) failures.push(`${accent} ${mode} button`);
            if (contrast(t['--on-primary'], t['--primary-hover']) < 4.5) failures.push(`${accent} ${mode} hover`);
            if (contrast(t['--primary-text'], surface) < 4.5) failures.push(`${accent} ${mode} link`);
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('lifts a dark accent so it stands out on charcoal', () => {
    const t = brandTokens('#166534', 'dark')!;
    expect(contrast(t['--primary'], '#1e1e1e')).toBeGreaterThanOrEqual(3);
  });
});

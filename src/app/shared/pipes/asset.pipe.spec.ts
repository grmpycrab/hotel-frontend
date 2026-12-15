import { assetUrl } from './asset.pipe';

describe('assetUrl', () => {
  it('roots an upload path so it works from any route', () => {
    expect(assetUrl('uploads/hotels/1/a.webp')).toBe('/uploads/hotels/1/a.webp');
  });
  it('keeps full and root-relative URLs', () => {
    expect(assetUrl('https://cdn.test/logo.png')).toBe('https://cdn.test/logo.png');
    expect(assetUrl('/uploads/a.webp')).toBe('/uploads/a.webp');
  });
  it('is empty for no path', () => {
    expect(assetUrl(null)).toBe('');
  });
});

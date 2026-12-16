import { displayName } from './display-name.pipe';

describe('displayName', () => {
  it('title-cases names typed in one case', () => {
    expect(displayName('KEYNT HARLY ADOL')).toBe('Keynt Harly Adol');
    expect(displayName('ana guest')).toBe('Ana Guest');
    expect(displayName("MARY-JANE O'NEIL")).toBe("Mary-Jane O'Neil");
  });

  it('leaves mixed-case names as typed', () => {
    expect(displayName('Ana McDonald')).toBe('Ana McDonald');
    expect(displayName('Juan de la Cruz')).toBe('Juan de la Cruz');
  });

  it('handles empty values', () => {
    expect(displayName(null)).toBe('');
    expect(displayName('  ')).toBe('');
  });
});

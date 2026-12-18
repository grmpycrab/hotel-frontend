import { loginMemory } from './login-memory';

describe('loginMemory', () => {
  it('remembers and forgets the login ID', () => {
    expect(loginMemory.username()).toBeNull();
    loginMemory.setUsername('SEA-FD-001');
    expect(loginMemory.username()).toBe('SEA-FD-001');
    loginMemory.setUsername(null);
    expect(loginMemory.username()).toBeNull();
  });

  it('only returns a logo that is a same-site path or an http(s) URL', () => {
    for (const ok of ['assets/logo.svg', '/uploads/logo.png', 'https://cdn.test/logo.png']) {
      loginMemory.setHotelLogo(ok);
      expect(loginMemory.hotelLogo()).toBe(ok);
    }
    for (const bad of ['javascript:alert(1)', 'data:image/svg+xml,x', '//evil.test/x.png']) {
      loginMemory.setHotelLogo(bad);
      expect(loginMemory.hotelLogo()).toBeNull();
    }
  });

  it('fails quietly when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loginMemory.username()).toBeNull();
    spy.mockRestore();
  });
});

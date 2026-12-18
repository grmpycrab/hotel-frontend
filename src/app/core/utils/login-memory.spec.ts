import { forgetLegacyLoginMemory, loginMemory } from './login-memory';

describe('loginMemory', () => {
  it('remembers and forgets the login ID per sign-in page', () => {
    expect(loginMemory.username('seaside')).toBeNull();
    loginMemory.setUsername('seaside', 'SEA-FD-001');
    expect(loginMemory.username('seaside')).toBe('SEA-FD-001');
    // another hotel's page (or the platform page) never sees it
    expect(loginMemory.username('mountain')).toBeNull();
    expect(loginMemory.username('platform')).toBeNull();
    loginMemory.setUsername('seaside', null);
    expect(loginMemory.username('seaside')).toBeNull();
  });

  it("drops what older builds stored (the last hotel's logo, an unscoped login ID)", () => {
    localStorage.setItem('hotel-login-logo', '/uploads/seaside.png');
    localStorage.setItem('hotel-login-username', 'SEA-FD-001');
    loginMemory.setUsername('platform', 'SA-001');
    forgetLegacyLoginMemory();
    expect(localStorage.getItem('hotel-login-logo')).toBeNull();
    expect(localStorage.getItem('hotel-login-username')).toBeNull();
    expect(loginMemory.username('platform')).toBe('SA-001');
  });

  it('fails quietly when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loginMemory.username('platform')).toBeNull();
    spy.mockRestore();
  });
});

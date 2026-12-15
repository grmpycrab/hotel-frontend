import { navFor } from './nav';

describe('navFor', () => {
  it('hides links tied to a feature the hotel has switched off', () => {
    const paths = (features: string[]) => navFor('hotel_admin', features).map((l) => l.path);
    expect(paths([])).not.toContain('/reviews');
    expect(paths(['reviews'])).toContain('/reviews');
    expect(navFor('guest', ['reviews']).map((l) => l.path)).toContain('/my-reviews');
    expect(navFor('accounting', ['reviews']).map((l) => l.path)).not.toContain('/reviews');
  });

  it('always shows the super admin moderation page', () => {
    expect(navFor('super_admin').map((l) => l.path)).toContain('/admin/reviews');
  });
});

import { RatePlan } from '../../../core/models/api.models';
import { planFor } from './rate-plans';

const plan = (id: number, start: string, end: string, is_promo = false): RatePlan =>
  ({ id, room_type_id: 1, name: `P${id}`, start_date: start, end_date: end, price: String(id * 100), is_promo }) as RatePlan;

describe('planFor (same priority as the API)', () => {
  const plans = [
    plan(1, '2027-01-01', '2027-01-31'),
    plan(2, '2027-01-10', '2027-01-20'),
    plan(3, '2027-01-05', '2027-01-15', true),
    plan(4, '2027-01-10', '2027-01-20'),
  ];

  it('uses the base rate outside every plan', () => {
    expect(planFor(plans, '2027-02-01')).toBeNull();
  });

  it('includes the last night (end_date)', () => {
    expect(planFor(plans, '2027-01-31')?.id).toBe(1);
  });

  it('prefers a promo over a later-starting plan', () => {
    expect(planFor(plans, '2027-01-12')?.id).toBe(3);
  });

  it('then the latest start, then the highest id', () => {
    expect(planFor(plans, '2027-01-18')?.id).toBe(4);
  });
});

import { BODIES, bodyExtent, CLEAR_RECTS, depthScale, LOCKUP_CENTER, LOCKUP_H, ORBITS, orbitPoint, STARS } from './login-orbits';

/** Distance from a point to the nearest clear box (negative inside). */
const gap = (x: number, y: number) =>
  Math.min(
    ...CLEAR_RECTS.map((r) => {
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      return dx || dy ? Math.hypot(dx, dy) : -Math.min(x - r.left, r.right - x, y - r.top, r.bottom - y);
    }),
  );

describe('LoginOrbits geometry', () => {
  it('never lets an orbit or a body touch the lockup or the tagline, at any point of its lap', () => {
    const tooClose: string[] = [];
    for (let i = 0; i < 3600; i++) {
      const t = (i / 3600) * 2 * Math.PI;
      ORBITS.forEach((o, n) => {
        const p = orbitPoint(o, t);
        if (gap(p.x, p.y) < 10) tooClose.push(`orbit ${n}`);
      });
      for (const b of BODIES) {
        const p = orbitPoint(ORBITS[b.orbit], t);
        // a moon or a ring reaches further; bodies grow in front
        if (gap(p.x, p.y) - bodyExtent(b) * depthScale(p.depth) < 10) tooClose.push(`${b.kind} on orbit ${b.orbit}`);
      }
    }
    expect([...new Set(tooClose)]).toEqual([]);
  });

  it('keeps the login.scss scale in step with LOCKUP_H', () => {
    expect(1300 / LOCKUP_H).toBeCloseTo(19.12, 1);
  });

  it('draws ~100 stars, none near the lockup or tagline, ~15% twinkling', () => {
    expect(STARS.length).toBe(100);
    expect(STARS.filter((s) => gap(s.x - LOCKUP_CENTER.x, s.y - LOCKUP_CENTER.y) < 30)).toEqual([]);
    const twinkling = STARS.filter((s) => s.twinkle !== null).length;
    expect(twinkling).toBeGreaterThanOrEqual(8);
    expect(twinkling).toBeLessThanOrEqual(22);
  });

  it('runs the inner orbits faster outward-in, and packets faster than planets', () => {
    expect(ORBITS.map((o) => o.period)).toEqual([40, 66, 104, 150]);
    const packets = BODIES.filter((b) => b.kind === 'packet');
    expect(packets.length).toBe(3);
    expect(packets.every((p) => p.orbit <= 1 && p.period! >= 14 && p.period! <= 22)).toBe(true);
  });
});

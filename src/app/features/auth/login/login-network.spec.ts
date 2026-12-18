import { CLEAR_ZONE, LINKS, NODES, nodePoint, NodeRef } from './login-network';

const inZone = ({ x, y }: { x: number; y: number }) =>
  x > CLEAR_ZONE.left && x < CLEAR_ZONE.right && y > CLEAR_ZONE.top && y < CLEAR_ZONE.bottom;

/** Samples the segment: enough for 1-unit precision at these lengths. */
const crossesZone = (a: NodeRef, b: NodeRef) => {
  const p = nodePoint(a, false);
  const q = nodePoint(b, false);
  for (let t = 0; t <= 1; t += 0.002) {
    if (inZone({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })) return true;
  }
  return false;
};

const key = ([r, a]: NodeRef) => `${r}:${a}`;

describe('LoginNetwork geometry', () => {
  it('keeps the counts small: 14-16 nodes, 18-22 links', () => {
    expect(NODES.length).toBeGreaterThanOrEqual(14);
    expect(NODES.length).toBeLessThanOrEqual(16);
    expect(LINKS.length).toBeGreaterThanOrEqual(18);
    expect(LINKS.length).toBeLessThanOrEqual(22);
  });

  it('runs links outward, with at most 2 chords, both on the inner ring', () => {
    const chords = LINKS.filter(([a, b]) => a[0] === b[0]);
    expect(chords.length).toBeLessThanOrEqual(2);
    expect(chords.every(([a]) => a[0] === 0)).toBe(true);
  });

  it('links only existing nodes', () => {
    const nodes = new Set(NODES.map(key));
    expect(LINKS.flat().every((n) => nodes.has(key(n)))).toBe(true);
  });

  it('keeps every node and link out of the zone around the lockup and tagline', () => {
    expect(NODES.filter((n) => inZone(nodePoint(n, false)))).toEqual([]);
    expect(LINKS.filter(([a, b]) => crossesZone(a, b))).toEqual([]);
  });
});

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
  it('keeps the counts small: 14-16 nodes, about 18-22 links', () => {
    expect(NODES.length).toBeGreaterThanOrEqual(14);
    expect(NODES.length).toBeLessThanOrEqual(16);
    expect(LINKS.length).toBeGreaterThanOrEqual(17);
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

  it('draws no thin triangles: every angle of a linked triangle is at least 20 degrees', () => {
    const linked = new Set(LINKS.flatMap(([a, b]) => [`${key(a)}|${key(b)}`, `${key(b)}|${key(a)}`]));
    const isLinked = (a: NodeRef, b: NodeRef) => linked.has(`${key(a)}|${key(b)}`);
    const angle = (at: NodeRef, p: NodeRef, q: NodeRef) => {
      const o = nodePoint(at, false);
      const u = nodePoint(p, false);
      const v = nodePoint(q, false);
      const a1 = Math.atan2(u.y - o.y, u.x - o.x);
      const a2 = Math.atan2(v.y - o.y, v.x - o.x);
      const d = Math.abs(((a1 - a2) * 180) / Math.PI) % 360;
      return d > 180 ? 360 - d : d;
    };
    const thin: string[] = [];
    for (let i = 0; i < NODES.length; i++)
      for (let j = i + 1; j < NODES.length; j++)
        for (let k = j + 1; k < NODES.length; k++) {
          const [a, b, c] = [NODES[i], NODES[j], NODES[k]];
          if (!isLinked(a, b) || !isLinked(b, c) || !isLinked(a, c)) continue;
          if (Math.min(angle(a, b, c), angle(b, a, c), angle(c, a, b)) < 20) thin.push([a, b, c].map(key).join(' '));
        }
    expect(thin).toEqual([]);
  });
});

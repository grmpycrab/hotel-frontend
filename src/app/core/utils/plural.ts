/** "1 room", "3 rooms"; irregular plurals pass `many`. */
export function plural(n: number, one: string, many = one + 's'): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** Joins the parts that aren't null: subtitle facts with nothing to say left out. */
export function facts(...parts: (string | null | false | undefined)[]): string | null {
  const shown = parts.filter((p): p is string => !!p);
  return shown.length ? shown.join(' · ') : null;
}

import { Pipe, PipeTransform } from '@angular/core';

/**
 * A name as people expect to read it: a name typed all in capitals (or all
 * in lower case) is shown in title case, "KEYNT HARLY ADOL" -> "Keynt Harly
 * Adol". Mixed-case names ("McDonald", "de la Cruz") are left as typed.
 * Display only: the stored name is not changed.
 */
export function displayName(name: string | null | undefined): string {
  const s = (name ?? '').trim();
  if (!s || (s !== s.toUpperCase() && s !== s.toLowerCase())) return s;
  return s.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

@Pipe({ name: 'displayName' })
export class DisplayNamePipe implements PipeTransform {
  transform(name: string | null | undefined): string {
    return displayName(name);
  }
}

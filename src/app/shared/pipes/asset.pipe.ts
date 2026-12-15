import { Pipe, PipeTransform } from '@angular/core';

/**
 * URL for an image path from the API. Uploads are stored as paths relative
 * to the site root ("uploads/hotels/1/x.webp"); a logo set by the platform
 * admin may be a full https URL. Both come out usable from any route.
 *
 *   <img [src]="hotel.logo_url | asset" />
 */
export function assetUrl(path: string | null | undefined): string {
  if (!path) return '';
  return /^(https?:)?\/\//i.test(path) || path.startsWith('/') ? path : '/' + path;
}

@Pipe({ name: 'asset' })
export class AssetPipe implements PipeTransform {
  transform(path: string | null | undefined): string {
    return assetUrl(path);
  }
}

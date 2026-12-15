import { Dialog } from '@angular/cdk/dialog';
import { Component, computed, inject, input } from '@angular/core';

import { PublicPhoto } from '../../core/models/public.models';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PhotoViewer, PhotoViewerData } from './photo-viewer';
import { AssetPipe } from '../../shared/pipes/asset.pipe';

/** Hotel photo gallery: one large + four small photos; any photo opens the full-screen viewer. */
@Component({
  selector: 'app-hotel-gallery',
  imports: [IconComponent, AssetPipe],
  template: `
<section aria-label="Photos">
  @if (photos().length) {
    <div class="grid" [class.single]="photos().length === 1">
      @for (p of grid(); track p.url; let i = $index) {
        <button type="button" class="tile" [class.lead]="i === 0" (click)="open(i)">
          <img
            [src]="(i === 0 ? p.url : p.thumb_url) | asset"
            [attr.srcset]="(p.thumb_url | asset) + ' 400w, ' + (p.url | asset) + ' 1600w'"
            [attr.sizes]="i === 0 ? '(max-width: 960px) 100vw, 600px' : '300px'"
            [alt]="p.caption || hotelName() + ', photo ' + (i + 1)"
            [attr.loading]="i === 0 ? 'eager' : 'lazy'"
            [attr.fetchpriority]="i === 0 ? 'high' : null"
          />
          @if (i === 4 && more() > 0) {
            <span class="more" aria-hidden="true">+{{ more() }} photos</span>
          }
        </button>
      }
    </div>
    @if (photos().length > 1) {
      <button type="button" class="all-photos" (click)="open(0)">
        <app-icon name="image" /> See all {{ photos().length }} photos
      </button>
    }
  } @else {
    <div class="no-photos" role="img" [attr.aria-label]="hotelName()">
      <app-icon name="building" />
    </div>
  }
</section>
  `,
  styleUrl: './hotel-gallery.scss',
})
export class HotelGallery {
  private readonly dialog = inject(Dialog);

  readonly photos = input.required<PublicPhoto[]>();
  readonly hotelName = input.required<string>();

  protected readonly grid = computed(() => this.photos().slice(0, 5));
  protected readonly more = computed(() => Math.max(0, this.photos().length - 5));

  protected open(start: number): void {
    const photos = this.photos();
    if (!photos.length) return;
    this.dialog.open<void, PhotoViewerData>(PhotoViewer, {
      data: { photos, start, title: this.hotelName() },
      ariaLabel: `${this.hotelName()} photos`,
      panelClass: 'photo-viewer-panel',
      autoFocus: 'dialog',
    });
  }
}

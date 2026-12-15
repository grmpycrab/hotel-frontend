import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, HostListener, inject, signal } from '@angular/core';

import { PublicPhoto } from '../../core/models/public.models';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { AssetPipe } from '../../shared/pipes/asset.pipe';

export interface PhotoViewerData {
  photos: PublicPhoto[];
  start: number;
  /** used in alt text when a photo has no caption */
  title: string;
}

/**
 * Full-screen photo viewer (opened with Dialog): arrow keys / buttons to
 * move, Escape to close (CDK dialog), swipe left/right on touch screens.
 */
@Component({
  selector: 'app-photo-viewer',
  imports: [IconComponent, AssetPipe],
  template: `
    <div class="viewer" (pointerdown)="down($event)" (pointerup)="up($event)">
      <header>
        <p class="count" aria-live="polite">{{ index() + 1 }} / {{ data.photos.length }}</p>
        <button type="button" class="icon-btn" aria-label="Close photos" (click)="ref.close()"><app-icon name="close" /></button>
      </header>

      <figure>
        <img [src]="photo().url | asset" [alt]="alt()" draggable="false" />
        @if (photo().caption) {
          <figcaption>{{ photo().caption }}</figcaption>
        }
      </figure>

      @if (data.photos.length > 1) {
        <button type="button" class="icon-btn nav prev" aria-label="Previous photo" (click)="move(-1)"><app-icon name="chevronLeft" /></button>
        <button type="button" class="icon-btn nav next" aria-label="Next photo" (click)="move(1)"><app-icon name="chevronRight" /></button>
      }
    </div>
  `,
  styles: `
    .viewer {
      position: fixed;
      inset: 0;
      display: grid;
      grid-template-rows: auto 1fr;
      background: rgb(10 10 12 / 0.96);
      color: #fff;
      touch-action: pan-y;
      user-select: none;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-3) var(--space-4);
    }
    .count { margin: 0; font-size: var(--text-sm); opacity: 0.85; }
    figure {
      display: grid;
      place-items: center;
      align-content: center;
      gap: var(--space-3);
      min-height: 0;
      margin: 0;
      padding: 0 var(--space-6) var(--space-5);
    }
    img {
      max-width: 100%;
      max-height: calc(100vh - 9rem);
      object-fit: contain;
      border-radius: var(--radius-control);
    }
    figcaption { font-size: var(--text-sm); opacity: 0.9; text-align: center; }
    .icon-btn {
      display: grid;
      place-items: center;
      width: 2.75rem;
      height: 2.75rem;
      border: 0;
      border-radius: 50%;
      background: rgb(255 255 255 / 0.12);
      color: #fff;
      cursor: pointer;
    }
    .icon-btn:hover { background: rgb(255 255 255 / 0.22); }
    .icon-btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .nav { position: absolute; top: 50%; transform: translateY(-50%); }
    .prev { left: var(--space-3); }
    .next { right: var(--space-3); }
    @media (max-width: 640px) {
      figure { padding: 0 var(--space-2) var(--space-4); }
      .nav { top: auto; bottom: var(--space-4); transform: none; }
    }
  `,
})
export class PhotoViewer {
  protected readonly data = inject<PhotoViewerData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);

  protected readonly index = signal(this.data.start);
  protected readonly photo = computed(() => this.data.photos[this.index()]);
  protected readonly alt = computed(
    () => this.photo().caption || `${this.data.title}, photo ${this.index() + 1} of ${this.data.photos.length}`,
  );

  private startX: number | null = null;

  @HostListener('document:keydown.arrowleft')
  protected prev(): void {
    this.move(-1);
  }

  @HostListener('document:keydown.arrowright')
  protected next(): void {
    this.move(1);
  }

  protected move(step: number): void {
    const n = this.data.photos.length;
    this.index.set((this.index() + step + n) % n);
  }

  protected down(e: PointerEvent): void {
    this.startX = e.pointerType === 'mouse' ? null : e.clientX;
  }

  protected up(e: PointerEvent): void {
    if (this.startX === null) {
      return;
    }
    const dx = e.clientX - this.startX;
    this.startX = null;
    if (Math.abs(dx) > 40) {
      this.move(dx < 0 ? 1 : -1);
    }
  }
}

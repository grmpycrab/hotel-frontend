import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';

import { PublicRoomType, RoomTypeQuote } from '../../core/models/public.models';
import { IconComponent, iconOrDefault } from '../../shared/components/icon/icon.component';
import { PricePipe } from '../../shared/pipes/price.pipe';
import { Button, Drawer, Stars } from '../../shared/ui';
import { longDate } from './cart';
import { AssetPipe } from '../../shared/pipes/asset.pipe';

export interface RoomTypeDrawerData {
  type: PublicRoomType;
  currency: string;
  /** the quote for the searched dates; null before the guest picks dates */
  quote: RoomTypeQuote | null;
  /** rooms of this type already in the cart */
  inCart: number;
}

/**
 * Room type details: photos, description, amenities, capacity, price
 * breakdown, quantity and "Add to booking". Closes with the chosen
 * quantity (0 = remove), or undefined when dismissed.
 */
@Component({
  selector: 'app-room-type-drawer',
  imports: [Drawer, Button, IconComponent, PricePipe, Stars, AssetPipe],
  template: `
    <app-drawer [title]="t.name">
      @if (t.photos.length) {
        <div class="photos" role="group" aria-label="Photos of {{ t.name }}">
          @for (p of t.photos; track p.url; let i = $index) {
            <img [src]="(i === 0 ? p.url : p.thumb_url) | asset" [attr.srcset]="(p.thumb_url | asset) + ' 400w, ' + (p.url | asset) + ' 1600w'" [attr.sizes]="i === 0 ? '(max-width: 720px) 100vw, 720px' : '240px'" [alt]="p.caption || t.name + ', photo ' + (i + 1)" loading="lazy" />
          }
        </div>
      }

      <ul class="facts">
        <li><app-icon name="users" edge="start" /> Sleeps {{ t.capacity }}</li>
        @if (t.bed_type) {
          <li><app-icon name="bed" /> {{ t.bed_type }}</li>
        }
        @if (t.size_sqm) {
          <li><app-icon name="home" /> {{ +t.size_sqm }} m²</li>
        }
        @if (t.rating_count > 0) {
          <li><app-stars [value]="+(t.rating_avg ?? 0)" /> {{ t.rating_avg }} ({{ t.rating_count }})</li>
        }
      </ul>

      @if (t.description) {
        <p class="desc">{{ t.description }}</p>
      }

      @if (t.amenities.length) {
        <h3>Amenities</h3>
        <ul class="amenities">
          @for (a of t.amenities; track a.code) {
            <li><app-icon [name]="icon(a.icon)" /> {{ a.name }}</li>
          }
        </ul>
      }

      <h3>Price</h3>
      @if (q; as q) {
        <table class="breakdown">
          <caption class="sr-only">Price per night</caption>
          <tbody>
            @for (n of nights(); track n.date) {
              <tr>
                <th scope="row">{{ n.label }}</th>
                <td>{{ n.amount | price: data.currency }}</td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{{ q.nights }} {{ q.nights === 1 ? 'night' : 'nights' }}, per room</th>
              <td>{{ q.stay_total | price: data.currency }}</td>
            </tr>
          </tfoot>
        </table>

        <div class="qty">
          <span id="qty-label">Rooms</span>
          <div class="stepper" role="group" aria-labelledby="qty-label">
            <button type="button" aria-label="One room fewer" [disabled]="quantity() <= 0" (click)="quantity.set(quantity() - 1)">
              <app-icon name="minus" />
            </button>
            <output aria-live="polite">{{ quantity() }}</output>
            <button type="button" aria-label="One room more" [disabled]="quantity() >= q.available_count" (click)="quantity.set(quantity() + 1)">
              <app-icon name="plus" />
            </button>
          </div>
          <span class="left">{{ q.available_count }} left</span>
        </div>
      } @else {
        <p class="muted">From {{ t.base_rate | price: data.currency : '1.0-0' }} per night. Choose your dates to see the price for your stay.</p>
      }

      <ng-container ngProjectAs="[drawer-footer]">
        @if (q) {
          <button appButton variant="secondary" type="button" (click)="ref.close()">Cancel</button>
          <button appButton type="button" [disabled]="quantity() === 0 && data.inCart === 0" (click)="ref.close(quantity())">
            {{ actionLabel() }}
          </button>
        }
      </ng-container>
    </app-drawer>
  `,
  styles: `
    .photos {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 85%;
      gap: var(--space-2);
      margin-bottom: var(--space-4);
      overflow-x: auto;
      scroll-snap-type: x mandatory;
    }
    .photos img {
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: var(--radius-control);
      scroll-snap-align: start;
    }
    .facts, .amenities {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      margin: 0 0 var(--space-4);
      padding: 0;
      list-style: none;
      color: var(--text-secondary);
    }
    .facts li, .amenities li { display: flex; align-items: center; gap: var(--space-2); }
    .amenities { display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); }
    .desc { margin: 0 0 var(--space-4); line-height: var(--leading); }
    h3 { margin: var(--space-4) 0 var(--space-2); font-size: var(--text-md); }
    .muted { color: var(--text-secondary); }
    .breakdown { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
    .breakdown th { font-weight: var(--weight-regular); text-align: left; color: var(--text-secondary); }
    .breakdown td { text-align: right; font-variant-numeric: tabular-nums; }
    .breakdown th, .breakdown td { padding: var(--space-1) 0; }
    .breakdown tfoot th, .breakdown tfoot td { padding-top: var(--space-2); border-top: 1px solid var(--border); color: var(--text); font-weight: var(--weight-strong); }
    .qty { display: flex; align-items: center; gap: var(--space-3); margin-top: var(--space-4); }
    .stepper { display: flex; align-items: center; border: 1px solid var(--border-strong); border-radius: var(--radius-pill); }
    .stepper button {
      display: grid; place-items: center; width: 2.5rem; height: 2.5rem;
      border: 0; border-radius: 50%; background: none; color: var(--text); cursor: pointer;
    }
    .stepper button:disabled { color: var(--text-muted); cursor: not-allowed; }
    .stepper button:focus-visible { outline: none; box-shadow: var(--focus-ring); }
    .stepper output { min-width: 2ch; text-align: center; font-weight: var(--weight-strong); }
    .left { color: var(--text-secondary); font-size: var(--text-sm); }
  `,
})
export class RoomTypeDrawer {
  protected readonly data = inject<RoomTypeDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<number>>(DialogRef);
  protected readonly t = this.data.type;
  protected readonly q = this.data.quote;
  protected readonly icon = iconOrDefault;

  protected readonly quantity = signal(this.data.inCart || (this.q && this.q.available_count > 0 ? 1 : 0));

  protected readonly nights = computed(() =>
    Object.entries(this.q?.nightly_breakdown ?? {}).map(([date, amount]) => ({ date, amount, label: longDate(date) })),
  );

  protected readonly actionLabel = computed(() => {
    if (this.data.inCart === 0) {
      return 'Add to booking';
    }
    return this.quantity() === 0 ? 'Remove from booking' : 'Update booking';
  });
}

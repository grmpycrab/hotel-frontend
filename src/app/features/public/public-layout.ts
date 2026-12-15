import { Dialog, DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { PublicHotel } from '../../core/models/public.models';
import { PublicSiteService } from '../../core/services/public-site.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { Button, ErrorState, Skeleton } from '../../shared/ui';
import { GuestAuth } from './guest-auth';
import { PublicHotelStore } from './public-hotel.store';
import { AssetPipe } from '../../shared/pipes/asset.pipe';

/** Sign-in dialog opened from the header. */
@Component({
  selector: 'app-public-sign-in',
  imports: [GuestAuth, IconComponent],
  template: `
    <div class="dialog">
      <header>
        <h2 id="sign-in-title">Sign in</h2>
        <button type="button" class="close" aria-label="Close" (click)="ref.close()"><app-icon name="close" /></button>
      </header>
      <app-guest-auth [slug]="data.slug" [hotelName]="data.name" (signedIn)="ref.close(true)" />
    </div>
  `,
  styles: `
    .dialog {
      width: min(26rem, calc(100vw - 2rem));
      padding: var(--space-5);
      border-radius: var(--radius-card);
      background: var(--surface);
      box-shadow: var(--shadow-raised);
    }
    header { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--space-3); }
    h2 { margin: 0; font-size: var(--text-lg); }
    .close { display: grid; place-items: center; width: 2.25rem; height: 2.25rem; border: 0; border-radius: var(--radius-control); background: transparent; color: var(--text-muted); cursor: pointer; }
    .close:hover { background: var(--surface-muted); }
    .close:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  `,
})
export class PublicSignIn {
  protected readonly data = inject<{ slug: string; name: string }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}

/**
 * Frame of a hotel's public site: header (logo, anchors, sign in / guest
 * menu), the page, footer. Resolves the hotel from /h/:slug (dev) or the
 * subdomain (production) and brands the page with its accent colour.
 */
@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, RouterLink, IconComponent, Button, ErrorState, Skeleton, AssetPipe],
  providers: [PublicHotelStore],
  templateUrl: './public-layout.html',
  styleUrl: './public-layout.scss',
})
export class PublicLayout {
  protected readonly store = inject(PublicHotelStore);
  private readonly meta = inject(Meta);
  protected readonly site = inject(PublicSiteService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(Dialog);
  private readonly router = inject(Router);

  /** route param in dev (/h/:slug); production uses the subdomain */
  readonly slug = input<string>();

  protected readonly hotel = this.store.hotelData;
  protected readonly menuOpen = signal(false);

  /** The signed-in guest, only when the account belongs to this hotel. */
  protected readonly guest = computed(() => {
    const user = this.auth.user();
    return user && user.role === 'guest' && user.hotel_slug === this.store.slug() ? user : null;
  });

  protected readonly home = computed(() => this.site.path(this.store.slug()));
  protected readonly year = new Date().getFullYear();

  constructor() {
    effect(() => {
      const slug = this.slug() ?? this.site.hostSlug;
      if (slug) {
        // only the slug drives this: store reads inside open() must not re-trigger it
        untracked(() => this.store.open(slug));
      }
    });
    // Arrived from another HotelDesk site with a hand-off code: continue the
    // guest's session here. Needs consent first? They'll see it on sign-in.
    const code = this.site.handoffCode;
    const slug = this.slug() ?? this.site.hostSlug;
    if (code && slug && this.auth.user()?.hotel_slug !== slug) {
      this.auth.exchangeHandoff(slug, code).subscribe({ error: () => undefined });
    }
    // Same title/description the API puts in the page HTML for crawlers
    // (PublicPageHtmlController); kept in sync when moving within the app.
    effect(() => {
      const h = this.hotel();
      document.title = h ? `${h.name} · Book direct` : 'Hotel';
      if (h) {
        this.meta.updateTag({ name: 'description', content: metaDescription(h) });
      }
    });
    inject(DestroyRef).onDestroy(() => this.meta.removeTag("name='description'"));
  }

  protected signIn(): void {
    const h = this.hotel();
    if (h) {
      this.dialog.open(PublicSignIn, { data: { slug: h.slug, name: h.name }, ariaLabelledBy: 'sign-in-title', autoFocus: 'first-tabbable' });
    }
  }

  protected signOut(): void {
    this.menuOpen.set(false);
    this.auth.logout();
    void this.router.navigateByUrl(this.home());
  }

  /** In-page anchor that works from any public route (e.g. checkout -> #rooms). */
  protected anchor(id: string): string {
    return `${this.home()}#${id}`;
  }
}

/** Hotel description as one line of at most 160 characters (as the API's page HTML does). */
export function metaDescription(h: PublicHotel): string {
  const text = (h.description ?? '').replace(/\s+/g, ' ').trim();
  if (!text) {
    const place = [...new Set([h.location.city, h.location.country].filter(Boolean))].join(', ');
    return `Book ${h.name}${place ? ` in ${place}` : ''} direct: rooms, prices and guest reviews.`;
  }
  return text.length <= 160 ? text : text.slice(0, 159).replace(/\s+\S*$/, '') + '…';
}

/**
 * Call in a page's constructor: asks search engines not to index it while it
 * is shown (checkout and confirmation belong to one guest's visit).
 */
export function noIndexWhileShown(): void {
  const meta = inject(Meta);
  meta.updateTag({ name: 'robots', content: 'noindex' });
  inject(DestroyRef).onDestroy(() => meta.removeTag("name='robots'"));
}

import { computed, effect, inject, Injectable, signal } from '@angular/core';

import { TenantService } from '../../core/services/tenant.service';
import { brandTokens, ThemeMode } from './brand-colors';

const STORAGE_KEY = 'hotel-theme-mode';

/**
 * Light/dark mode and branding. Colours themselves live in
 * styles/_tokens.scss; this service sets data-theme on <html>, marks
 * platform screens with data-brand="platform", and, when a hotel has an
 * accent colour, overrides the --primary tokens.
 *
 * Platform screens (directory, super admin, sign-in: no hotel in view)
 * wear HotelDesk's indigo in both modes. Hotel screens (staff of a hotel,
 * a hotel's public page) wear the hotel's accent, or the default tokens
 * when it has none.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly tenant = inject(TenantService);

  /** Current mode, exposed as a signal so components can react to changes. */
  readonly mode = signal<ThemeMode>(this.resolveInitialMode());

  /**
   * The hotel public page that is open, with its accent (null: none set).
   * Wins over the signed-in user's hotel while set (a guest of one hotel
   * may browse another's page).
   */
  private readonly hotelPage = signal<{ accent: string | null } | null>(null);

  /** A platform page (the directory) is open: HotelDesk's own colours, no hotel's. */
  private readonly platformPage = signal(false);

  /** No hotel in view: HotelDesk's brand. */
  readonly isPlatform = computed(
    () => this.platformPage() || (this.hotelPage() === null && this.tenant.hotel() === null && !this.tenant.pending()),
  );

  constructor() {
    effect(() => {
      const page = this.hotelPage();
      const accent = this.isPlatform() ? null : page ? page.accent : this.tenant.hotel()?.theme_color;
      this.applyToDom(this.mode(), accent, this.isPlatform());
    });
  }

  /** A hotel's public page is open (accent null while loading or when it has none). */
  enterHotelPage(accent: string | null): void {
    this.hotelPage.set({ accent });
  }

  /** The public page closed: the signed-in user's hotel (or the platform) brands the app again. */
  leaveHotelPage(): void {
    this.hotelPage.set(null);
  }

  /** While on, HotelDesk's brand tokens apply whatever hotel the user belongs to. */
  setPlatformPage(on: boolean): void {
    this.platformPage.set(on);
  }

  toggle(): void {
    this.setMode(this.mode() === 'light' ? 'dark' : 'light');
  }

  setMode(mode: ThemeMode): void {
    this.mode.set(mode);
    localStorage.setItem(STORAGE_KEY, mode);
  }

  private applyToDom(mode: ThemeMode, accent: string | null | undefined, platform: boolean): void {
    const root = document.documentElement;
    // The canonical dark-mode hook for the token file.
    root.setAttribute('data-theme', mode);
    if (platform) root.setAttribute('data-brand', 'platform');
    else root.removeAttribute('data-brand');

    const brand = brandTokens(accent, mode);
    for (const name of ['--primary', '--primary-hover', '--primary-soft', '--primary-text', '--on-primary']) {
      if (brand) root.style.setProperty(name, brand[name]);
      else root.style.removeProperty(name);
    }
  }

  private resolveInitialMode(): ThemeMode {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }

    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }
}

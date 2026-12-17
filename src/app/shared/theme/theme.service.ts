import { effect, inject, Injectable, signal } from '@angular/core';

import { TenantService } from '../../core/services/tenant.service';
import { brandTokens, ThemeMode } from './brand-colors';

const STORAGE_KEY = 'hotel-theme-mode';

/**
 * Light/dark mode and tenant branding. Colours themselves live in
 * styles/_tokens.scss; this service only sets data-theme on <html> and,
 * when the hotel has an accent colour, overrides the --primary tokens.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly tenant = inject(TenantService);

  /** Current mode, exposed as a signal so components can react to changes. */
  readonly mode = signal<ThemeMode>(this.resolveInitialMode());

  /**
   * Accent of the hotel whose public page is open; wins over the signed-in
   * user's hotel while set (a guest of one hotel may browse another's page).
   */
  private readonly pageAccent = signal<string | null>(null);

  /** A platform page (the directory) is open: HotelDesk's own colours, no hotel's. */
  private readonly platformPage = signal(false);

  constructor() {
    effect(() =>
      this.applyToDom(this.mode(), this.platformPage() ? null : (this.pageAccent() ?? this.tenant.hotel()?.theme_color)),
    );
  }

  /** Brand the app with a public page's accent colour; null restores the tenant's. */
  setPageAccent(accent: string | null): void {
    this.pageAccent.set(accent);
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

  private applyToDom(mode: ThemeMode, accent: string | null | undefined): void {
    const root = document.documentElement;
    // The canonical dark-mode hook for the token file.
    root.setAttribute('data-theme', mode);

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

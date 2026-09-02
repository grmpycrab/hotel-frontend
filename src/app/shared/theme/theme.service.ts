import { computed, effect, Injectable, signal } from '@angular/core';
import { hotelTheme, HotelThemeMode } from './hotel_theme';

const STORAGE_KEY = 'hotel-theme-mode';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  /** Current mode, exposed as a signal so components can react to changes. */
  readonly mode = signal<HotelThemeMode>(this.resolveInitialMode());

  /** Current palette derived from the active mode. */
  readonly palette = computed(() => hotelTheme.getPalette(this.mode()));

  /** CSS custom properties derived from the active mode. */
  readonly cssVars = computed(() => hotelTheme.getCssVariables(this.mode()));

  constructor() {
    effect(() => this.applyToDom(this.cssVars(), this.mode()));
  }

  toggle(): void {
    this.setMode(this.mode() === 'light' ? 'dark' : 'light');
  }

  setMode(mode: HotelThemeMode): void {
    this.mode.set(mode);
    localStorage.setItem(STORAGE_KEY, mode);
  }

  private applyToDom(variables: Record<string, string>, mode: HotelThemeMode): void {
    const root = document.documentElement;

    for (const [name, value] of Object.entries(variables)) {
      root.style.setProperty(name, value);
    }

    // This is the canonical dark-mode hook for global SCSS and any CSS that
    // needs to key off the root rather than a component class.
    root.setAttribute('data-theme', mode);
  }

  private resolveInitialMode(): HotelThemeMode {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }

    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }
}
import { Component, computed, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { hotelTheme, type HotelThemeMode } from './shared/theme/hotel_theme';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('Hotel Reservation System');
  protected readonly mode = signal<HotelThemeMode>('light');

  protected readonly palette = computed(() => hotelTheme.getPalette(this.mode()));

  protected readonly themeVars = computed(() => hotelTheme.getCssVariables(this.mode()));

  protected toggleTheme(): void {
    this.mode.update((current) => (current === 'light' ? 'dark' : 'light'));
  }
}

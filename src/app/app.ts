import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { AuthService } from './core/services/auth.service';
import { ThemeToggleComponent } from './shared/components/theme-toggle/theme-toggle.component';
import { ThemeService } from './shared/theme/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ThemeToggleComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  private readonly themeService = inject(ThemeService);
  private readonly auth = inject(AuthService);
  protected readonly user = this.auth.user;
  protected readonly title = signal('Hotel Reservation System');
  protected readonly mode = this.themeService.mode;
  protected readonly palette = this.themeService.palette;

  protected logout(): void {
    this.auth.logout({ redirect: true });
  }

  protected toggleTheme(): void {
    this.themeService.toggle();
  }
}

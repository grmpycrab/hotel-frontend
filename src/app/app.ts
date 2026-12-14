import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { Role } from './core/models/api.models';
import { AuthService } from './core/services/auth.service';
import { ThemeToggleComponent } from './shared/components/theme-toggle/theme-toggle.component';
import { ThemeService } from './shared/theme/theme.service';

/** Main navigation; each link is shown only to the roles its route allows. */
const NAV: { path: string; label: string; roles: Role[] }[] = [
  { path: '/bookings', label: 'Bookings', roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'] },
  { path: '/rooms', label: 'Rooms', roles: ['hotel_admin', 'front_desk'] },
  { path: '/guests', label: 'Guests', roles: ['hotel_admin', 'front_desk'] },
  { path: '/payments', label: 'Payments', roles: ['hotel_admin', 'accounting'] },
  { path: '/staff', label: 'Staff', roles: ['hotel_admin'] },
  { path: '/admin/hotels', label: 'Hotels', roles: ['super_admin'] },
];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ThemeToggleComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  private readonly themeService = inject(ThemeService);
  private readonly auth = inject(AuthService);
  protected readonly user = this.auth.user;
  protected readonly navLinks = computed(() => {
    const role = this.user()?.role;
    return role ? NAV.filter((link) => link.roles.includes(role)) : [];
  });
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

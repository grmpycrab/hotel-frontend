import { Location } from '@angular/common';
import { Component, computed, HostListener, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { Role } from './core/models/api.models';
import { AuthService } from './core/services/auth.service';
import { IconComponent, IconName } from './shared/components/icon/icon.component';
import { RoleSwitcher } from './shared/components/role-switcher/role-switcher';
import { ThemeService } from './shared/theme/theme.service';
import { TenantService } from './core/services/tenant.service';
import { ToastHost } from './shared/ui/toast';

interface NavLink {
  path: string;
  label: string;
  icon: IconName;
  roles: Role[];
}

/** Main navigation; each link is shown only to the roles its route allows. */
const NAV: NavLink[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'dashboard', roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'] },
  { path: '/bookings', label: 'Bookings', icon: 'calendar', roles: ['guest', 'front_desk', 'hotel_admin', 'accounting'] },
  { path: '/bookings/new', label: 'New booking', icon: 'plus', roles: ['guest', 'front_desk', 'hotel_admin'] },
  { path: '/rooms', label: 'Rooms', icon: 'bed', roles: ['hotel_admin', 'front_desk'] },
  { path: '/room-types', label: 'Room types & rates', icon: 'tag', roles: ['hotel_admin'] },
  { path: '/guests', label: 'Guests', icon: 'users', roles: ['hotel_admin', 'front_desk'] },
  { path: '/payments', label: 'Payments', icon: 'wallet', roles: ['hotel_admin', 'accounting'] },
  { path: '/staff', label: 'Staff', icon: 'badge', roles: ['hotel_admin'] },
  { path: '/admin/hotels', label: 'Hotels', icon: 'building', roles: ['super_admin'] },
];

const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Platform admin',
  hotel_admin: 'Hotel admin',
  front_desk: 'Front desk',
  accounting: 'Accounting',
  guest: 'Guest',
};

/** Pages that render full-screen, without the sidebar shell. */
const BARE_PAGES = ['/login', '/forgot-password', '/hotels', '/change-password'];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, RoleSwitcher, ToastHost],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly theme = inject(ThemeService);
  /** current hotel (name, logo) for the sidebar; null for super_admin */
  protected readonly hotel = inject(TenantService).hotel;

  protected readonly user = this.auth.user;
  protected readonly mode = this.theme.mode;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Title of the deepest active route, shown in the top bar. */
  protected readonly pageTitle = computed(() => {
    this.url();
    let route = this.router.routerState.snapshot.root;
    let title = route.title ?? '';
    while (route.firstChild) {
      route = route.firstChild;
      title = route.title ?? title;
    }
    return title;
  });

  protected readonly showShell = computed(
    () => this.user() !== null && !BARE_PAGES.some((p) => this.url().split('?')[0] === p),
  );

  protected readonly navLinks = computed(() => {
    const role = this.user()?.role;
    return role ? NAV.filter((link) => link.roles.includes(role)) : [];
  });

  protected readonly roleLabel = computed(() => {
    const role = this.user()?.role;
    return role ? ROLE_LABELS[role] : '';
  });

  protected readonly initials = computed(() =>
    (this.user()?.name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]!.toUpperCase())
      .join(''),
  );

  /** Desktop: collapse to an icon rail. Mobile: slide-in drawer. */
  protected readonly sidebarCollapsed = signal(false);
  protected readonly drawerOpen = signal(false);
  protected readonly menuOpen = signal(false);

  protected toggleSidebar(): void {
    if (window.matchMedia('(max-width: 900px)').matches) {
      this.drawerOpen.update((open) => !open);
    } else {
      this.sidebarCollapsed.update((c) => !c);
    }
  }

  protected back(): void {
    this.location.back();
  }

  protected toggleTheme(): void {
    this.theme.toggle();
  }

  protected logout(): void {
    this.menuOpen.set(false);
    this.auth.logout({ redirect: true });
  }

  /** Close the user menu on outside click or Escape. */
  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!(event.target as HTMLElement | null)?.closest('.user-menu')) {
      this.menuOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.menuOpen.set(false);
    this.drawerOpen.set(false);
  }
}

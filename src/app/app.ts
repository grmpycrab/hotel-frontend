import { Location } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, HostListener, inject, Injector, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, debounceTime, filter, map, of, switchMap } from 'rxjs';

import { navFor } from './core/nav';
import { Role } from './core/models/api.models';
import { AuthService } from './core/services/auth.service';
import { BookingsService } from './core/services/bookings.service';
import { BRAND } from './core/config/brand';
import { forgetLegacyLoginMemory } from './core/utils/login-memory';
import { IconComponent } from './shared/components/icon/icon.component';
import { RoleSwitcher } from './shared/components/role-switcher/role-switcher';
import { ThemeService } from './shared/theme/theme.service';
import { TenantService } from './core/services/tenant.service';
import { PublicSiteService } from './core/services/public-site.service';
import { Avatar } from './shared/ui/avatar';
import { FabCover } from './shared/ui/fab';
import { NotificationBell } from './shared/ui/notification-bell';
import { ToastHost } from './shared/ui/toast';
import { AssetPipe } from './shared/pipes/asset.pipe';

const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Platform admin',
  hotel_admin: 'Hotel admin',
  front_desk: 'Front desk',
  accounting: 'Accounting',
  guest: 'Guest',
};

/** Remembers the collapsed sidebar per browser ('1' collapsed). */
const SIDEBAR_KEY = 'hotel-sidebar-collapsed';

/** Pages that render full-screen, without the sidebar shell. */
const BARE_PAGES = ['/login', '/forgot-password', '/hotels', '/change-password', '/help', '/privacy', '/terms'];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, RoleSwitcher, ToastHost, AssetPipe, Avatar, NotificationBell],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly theme = inject(ThemeService);
  private readonly tenant = inject(TenantService);
  private readonly bookings = inject(BookingsService);
  private readonly injector = inject(Injector);
  private readonly publicSite = inject(PublicSiteService);
  private readonly cdr = inject(ChangeDetectorRef);
  /** current hotel (name, logo) for the sidebar; null for super_admin */
  protected readonly hotel = this.tenant.hotel;
  protected readonly hotelPending = this.tenant.pending;

  protected readonly user = this.auth.user;
  protected readonly mode = this.theme.mode;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly productName = BRAND.product;

  protected readonly showShell = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    return this.user() !== null && !BARE_PAGES.includes(path) && !this.publicSite.isPublicPath(path);
  });

  protected readonly navLinks = computed(() => navFor(this.user()?.role, this.tenant.features()));

  /** Back only on detail pages: anything that isn't a sidebar destination. */
  protected readonly showBack = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    return !this.navLinks().some((l) => l.path === path);
  });

  /** Hotel staff: the pending-bookings badge and the notification bell. */
  protected readonly isHotelStaff = computed(() => {
    const role = this.user()?.role;
    return role === 'hotel_admin' || role === 'front_desk' || role === 'accounting';
  });

  /** Pending-bookings badge on the Bookings link; refreshed on every navigation. */
  protected readonly pendingCount = signal(0);

  constructor() {
    forgetLegacyLoginMemory();
    inject(FabCover).coverWhile(this.drawerOpen);
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        debounceTime(300),
        switchMap(() =>
          this.isHotelStaff() && this.showShell()
            ? this.bookings.list({ status: 'pending', from: this.tenant.today(), per_page: 1 }).pipe(
                map((page) => page.pagination.total),
                catchError(() => of(this.pendingCount())),
              )
            : of(0),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((count) => this.pendingCount.set(count));
  }

  /** super admin "View as": the hotel and role being previewed */
  protected readonly previewing = computed(() => this.user()?.previewing ?? null);
  protected readonly exiting = signal(false);

  protected exitPreview(): void {
    this.exiting.set(true);
    this.auth.viewAs('super_admin').subscribe({
      // full reload, as when entering: every screen re-reads its role
      next: () => window.location.assign('/admin/hotels'),
      error: () => this.exiting.set(false),
    });
  }

  protected readonly roleLabel = computed(() => {
    const role = this.user()?.role;
    return role ? ROLE_LABELS[role] : '';
  });

  /** Desktop: collapse to an icon rail. Mobile: slide-in drawer. */
  protected readonly sidebarCollapsed = signal(localStorage.getItem(SIDEBAR_KEY) === '1');
  /** true while the collapse view transition runs (names the parts it animates) */
  protected readonly morphing = signal(false);
  private sidebarMotion: ViewTransition | null = null;
  protected readonly drawerOpen = signal(false);
  protected readonly menuOpen = signal(false);

  protected toggleSidebar(): void {
    if (window.matchMedia('(max-width: 900px)').matches) {
      this.drawerOpen.update((open) => !open);
    } else {
      this.setCollapsed(!this.sidebarCollapsed());
    }
  }

  /**
   * Changes the layout once; where view transitions exist (and motion is
   * welcome) the browser animates between the two states (styles.scss).
   * A toggle during a running transition finishes that one first.
   */
  private setCollapsed(collapsed: boolean): void {
    const apply = () => {
      this.sidebarCollapsed.set(collapsed);
      localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0');
      this.cdr.detectChanges();
    };
    this.sidebarMotion?.skipTransition();
    if (!('startViewTransition' in document) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply();
      return;
    }
    const root = document.documentElement;
    this.morphing.set(true);
    this.cdr.detectChanges();
    root.dataset['sidebarMotion'] = collapsed ? 'collapse' : 'expand';
    const motion = document.startViewTransition(apply);
    this.sidebarMotion = motion;
    motion.finished.finally(() => {
      if (this.sidebarMotion !== motion) return;
      this.sidebarMotion = null;
      delete root.dataset['sidebarMotion'];
      this.morphing.set(false);
    });
  }

  protected openSearch(): void {
    this.openPalette();
  }

  /** The search palette loads on first use (it isn't needed to start the app). */
  private openPalette(): void {
    void import('./shared/components/command-palette/command-palette').then((m) =>
      this.injector.get(m.CommandPaletteService).open(),
    );
  }

  /** Ctrl+K / Cmd+K opens the search palette anywhere in the app shell. */
  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && this.showShell()) {
      event.preventDefault();
      this.openPalette();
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

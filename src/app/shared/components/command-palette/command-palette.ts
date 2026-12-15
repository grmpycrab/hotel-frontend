import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Component, computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, forkJoin, map, Observable, of, switchMap, tap } from 'rxjs';

import { navFor } from '../../../core/nav';
import { Booking, Guest, Room } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { TenantService } from '../../../core/services/tenant.service';
import { BookingsService } from '../../../core/services/bookings.service';
import { GuestsService } from '../../../core/services/guests.service';
import { RoomsService } from '../../../core/services/rooms.service';
import { IconComponent, IconName } from '../icon/icon.component';

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  icon: IconName;
  link: (string | number)[];
}

interface PaletteGroup {
  label: string;
  items: PaletteItem[];
}

const MAX_PER_GROUP = 5;

/**
 * Ctrl+K / Cmd+K search over pages, bookings, guests and rooms, built on the
 * existing list endpoints:
 *  - pages: the role's navigation links (no request)
 *  - bookings: by number only ("42" or "#42"); the bookings API has no text search
 *  - guests: GET /guests?q= (name, email or phone)
 *  - rooms: GET /rooms once per opening, filtered here by number or type
 */
@Component({
  selector: 'app-command-palette',
  imports: [IconComponent],
  template: `
    <div class="search">
      <app-icon name="search" />
      <input
        #box
        type="text"
        role="combobox"
        aria-label="Search pages, bookings, guests and rooms"
        aria-autocomplete="list"
        aria-controls="palette-results"
        [attr.aria-expanded]="flat().length > 0"
        [attr.aria-activedescendant]="activeItem()?.id ?? null"
        placeholder="Search pages, booking #, guests, rooms…"
        autocomplete="off"
        spellcheck="false"
        [value]="query()"
        (input)="setQuery(box.value)"
        (keydown)="onKey($event)"
      />
      @if (searching()) { <span class="busy" aria-hidden="true"></span> }
    </div>

    <div id="palette-results" class="results" role="listbox" aria-label="Results">
      @for (group of groups(); track group.label) {
        <div role="group" [attr.aria-labelledby]="'grp-' + $index">
          <p class="group-label" [id]="'grp-' + $index">{{ group.label }}</p>
          @for (item of group.items; track item.id) {
            <div
              role="option"
              class="option"
              [id]="item.id"
              [attr.aria-selected]="item.id === activeItem()?.id"
              (mousemove)="activate(item)"
              (click)="go(item)"
            >
              <app-icon [name]="item.icon" />
              <span class="label">{{ item.label }}</span>
              @if (item.hint) { <span class="hint">{{ item.hint }}</span> }
            </div>
          }
        </div>
      } @empty {
        <p class="empty">{{ searching() ? 'Searching…' : 'No matches. Try a booking number, a guest name or a room number.' }}</p>
      }
    </div>

    <footer>
      <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
      <span><kbd>Enter</kbd> open</span>
      <span><kbd>Esc</kbd> close</span>
    </footer>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      max-height: min(32rem, 76vh);
    }
    .search {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-bottom: 1px solid var(--border);
      color: var(--text-muted);
    }
    input {
      flex: 1;
      min-width: 0;
      border: none;
      background: transparent;
      color: var(--text);
      font: inherit;
      font-size: var(--text-md);
      padding: var(--space-2) 0;
    }
    input:focus,
    input:focus-visible {
      outline: none;
    }
    .busy {
      width: 1rem;
      height: 1rem;
      border: 2px solid var(--border);
      border-top-color: var(--primary);
      border-radius: var(--radius-pill);
      animation: spin var(--duration-loop) linear infinite;
    }
    .results {
      flex: 1;
      overflow-y: auto;
      padding: var(--space-2);
    }
    .group-label {
      margin: var(--space-2) var(--space-3) var(--space-1);
      color: var(--text-muted);
      font-size: var(--text-xs);
      font-weight: var(--weight-strong);
    }
    .option {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-control);
      color: var(--text);
      font-size: var(--text-sm);
      cursor: pointer;
    }
    .option app-icon {
      color: var(--text-muted);
    }
    .option[aria-selected='true'] {
      background: var(--primary-soft);
      color: var(--primary-text);
    }
    .option[aria-selected='true'] app-icon {
      color: inherit;
    }
    .label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .hint {
      color: var(--text-muted);
      font-size: var(--text-xs);
      white-space: nowrap;
    }
    .empty {
      margin: 0;
      padding: var(--space-5) var(--space-3);
      color: var(--text-secondary);
      font-size: var(--text-sm);
      text-align: center;
    }
    footer {
      display: flex;
      gap: var(--space-4);
      padding: var(--space-2) var(--space-4);
      border-top: 1px solid var(--border);
      color: var(--text-muted);
      font-size: var(--text-xs);
    }
    kbd {
      display: inline-block;
      min-width: 1.25rem;
      margin-right: var(--space-1);
      padding: 0 var(--space-1);
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface-muted);
      font: inherit;
      text-align: center;
    }
    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class CommandPalette {
  private readonly ref = inject(DialogRef);
  private readonly router = inject(Router);
  private readonly bookings = inject(BookingsService);
  private readonly guestsApi = inject(GuestsService);
  private readonly roomsApi = inject(RoomsService);
  private readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantService);

  private readonly role = this.auth.user()?.role;
  /** guests and rooms are front-office lists (same roles as their routes) */
  private readonly frontOffice = this.auth.hasRole('hotel_admin', 'front_desk');
  private readonly hotelUser = this.auth.hasRole('guest', 'front_desk', 'hotel_admin', 'accounting');

  protected readonly query = signal('');
  protected readonly searching = signal(false);
  private readonly booking = signal<Booking | null>(null);
  private readonly guests = signal<Guest[]>([]);
  private readonly rooms = signal<Room[]>([]);
  private readonly activeId = signal<string | null>(null);

  protected readonly groups = computed<PaletteGroup[]>(() => {
    const q = this.query().trim().toLowerCase();
    const groups: PaletteGroup[] = [];

    const pages = navFor(this.role, this.tenant.features())
      .filter((link) => !q || link.label.toLowerCase().includes(q))
      .map((link) => ({ id: 'page' + link.path.replaceAll('/', '-'), label: link.label, icon: link.icon, link: [link.path] }));
    if (pages.length) groups.push({ label: 'Pages', items: pages });

    const b = this.booking();
    if (q && b) {
      groups.push({
        label: 'Bookings',
        items: [
          {
            id: 'booking-' + b.id,
            label: `Booking #${b.id}` + (b.guest_name ? ` · ${b.guest_name}` : ''),
            hint: `${b.check_in} – ${b.check_out} · ${b.status.replace('_', ' ')}`,
            icon: 'calendar',
            link: ['/bookings', b.id],
          },
        ],
      });
    }

    if (q && this.guests().length) {
      groups.push({
        label: 'Guests',
        items: this.guests()
          .slice(0, MAX_PER_GROUP)
          .map((g) => ({ id: 'guest-' + g.id, label: g.name, hint: g.email ?? g.phone ?? undefined, icon: 'users', link: ['/guests', g.id] })),
      });
    }

    if (q) {
      const rooms = this.rooms()
        .filter((r) => r.room_number.toLowerCase().includes(q) || r.room_type_name.toLowerCase().includes(q))
        .slice(0, MAX_PER_GROUP)
        .map((r) => ({
          id: 'room-' + r.id,
          label: `Room ${r.room_number}`,
          hint: `${r.room_type_name} · ${r.status.replaceAll('_', ' ')}`,
          icon: 'bed' as IconName,
          link: ['/rooms'],
        }));
      if (rooms.length) groups.push({ label: 'Rooms', items: rooms });
    }
    return groups;
  });

  protected readonly flat = computed(() => this.groups().flatMap((g) => g.items));

  /** keeps the highlighted row when results change, else the first row */
  protected readonly activeItem = computed<PaletteItem | null>(() => {
    const items = this.flat();
    return items.find((i) => i.id === this.activeId()) ?? items[0] ?? null;
  });

  constructor() {
    if (this.frontOffice) {
      this.roomsApi
        .rooms()
        .pipe(catchError(() => of([] as Room[])), takeUntilDestroyed())
        .subscribe((rooms) => this.rooms.set(rooms));
    }

    toObservable(this.query)
      .pipe(
        map((q) => q.trim()),
        debounceTime(200),
        distinctUntilChanged(),
        tap(() => this.searching.set(true)),
        switchMap((q) => this.searchRemote(q)),
        takeUntilDestroyed(),
      )
      .subscribe(([booking, guests]) => {
        this.booking.set(booking);
        this.guests.set(guests);
        this.searching.set(false);
      });
  }

  private searchRemote(q: string): Observable<[Booking | null, Guest[]]> {
    const number = /^#?(\d+)$/.exec(q)?.[1];
    const booking$ =
      number && this.hotelUser
        ? this.bookings.get(Number(number)).pipe(catchError(() => of(null)))
        : of(null);
    const guests$ =
      q.length >= 2 && this.frontOffice
        ? this.guestsApi.list({ q, per_page: MAX_PER_GROUP }).pipe(
            map((page) => page.items),
            catchError(() => of([] as Guest[])),
          )
        : of([] as Guest[]);
    return forkJoin([booking$, guests$]);
  }

  protected setQuery(value: string): void {
    this.query.set(value);
  }

  protected activate(item: PaletteItem): void {
    this.activeId.set(item.id);
  }

  protected onKey(event: KeyboardEvent): void {
    const items = this.flat();
    const index = items.findIndex((i) => i.id === this.activeItem()?.id);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!items.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = items[(index + step + items.length) % items.length];
      this.activeId.set(next.id);
      document.getElementById(next.id)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = this.activeItem();
      if (item) this.go(item);
    }
  }

  protected go(item: PaletteItem): void {
    this.ref.close();
    void this.router.navigate(item.link);
  }
}

/** Opens the palette (once; a second Ctrl+K while it is open does nothing). */
@Injectable({ providedIn: 'root' })
export class CommandPaletteService {
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);

  open(): void {
    if (this.dialog.getDialogById('command-palette')) return;
    this.dialog.open(CommandPalette, {
      id: 'command-palette',
      ariaLabel: 'Search',
      panelClass: 'app-palette-panel',
      backdropClass: 'app-backdrop',
      autoFocus: 'first-tabbable',
      positionStrategy: this.overlay.position().global().centerHorizontally().top('12vh'),
    });
  }
}

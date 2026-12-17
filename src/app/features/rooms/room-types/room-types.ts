import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { facts, plural } from '../../../core/utils/plural';
import { combineLatest } from 'rxjs';

import { Room, RoomType } from '../../../core/models/api.models';
import { RoomsService } from '../../../core/services/rooms.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { Button, Dialogs, EmptyState, ErrorState, PageHeader, PreviewLock, Skeleton, ToastService } from '../../../shared/ui';
import { RatePlans } from './rate-plans';
import { RoomTypeForm } from './room-type-form';
import { TenantService } from '../../../core/services/tenant.service';

/**
 * hotel_admin: room types as cards (capacity, base rate, amenities, rooms of
 * the type). Add/edit in a drawer; per type, rate plans and a rate calendar.
 */
@Component({
  selector: 'app-room-types',
  imports: [IconComponent, MoneyPipe, Button, EmptyState, ErrorState, PageHeader, PreviewLock, Skeleton],
  templateUrl: './room-types.html',
  styleUrl: './room-types.scss',
})
export class RoomTypes implements OnInit {
  /** the hotel's currency, passed to the pure money pipe */
  protected readonly currency = inject(TenantService).currency;
  private readonly rooms = inject(RoomsService);
  private readonly dialogs = inject(Dialogs);
  private readonly toast = inject(ToastService);

  protected readonly types = signal<RoomType[]>([]);
  private readonly roomList = signal<Room[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);

  /** rooms per type id */
  protected readonly subtitle = computed(() =>
    this.loading() ? null : facts(plural(this.types().length, 'room type'), plural(this.roomList().length, 'room')),
  );
  protected readonly roomCount = computed(() => {
    const counts = new Map<number, number>();
    for (const r of this.roomList()) counts.set(r.room_type_id, (counts.get(r.room_type_id) ?? 0) + 1);
    return counts;
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    combineLatest({ types: this.rooms.roomTypes(), rooms: this.rooms.rooms() }).subscribe({
      next: ({ types, rooms }) => {
        this.types.set(sortTypes(types));
        this.roomList.set(rooms);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  protected openForm(type: RoomType | null): void {
    this.dialogs.drawer<RoomType, RoomType | null>(RoomTypeForm, type).closed.subscribe((saved) => {
      if (!saved) return;
      this.types.update((list) => sortTypes(type ? list.map((t) => (t.id === saved.id ? saved : t)) : [...list, saved]));
      this.toast.success(type ? `${saved.name} saved.` : `${saved.name} added.`);
    });
  }

  protected openRates(type: RoomType): void {
    this.dialogs.drawer(RatePlans, type, { wide: true });
  }

  protected initials(name: string): string {
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }
}

function sortTypes(types: RoomType[]): RoomType[] {
  return [...types].sort((a, b) => a.name.localeCompare(b.name));
}

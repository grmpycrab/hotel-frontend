import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { plural } from '../../../core/utils/plural';
import { DisplayNamePipe } from '../../../shared/pipes/display-name.pipe';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, Subject } from 'rxjs';

import { Guest } from '../../../core/models/api.models';
import { GuestsService } from '../../../core/services/guests.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import {
  Avatar,
  Button,
  Dialogs,
  EmptyState,
  ErrorState,
  PageHeader,
  PreviewLock,
  Skeleton,
  Table,
  TableCell,
  TableColumn,
  ToastService,
  TableCard,
} from '../../../shared/ui';
import { DetailDrawers } from '../../details/detail-link';
import { GuestForm } from '../guest-form';

const PER_PAGE = 20;

/** Front desk / admin: search guest records and register walk-in guests. */
@Component({
  selector: 'app-guest-list',
  imports: [DisplayNamePipe, TableCard, FormsModule, IconComponent, Avatar, Button, EmptyState, ErrorState, PageHeader, PreviewLock, Skeleton, Table, TableCell],
  templateUrl: './guest-list.html',
  styleUrl: './guest-list.scss',
})
export class GuestList implements OnInit {
  private readonly guests = inject(GuestsService);
  private readonly dialogs = inject(Dialogs);
  private readonly drawers = inject(DetailDrawers);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly perPage = PER_PAGE;
  protected query = '';
  private readonly typed = new Subject<string>();

  protected readonly items = signal<Guest[]>([]);
  protected readonly plural = plural;
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  protected readonly highlight = signal<number[]>([]);

  protected readonly columns: TableColumn<Guest>[] = [
    { key: 'name', label: 'Guest' },
    { key: 'phone', label: 'Phone' },
    { key: 'account', label: 'Account', value: (g) => (g.has_account ? 'Online account' : 'Walk-in') },
    { key: 'created_at', label: 'Since', value: (g) => g.created_at.slice(0, 10) },
  ];

  ngOnInit(): void {
    // search as you type, 300ms after the last key
    this.typed.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.search());
    this.load();
  }

  protected onType(value: string): void {
    this.query = value;
    this.typed.next(value.trim());
  }

  protected search(): void {
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected clear(): void {
    this.onType('');
    this.search();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.guests.list({ q: this.query.trim(), page: this.page(), per_page: PER_PAGE }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.total.set(res.pagination.total);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }

  protected open(guest: Guest): void {
    this.drawers.open('guest', guest.id).subscribe(() => this.load());
  }

  protected openCreate(): void {
    this.dialogs.drawer<Guest, null>(GuestForm, null).closed.subscribe((guest) => {
      if (!guest) return;
      this.toast.success(`${guest.name} added.`, { label: 'Open', run: () => this.open(guest) });
      this.load();
      this.highlight.set([guest.id]);
      setTimeout(() => this.highlight.set([]), 1500);
    });
  }
}

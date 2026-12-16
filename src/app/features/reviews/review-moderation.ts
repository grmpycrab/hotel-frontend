import { Dialog } from '@angular/cdk/dialog';
import { plural } from '../../core/utils/plural';
import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { AdminReview, Hotel } from '../../core/models/api.models';
import { AdminService } from '../../core/services/admin.service';
import { ReviewsService } from '../../core/services/reviews.service';
import { Button, EmptyState, ErrorState, FilterChip, FilterChips, friendlyError, PageHeader, Skeleton, Stars, ToastService } from '../../shared/ui';
import { HideReviewDialog } from './hide-review-dialog';

const PER_PAGE = 20;

/**
 * Super admin: reviews across all hotels. Hide one (spam, abuse) with a
 * reason, or show it again; both recalculate the hotel's ratings.
 */
@Component({
  selector: 'app-review-moderation',
  imports: [DatePipe, FormsModule, Button, EmptyState, ErrorState, FilterChips, PageHeader, Skeleton, Stars],
  template: `
    <app-page-header title="Reviews" [subtitle]="loading() ? null : plural(total(), 'review') + (status().length || hotelId() ? ' match' : ' on the platform')" />

    <section class="panel">
      <div class="filters">
        <app-filter-chips [chips]="statusChips" [selected]="status()" (selectedChange)="setStatus($event)" />
        <label class="hotel">
          <span>Hotel</span>
          <select class="control" [ngModel]="hotelId()" (ngModelChange)="setHotel($event)">
            <option [ngValue]="null">All hotels</option>
            @for (h of hotels(); track h.id) { <option [ngValue]="h.id">{{ h.name }}</option> }
          </select>
        </label>
      </div>

      @if (loading()) {
        <app-skeleton variant="rows" [count]="5" />
      } @else if (error()) {
        <app-error-state title="Couldn't load reviews" [error]="error()" (retry)="load()" />
      } @else if (!reviews().length) {
        <app-empty-state icon="star" title="No reviews" [message]="status().length || hotelId() ? 'Nothing matches these filters.' : 'No guest has written a review yet.'" />
      } @else {
        <ul class="reviews">
          @for (r of reviews(); track r.id) {
            <li class="review" [class.hidden]="r.status === 'hidden'">
              <div class="head">
                <app-stars [value]="r.overall" />
                <strong>{{ r.hotel_name }}</strong>
                <span class="muted">{{ r.guest_name }} · {{ r.created_at | date: 'MMM d, y' }} · Review #{{ r.id }}</span>
                <span class="status" [attr.data-status]="r.status === 'hidden' ? 'cancelled' : 'available'">{{ r.status === 'hidden' ? 'Hidden' : 'Published' }}</span>
              </div>
              @if (r.comment) { <p class="comment">{{ r.comment }}</p> } @else { <p class="muted">No comment, rating only.</p> }
              @if (r.status === 'hidden') {
                <p class="muted">Hidden {{ r.hidden_at | date: 'MMM d, y, h:mm a' }} · Reason: {{ r.hidden_reason }}</p>
              }
              <div class="actions">
                @if (r.status === 'hidden') {
                  <button appButton variant="secondary" size="sm" type="button" [loading]="busy() === r.id" [disabled]="busy() !== null" (click)="unhide(r)">Show again</button>
                } @else {
                  <button appButton variant="ghost" size="sm" type="button" [loading]="busy() === r.id" [disabled]="busy() !== null" (click)="hide(r)">Hide…</button>
                }
              </div>
            </li>
          }
        </ul>
        @if (pages() > 1) {
          <nav class="pager" aria-label="Pages">
            <button appButton variant="secondary" size="sm" type="button" [disabled]="page() <= 1" (click)="goTo(page() - 1)">Previous</button>
            <span class="muted">Page {{ page() }} of {{ pages() }}</span>
            <button appButton variant="secondary" size="sm" type="button" [disabled]="page() >= pages()" (click)="goTo(page() + 1)">Next</button>
          </nav>
        }
      }
    </section>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: var(--space-3);
      margin-bottom: var(--space-4);
    }
    .hotel {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-sm);
      color: var(--text-secondary);
    }
    .hotel select {
      min-width: 12rem;
    }
    .reviews {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .review {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-4) 0;
      border-top: 1px solid var(--border);
    }
    .review:first-child {
      border-top: none;
      padding-top: 0;
    }
    .review.hidden .comment {
      color: var(--text-secondary);
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }
    .comment,
    .review p {
      margin: 0;
    }
    .comment {
      white-space: pre-line;
    }
    .muted {
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
    .pager {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: var(--space-3);
      margin-top: var(--space-4);
    }
  `,
})
export class ReviewModeration implements OnInit {
  private readonly api = inject(ReviewsService);
  private readonly admin = inject(AdminService);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly reviews = signal<AdminReview[]>([]);
  protected readonly hotels = signal<Hotel[]>([]);
  protected readonly plural = plural;
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  protected readonly busy = signal<number | null>(null);
  protected readonly status = signal<string[]>([]);
  protected readonly hotelId = signal<number | null>(null);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / PER_PAGE)));

  protected readonly statusChips: FilterChip[] = [
    { value: 'published', label: 'Published' },
    { value: 'hidden', label: 'Hidden' },
  ];

  ngOnInit(): void {
    this.admin.hotels().subscribe({ next: (list) => this.hotels.set(list), error: () => undefined });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .adminList({
        page: this.page(),
        per_page: PER_PAGE,
        hotel_id: this.hotelId() ?? undefined,
        status: (this.status()[0] as 'published' | 'hidden' | undefined) ?? undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.reviews.set(res.items);
          this.total.set(res.pagination.total);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(err);
          this.loading.set(false);
        },
      });
  }

  protected setStatus(v: string[]): void {
    this.status.set(v);
    this.goTo(1);
  }

  protected setHotel(id: number | null): void {
    this.hotelId.set(id);
    this.goTo(1);
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected hide(review: AdminReview): void {
    this.dialog
      .open<string>(HideReviewDialog, { data: review, panelClass: 'app-modal-panel', backdropClass: 'app-backdrop', autoFocus: 'textarea' })
      .closed.subscribe((reason) => {
        if (!reason) return;
        this.busy.set(review.id);
        this.api.hide(review.id, reason).subscribe({
          next: (saved) => this.done(saved, 'Review hidden. Ratings were recalculated.'),
          error: (err: unknown) => this.failed(err),
        });
      });
  }

  protected unhide(review: AdminReview): void {
    this.busy.set(review.id);
    this.api.unhide(review.id).subscribe({
      next: (saved) => this.done(saved, 'Review is public again. Ratings were recalculated.'),
      error: (err: unknown) => this.failed(err),
    });
  }

  private done(saved: Partial<AdminReview> & { id: number }, message: string): void {
    this.busy.set(null);
    this.reviews.update((list) =>
      list.map((r) =>
        r.id === saved.id
          ? { ...r, status: saved.status ?? r.status, hidden_at: saved.hidden_at ?? null, hidden_reason: saved.hidden_reason ?? null, hidden_by: saved.hidden_by ?? null }
          : r,
      ),
    );
    this.toast.success(message);
  }

  private failed(err: unknown): void {
    this.busy.set(null);
    this.toast.error(friendlyError(err));
  }
}

import { DatePipe } from '@angular/common';
import { facts, plural } from '../../core/utils/plural';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HotelReview, RatingSummary as Summary, ReviewCategory } from '../../core/models/api.models';
import { AuthService } from '../../core/services/auth.service';
import { ReviewsService } from '../../core/services/reviews.service';
import { TenantService } from '../../core/services/tenant.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import {
  Button,
  CATEGORY_LABEL,
  Dialogs,
  EmptyState,
  ErrorState,
  FilterChip,
  FilterChips,
  PageHeader,
  PreviewLock,
  RatingSummary,
  Stars,
  ToastService,
} from '../../shared/ui';
import { DetailLink } from '../details/detail-link';
import { ReviewReply } from './review-reply';

const PER_PAGE = 10;

/**
 * Hotel staff: the hotel's reviews with the rating summary on top. Filters by
 * star rating and "needs reply". Front desk reads; hotel admin replies.
 */
@Component({
  selector: 'app-reviews-page',
  imports: [DatePipe, IconComponent, Button, DetailLink, EmptyState, ErrorState, FilterChips, PageHeader, PreviewLock, RatingSummary, Stars],
  template: `
    <app-page-header title="Reviews" [subtitle]="subtitle()" />

    <!-- until the hotel loads, assume reviews are on (the nav only offers this
         page when they are): the summary and list show their skeletons -->
    @if (tenant.hotel() && !tenant.reviewsEnabled()) {
      <section class="panel"><app-empty-state icon="star" title="Reviews are turned off" message="Guest reviews aren't enabled for this hotel." /></section>
    } @else {
      <section class="panel">
        @if (summaryError()) {
          <app-error-state title="Couldn't load the rating summary" [error]="summaryError()" (retry)="loadSummary()" />
        } @else {
          <app-rating-summary [summary]="summary()" />
        }
      </section>

      <section class="panel list">
        <div class="filters">
          <app-filter-chips [chips]="replyChips()" [selected]="replied()" (selectedChange)="setReplied($event)" />
          <app-filter-chips class="rating-chips" [chips]="ratingChips" [selected]="rating()" (selectedChange)="setRating($event)" aria-label="Filter by star rating" />
          <!-- phones: one select instead of five star chips -->
          <label class="rating-select">
            <span class="visually-hidden">Rating</span>
            <select [value]="rating().length ? rating()[0] : ''" (change)="setRating($any($event.target).value ? [$any($event.target).value] : [])">
              <option value="">All ratings</option>
              @for (c of ratingChips; track c.value) { <option [value]="c.value">{{ c.value }} stars</option> }
            </select>
          </label>
        </div>

        @if (loading() && !reviews().length) {
          <!-- the review card's own lines, as bones -->
          <ul class="reviews" aria-busy="true" aria-label="Loading reviews">
            @for (i of [0, 1, 2]; track i) {
              <li class="review">
                <div class="head">
                  <span class="app-bone" style="--w: 5.5rem"></span>
                  <span class="app-bone" style="--w: 8rem"></span>
                  <span class="muted"><span class="app-bone" style="--w: 5rem"></span></span>
                </div>
                <p class="stay muted"><span class="app-bone" style="--w: 14rem"></span></p>
                <p class="comment"><span class="app-bone" style="--w: 90%"></span></p>
              </li>
            }
          </ul>
        } @else if (error()) {
          <app-error-state title="Couldn't load reviews" [error]="error()" (retry)="load()" />
        } @else if (!reviews().length) {
          @if (filtered()) {
            <app-empty-state icon="search" title="No matching reviews" message="Try another rating or clear the filters.">
              <button appButton variant="secondary" type="button" (click)="clearFilters()">Clear filters</button>
            </app-empty-state>
          } @else {
            <app-empty-state icon="star" title="No reviews yet" message="Guests can review a stay for 30 days after they check out." />
          }
        } @else {
          <ul class="reviews app-fade-in">
            @for (r of reviews(); track r.id) {
              <li class="review">
                <div class="head">
                  <app-stars [value]="r.overall" />
                  <strong>{{ r.overall }}/5</strong>
                  <span class="who">{{ r.guest_name }}</span>
                  <span class="muted">{{ r.created_at | date: 'MMM d, y' }}</span>
                  <a class="meta-link" appDetailLink="booking" [detailId]="r.booking_id">Booking #{{ r.booking_id }}</a>
                  @if (r.status === 'hidden') {
                    <span class="status" data-status="cancelled" [title]="r.hidden_reason ?? ''">Hidden by moderator</span>
                  } @else if (!r.hotel_reply) {
                    <span class="status" data-status="pending">Needs reply</span>
                  }
                </div>
                <p class="stay muted">{{ r.check_in | date: 'MMM d' }} – {{ r.check_out | date: 'MMM d, y' }} · {{ r.room_types.join(', ') }}</p>
                @if (scores(r).length) {
                  <ul class="cats">
                    @for (c of scores(r); track c.label) { <li>{{ c.label }} <strong>{{ c.value }}</strong></li> }
                  </ul>
                }
                @if (r.comment) { <p class="comment">{{ r.comment }}</p> }
                @if (r.hotel_reply) {
                  <div class="reply">
                    <p class="reply-label"><app-icon name="message" /> Your reply · {{ r.replied_at | date: 'MMM d, y' }}</p>
                    <p class="comment">{{ r.hotel_reply }}</p>
                  </div>
                }
                @if (canReply) {
                  <div class="actions">
                    <button appButton appPreviewLock size="sm" [variant]="r.hotel_reply ? 'ghost' : 'secondary'" type="button" (click)="openReply(r)">
                      {{ r.hotel_reply ? 'Edit reply' : 'Reply' }}
                    </button>
                  </div>
                }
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
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-4);
    }
    .rating-select {
      display: none;
    }
    .rating-select select {
      padding: var(--space-1) var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius-control);
      background: var(--surface);
      color: var(--text);
      font: inherit;
      font-size: var(--text-sm);
    }
    @media (max-width: 767px) {
      .filters {
        flex-wrap: nowrap;
        align-items: center;
      }
      .filters > app-filter-chips:first-child {
        flex: 1 1 auto;
        min-width: 0;
      }
      .rating-chips {
        display: none;
      }
      .rating-select {
        display: block;
        flex: none;
      }
    }
    .reviews {
      display: grid;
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
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }
    .who {
      font-weight: var(--weight-strong);
    }
    .muted {
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }
    .stay,
    .comment,
    .reply p {
      margin: 0;
    }
    .comment {
      white-space: pre-line;
    }
    .cats {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--text-sm);
      color: var(--text-secondary);
    }
    .cats strong {
      color: var(--text);
    }
    .reply {
      margin-left: var(--space-4);
      padding: var(--space-2) var(--space-3);
      border-left: 3px solid var(--primary);
      background: var(--surface-muted);
      border-radius: var(--radius-control);
    }
    .reply-label {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      font-size: var(--text-xs);
      color: var(--text-secondary);
      margin-bottom: var(--space-1) !important;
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
export class ReviewsPage {
  private readonly api = inject(ReviewsService);
  private readonly dialogs = inject(Dialogs);
  private readonly toast = inject(ToastService);
  protected readonly tenant = inject(TenantService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly canReply = inject(AuthService).hasRole('hotel_admin');

  protected readonly reviews = signal<HotelReview[]>([]);
  protected readonly total = signal(0);
  protected readonly awaiting = signal<number | null>(null);
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  protected readonly summary = signal<Summary | null>(null);
  protected readonly summaryError = signal<unknown>(null);

  protected readonly replied = signal<string[]>([]);
  protected readonly rating = signal<string[]>([]);
  protected readonly subtitle = computed(() => {
    const s = this.summary();
    if (!s) return null;
    const owed = this.awaiting();
    return facts(plural(s.rating_count, 'review'), owed ? `${owed} need${owed === 1 ? 's' : ''} a reply` : null);
  });
  protected readonly filtered = computed(() => this.replied().length > 0 || this.rating().length > 0);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / PER_PAGE)));

  protected readonly replyChips = computed<FilterChip[]>(() => [{ value: 'no', label: 'Needs reply', count: this.awaiting() }]);
  protected readonly ratingChips: FilterChip[] = [5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n}★` }));

  constructor() {
    // the hotel (and its feature switches) may load after this page
    effect(() => {
      if (this.tenant.reviewsEnabled()) {
        untracked(() => {
          this.load();
          this.loadSummary();
        });
      }
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .hotelList({
        page: this.page(),
        per_page: PER_PAGE,
        replied: this.replied()[0] === 'no' ? 'no' : undefined,
        rating: this.rating().length ? Number(this.rating()[0]) : undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.reviews.set(res.items);
          this.total.set(res.pagination.total);
          this.awaiting.set(res.awaiting_reply);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(err);
          this.loading.set(false);
        },
      });
  }

  protected loadSummary(): void {
    const hotelId = this.tenant.hotel()?.id;
    if (!hotelId) return;
    this.summaryError.set(null);
    this.api.summary(hotelId).subscribe({ next: (s) => this.summary.set(s), error: (err: unknown) => this.summaryError.set(err) });
  }

  protected setReplied(v: string[]): void {
    this.replied.set(v);
    this.goTo(1);
  }

  protected setRating(v: string[]): void {
    this.rating.set(v);
    this.goTo(1);
  }

  protected clearFilters(): void {
    this.replied.set([]);
    this.rating.set([]);
    this.goTo(1);
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected scores(r: HotelReview): { label: string; value: number }[] {
    return (Object.keys(CATEGORY_LABEL) as ReviewCategory[])
      .filter((k) => r[k] !== null)
      .map((k) => ({ label: CATEGORY_LABEL[k], value: r[k] as number }));
  }

  protected openReply(review: HotelReview): void {
    this.dialogs
      .drawer<string, HotelReview>(ReviewReply, review)
      .closed.subscribe((reply) => {
        if (reply === undefined) return;
        const isNew = !review.hotel_reply;
        this.reviews.update((list) =>
          list.map((r) => (r.id === review.id ? { ...r, hotel_reply: reply, replied_at: new Date().toISOString() } : r)),
        );
        if (isNew) this.awaiting.update((n) => (n === null ? n : Math.max(0, n - 1)));
        this.toast.success(isNew ? 'Reply posted.' : 'Reply updated.');
      });
  }
}

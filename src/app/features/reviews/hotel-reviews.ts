import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';

import { PublicReview, RatingSummary as Summary } from '../../core/models/api.models';
import { ReviewsService } from '../../core/services/reviews.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { Button, EmptyState, ErrorState, RatingSummary, Skeleton, Stars } from '../../shared/ui';

const PER_PAGE = 5;

/**
 * A hotel's public reviews (same data anyone can see, no sign-in needed):
 * rating summary, then published reviews newest first with the hotel's replies.
 */
@Component({
  selector: 'app-hotel-reviews',
  imports: [DatePipe, IconComponent, Button, EmptyState, ErrorState, RatingSummary, Skeleton, Stars],
  template: `
    @if (summary(); as s) {
      <app-rating-summary [summary]="s" />
    } @else if (summaryError()) {
      <app-error-state title="Couldn't load the rating summary" [error]="summaryError()" (retry)="loadSummary()" />
    } @else {
      <app-skeleton variant="text" [count]="3" />
    }

    <div class="list">
      @if (loading()) {
        <app-skeleton variant="rows" [count]="3" />
      } @else if (error()) {
        <app-error-state title="Couldn't load reviews" [error]="error()" (retry)="load()" />
      } @else if (!reviews().length) {
        <app-empty-state icon="star" title="No reviews yet" message="Reviews from guests who stayed here will show up here." />
      } @else {
        <ul class="reviews">
          @for (r of reviews(); track r.id) {
            <li class="review">
              <p class="head"><app-stars [value]="r.overall" /> <strong>{{ r.guest_name }}</strong> <span class="muted">{{ r.created_at | date: 'MMM d, y' }}</span></p>
              @if (r.comment) { <p class="comment">{{ r.comment }}</p> }
              @if (r.hotel_reply) {
                <div class="reply">
                  <p class="reply-label"><app-icon name="message" /> Reply from the hotel</p>
                  <p class="comment">{{ r.hotel_reply }}</p>
                </div>
              }
            </li>
          }
        </ul>
        @if (pages() > 1) {
          <nav class="pager" aria-label="Review pages">
            <button appButton variant="secondary" size="sm" type="button" [disabled]="page() <= 1" (click)="goTo(page() - 1)">Previous</button>
            <span class="muted">Page {{ page() }} of {{ pages() }}</span>
            <button appButton variant="secondary" size="sm" type="button" [disabled]="page() >= pages()" (click)="goTo(page() + 1)">Next</button>
          </nav>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-5);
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
    .review p {
      margin: 0;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .comment {
      white-space: pre-line;
    }
    .muted {
      color: var(--text-secondary);
      font-size: var(--text-sm);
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
export class HotelReviews implements OnInit {
  readonly hotelId = input.required<number>();
  private readonly api = inject(ReviewsService);

  protected readonly summary = signal<Summary | null>(null);
  protected readonly summaryError = signal<unknown>(null);
  protected readonly reviews = signal<PublicReview[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / PER_PAGE)));

  ngOnInit(): void {
    this.loadSummary();
    this.load();
  }

  protected loadSummary(): void {
    this.summaryError.set(null);
    this.api.summary(this.hotelId()).subscribe({ next: (s) => this.summary.set(s), error: (err: unknown) => this.summaryError.set(err) });
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.publicList(this.hotelId(), this.page(), PER_PAGE).subscribe({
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

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }
}

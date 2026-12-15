import { DatePipe } from '@angular/common';
import { Component, effect, inject, signal, untracked } from '@angular/core';

import { GuestReview } from '../../core/models/api.models';
import { ReviewsService } from '../../core/services/reviews.service';
import { TenantService } from '../../core/services/tenant.service';
import { EmptyState, ErrorState, PageHeader, Skeleton, Stars } from '../../shared/ui';
import { HotelReviews } from './hotel-reviews';
import { ReviewPrompt } from './review-prompt';

/** Guest: stays to review, the guest's own reviews, and what others say about the hotel. */
@Component({
  selector: 'app-guest-reviews-page',
  imports: [DatePipe, EmptyState, ErrorState, PageHeader, Skeleton, Stars, HotelReviews, ReviewPrompt],
  template: `
    <app-page-header title="Reviews" [subtitle]="tenant.hotel()?.name ?? null" />

    @if (!tenant.hotel()) {
      <section class="panel"><app-skeleton variant="text" [count]="3" /></section>
    } @else if (!tenant.reviewsEnabled()) {
      <section class="panel"><app-empty-state icon="star" title="Reviews are not available" message="This hotel doesn't collect reviews right now." /></section>
    } @else {
      <app-review-prompt />

      <section class="panel" aria-labelledby="mine-title">
        <h2 id="mine-title">Your reviews</h2>
        @if (loading()) {
          <app-skeleton variant="rows" [count]="2" />
        } @else if (error()) {
          <app-error-state title="Couldn't load your reviews" [error]="error()" (retry)="load()" />
        } @else if (!mine().length) {
          <app-empty-state icon="star" title="No reviews yet" message="After you check out, you can review your stay here." />
        } @else {
          <ul class="mine">
            @for (r of mine(); track r.id) {
              <li>
                <p class="head">
                  <app-stars [value]="r.overall" />
                  <span class="muted">Stay {{ r.check_in | date: 'MMM d' }} – {{ r.check_out | date: 'MMM d, y' }} · reviewed {{ r.created_at | date: 'MMM d, y' }}</span>
                  @if (r.status === 'hidden') { <span class="status" data-status="cancelled">Not shown publicly</span> }
                </p>
                @if (r.comment) { <p class="comment">{{ r.comment }}</p> }
                @if (r.hotel_reply) { <p class="reply"><strong>Hotel's reply:</strong> {{ r.hotel_reply }}</p> }
              </li>
            }
          </ul>
        }
      </section>

      @if (tenant.hotel(); as h) {
        <section class="panel" aria-labelledby="all-title">
          <h2 id="all-title">What guests say</h2>
          <app-hotel-reviews [hotelId]="h.id" />
        </section>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    h2 {
      margin: 0 0 var(--space-4);
      font-size: var(--text-lg);
    }
    .mine {
      display: grid;
      gap: var(--space-4);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .mine p {
      margin: 0;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .muted {
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }
    .comment,
    .reply {
      white-space: pre-line;
      margin-top: var(--space-1) !important;
    }
    .reply {
      padding: var(--space-2) var(--space-3);
      border-left: 3px solid var(--primary);
      background: var(--surface-muted);
      border-radius: var(--radius-control);
      font-size: var(--text-sm);
    }
  `,
})
export class GuestReviewsPage {
  private readonly api = inject(ReviewsService);
  protected readonly tenant = inject(TenantService);

  protected readonly mine = signal<GuestReview[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<unknown>(null);

  constructor() {
    // the hotel (and its feature switches) may load after this page
    effect(() => {
      if (this.tenant.reviewsEnabled()) untracked(() => this.load());
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.mine().subscribe({
      next: (list) => {
        this.mine.set(list);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(err);
        this.loading.set(false);
      },
    });
  }
}

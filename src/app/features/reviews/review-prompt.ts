import { DatePipe } from '@angular/common';
import { booleanAttribute, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { PendingReview, ReviewCategory } from '../../core/models/api.models';
import { ReviewsService } from '../../core/services/reviews.service';
import { TenantService } from '../../core/services/tenant.service';
import { apiFieldErrors } from '../../core/utils/api-error';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { Button, CATEGORY_LABEL, Control, ErrorState, Field, formError, PreviewLock, Skeleton, StarInput, ToastService } from '../../shared/ui';

interface Draft {
  overall: number | null;
  cleanliness: number | null;
  room_comfort: number | null;
  staff_service: number | null;
  value_for_money: number | null;
  comment: string;
}

const COMMENT_MAX = 2000;
const FIELDS = ['overall', 'cleanliness', 'room_comfort', 'staff_service', 'value_for_money', 'comment'];

/**
 * "How was your stay?" card for a guest: one compact form per checked-out
 * stay that still can be reviewed (GET /guest/reviews/pending). Overall
 * stars first and required, the four categories optional, then a comment.
 * Shows nothing when there is nothing to review or reviews are off.
 */
@Component({
  selector: 'app-review-prompt',
  imports: [DatePipe, FormsModule, IconComponent, Button, Control, ErrorState, Field, PreviewLock, Skeleton, StarInput],
  template: `
    @if (tenant.reviewsEnabled()) {
      @if (loading()) {
        <section class="panel"><app-skeleton variant="text" [count]="3" /></section>
      } @else if (loadError()) {
        <section class="panel">
          <app-error-state title="Couldn't load your stays to review" [error]="loadError()" (retry)="load()" />
        </section>
      } @else {
        @for (stay of pending(); track stay.id) {
          <section class="panel review-card" [attr.aria-labelledby]="'rv-title-' + stay.id">
            @if (done().has(stay.id)) {
              <p class="thanks" role="status"><app-icon name="check" /> Thanks for your review!</p>
            } @else {
              <header>
                <h2 [id]="'rv-title-' + stay.id">How was your stay?</h2>
                <p class="muted">
                  {{ stay.check_in | date: 'MMM d' }} – {{ stay.check_out | date: 'MMM d, y' }}
                  · {{ roomsText(stay) }} · Booking #{{ stay.id }}
                </p>
              </header>
              <form novalidate (ngSubmit)="submit(stay)">
                <div class="overall" [class.invalid]="!!errors(stay.id)['overall']">
                  <span class="label" [id]="'rv-overall-' + stay.id">Overall <span class="req">(required)</span></span>
                  <app-star-input label="Overall rating" required [invalid]="!!errors(stay.id)['overall']" [(value)]="draft(stay.id).overall" />
                  @if (errors(stay.id)['overall']; as e) { <p class="error" role="alert">{{ e }}</p> }
                </div>

                <fieldset class="categories">
                  <legend>Rate the details <span class="muted">(optional, tap again to clear)</span></legend>
                  @for (c of categories; track c.key) {
                    <div class="category">
                      <span class="cat-label">{{ c.label }}</span>
                      <app-star-input [label]="c.label" clearable style="--star-size: 1.15rem" [(value)]="draft(stay.id)[c.key]" />
                    </div>
                  }
                </fieldset>

                <app-field label="Comment" optional [helper]="draft(stay.id).comment.length + ' / ' + commentMax" [error]="errors(stay.id)['comment']">
                  <textarea appControl name="comment" rows="3" [maxlength]="commentMax" [(ngModel)]="draft(stay.id).comment"
                    placeholder="What stood out? Anything we could do better?"></textarea>
                </app-field>

                @if (formErrors()[stay.id]; as e) { <p class="error" role="alert">{{ e }}</p> }

                <div class="actions">
                  <button appButton appPreviewLock type="submit" [variant]="$first && !quiet() ? 'primary' : 'secondary'" [loading]="saving() === stay.id" [disabled]="saving() !== null">Send review</button>
                  <span class="muted">You can review this stay for {{ daysLeft(stay) }} more day{{ daysLeft(stay) === 1 ? '' : 's' }}.</span>
                </div>
              </form>
            }
          </section>
        }
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    .review-card header h2 {
      margin: 0;
    }
    .review-card header p {
      margin: var(--space-1) 0 var(--space-4);
    }
    form {
      display: grid;
      gap: var(--space-4);
    }
    .overall {
      display: grid;
      gap: var(--space-1);
      justify-items: start;
    }
    .label,
    legend {
      font-weight: var(--weight-strong);
      font-size: var(--text-sm);
    }
    .req {
      font-weight: var(--weight-regular);
      color: var(--text-secondary);
    }
    .categories {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-5);
      margin: 0;
      padding: 0;
      border: none;
    }
    .categories legend {
      margin-bottom: var(--space-2);
      padding: 0;
    }
    .category {
      display: grid;
      gap: 0;
    }
    .cat-label {
      font-size: var(--text-xs);
      color: var(--text-secondary);
    }
    .error {
      margin: 0;
      color: var(--danger-text);
      font-size: var(--text-sm);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }
    .muted {
      color: var(--text-secondary);
      font-size: var(--text-sm);
    }
    .thanks {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      color: var(--success-text);
      font-weight: var(--weight-strong);
    }
  `,
})
export class ReviewPrompt {
  /** the page already has its main button: every Send review is outline */
  readonly quiet = input(false, { transform: booleanAttribute });
  private readonly api = inject(ReviewsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly tenant = inject(TenantService);

  protected readonly pending = signal<PendingReview[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<unknown>(null);
  protected readonly saving = signal<number | null>(null);
  /** stays reviewed in this visit: their card shows the thank-you */
  protected readonly done = signal(new Set<number>());
  private readonly fieldErrors = signal<Record<number, Record<string, string>>>({});
  protected readonly formErrors = signal<Record<number, string | null>>({});
  private readonly drafts = new Map<number, Draft>();

  protected readonly commentMax = COMMENT_MAX;
  protected readonly categories = (Object.keys(CATEGORY_LABEL) as ReviewCategory[]).map((key) => ({ key, label: CATEGORY_LABEL[key] }));

  constructor() {
    // the hotel (and its feature switches) may load after this component
    effect(() => {
      if (this.tenant.reviewsEnabled()) untracked(() => this.load());
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api
      .pending()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.pending.set(list);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loadError.set(err);
          this.loading.set(false);
        },
      });
  }

  protected draft(id: number): Draft {
    let d = this.drafts.get(id);
    if (!d) {
      d = { overall: null, cleanliness: null, room_comfort: null, staff_service: null, value_for_money: null, comment: '' };
      this.drafts.set(id, d);
    }
    return d;
  }

  protected errors(id: number): Record<string, string> {
    return this.fieldErrors()[id] ?? {};
  }

  protected roomsText(stay: PendingReview): string {
    const types = [...new Set(stay.rooms.map((r) => r.room_type_name))];
    return `${stay.rooms.length === 1 ? 'Room' : 'Rooms'} ${stay.rooms.map((r) => r.room_number).join(', ')} (${types.join(', ')})`;
  }

  /** days left in the 30-day window, counted from the check-out date */
  protected daysLeft(stay: PendingReview): number {
    const end = new Date(stay.check_out + 'T00:00:00Z').getTime() + 30 * 86_400_000;
    const today = new Date(this.tenant.today() + 'T00:00:00Z').getTime();
    return Math.max(0, Math.round((end - today) / 86_400_000));
  }

  protected submit(stay: PendingReview): void {
    const d = this.draft(stay.id);
    if (d.overall === null) {
      this.fieldErrors.update((all) => ({ ...all, [stay.id]: { overall: 'Choose an overall rating.' } }));
      return;
    }
    this.fieldErrors.update((all) => ({ ...all, [stay.id]: {} }));
    this.formErrors.update((all) => ({ ...all, [stay.id]: null }));
    this.saving.set(stay.id);
    const comment = d.comment.trim();
    this.api
      .create(stay.id, {
        overall: d.overall,
        cleanliness: d.cleanliness,
        room_comfort: d.room_comfort,
        staff_service: d.staff_service,
        value_for_money: d.value_for_money,
        comment: comment || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(null);
          this.done.update((set) => new Set(set).add(stay.id));
          this.toast.success('Thanks! Your review has been posted.');
        },
        error: (err: unknown) => {
          this.saving.set(null);
          const fields = apiFieldErrors(err);
          this.fieldErrors.update((all) => ({ ...all, [stay.id]: fields }));
          this.formErrors.update((all) => ({ ...all, [stay.id]: formError(err, fields, ['overall', 'comment']) }));
          this.toast.error(formError(err, fields, FIELDS) ?? 'Check the highlighted fields.');
        },
      });
  }
}

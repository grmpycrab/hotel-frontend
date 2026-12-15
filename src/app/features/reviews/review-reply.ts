import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { FormsModule } from '@angular/forms';

import { HotelReview } from '../../core/models/api.models';
import { ReviewsService } from '../../core/services/reviews.service';
import { apiFieldErrors } from '../../core/utils/api-error';
import { Button, Control, Drawer, Field, formError, PreviewLock, Stars } from '../../shared/ui';

const REPLY_MAX = 2000;

/** Drawer: write or edit the hotel's public reply to one review. Closes with the reply text. */
@Component({
  selector: 'app-review-reply',
  imports: [DatePipe, FormsModule, Button, Control, Drawer, Field, PreviewLock, Stars],
  template: `
    <app-drawer #drawer [title]="review.hotel_reply ? 'Edit reply' : 'Reply to review'" [dirty]="isDirty()">
      <blockquote class="review">
        <p class="meta"><app-stars [value]="review.overall" /> {{ review.guest_name }} · {{ review.created_at | date: 'MMM d, y' }}</p>
        @if (review.comment) { <p class="comment">{{ review.comment }}</p> } @else { <p class="muted">No comment, rating only.</p> }
      </blockquote>
      <form id="reply-form" novalidate (ngSubmit)="save()">
        <app-field label="Your reply" [helper]="text.length + ' / ' + max + ' · shown publicly under the review'" [error]="fieldErrors()['reply']">
          <textarea appControl name="reply" rows="7" [maxlength]="max" required [(ngModel)]="text"></textarea>
        </app-field>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      </form>
      <div drawer-footer class="footer">
        <button appButton variant="ghost" type="button" (click)="drawer.close()">Cancel</button>
        <button appButton appPreviewLock type="submit" form="reply-form" [loading]="saving()">Save reply</button>
      </div>
    </app-drawer>
  `,
  styles: `
    .review {
      margin: 0 0 var(--space-4);
      padding: var(--space-3) var(--space-4);
      border-left: 3px solid var(--border-strong);
      background: var(--surface-muted);
      border-radius: var(--radius-control);
    }
    .review p {
      margin: 0;
    }
    .meta {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-sm);
      color: var(--text-secondary);
      margin-bottom: var(--space-2) !important;
    }
    .comment {
      white-space: pre-line;
    }
    .muted {
      color: var(--text-secondary);
    }
    .error {
      color: var(--danger-text);
      font-size: var(--text-sm);
    }
    .footer {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
})
export class ReviewReply {
  protected readonly review = inject<HotelReview>(DIALOG_DATA);
  private readonly ref = inject<DialogRef<string>>(DialogRef);
  private readonly api = inject(ReviewsService);

  protected readonly max = REPLY_MAX;
  protected text = this.review.hotel_reply ?? '';
  private readonly original = this.text;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});

  protected isDirty(): boolean {
    return this.text !== this.original;
  }

  protected save(): void {
    const reply = this.text.trim();
    if (!reply) {
      this.fieldErrors.set({ reply: 'Write a reply.' });
      return;
    }
    this.fieldErrors.set({});
    this.error.set(null);
    this.saving.set(true);
    this.api.reply(this.review.id, reply).subscribe({
      next: (saved) => this.ref.close(saved.hotel_reply ?? reply),
      error: (err: unknown) => {
        this.saving.set(false);
        const fields = apiFieldErrors(err);
        this.fieldErrors.set(fields);
        this.error.set(formError(err, fields, ['reply']));
      },
    });
  }
}

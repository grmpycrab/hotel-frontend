import { Component, inject } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { FormsModule } from '@angular/forms';

import { AdminReview } from '../../core/models/api.models';
import { Button, Control, Field } from '../../shared/ui';

/** Confirm dialog for hiding a review; asks for the reason (required, logged). Closes with the reason. */
@Component({
  selector: 'app-hide-review-dialog',
  imports: [FormsModule, Button, Control, Field],
  template: `
    <form class="dialog" novalidate (ngSubmit)="confirm()" role="alertdialog" aria-labelledby="hide-title" aria-describedby="hide-message">
      <h2 id="hide-title">Hide this review?</h2>
      <p id="hide-message">
        Review #{{ review.id }} for {{ review.hotel_name }} will disappear from the public page and from all ratings.
        You can show it again later.
      </p>
      <app-field label="Reason" helper="Kept with the review and in the log, e.g. spam, abusive language." [error]="error">
        <textarea appControl name="reason" rows="3" maxlength="255" required [(ngModel)]="reason"></textarea>
      </app-field>
      <div class="actions">
        <button appButton variant="secondary" type="button" (click)="ref.close()">Keep it</button>
        <button appButton variant="danger" type="submit">Hide review</button>
      </div>
    </form>
  `,
  styles: `
    .dialog {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-5);
    }
    h2,
    p {
      margin: 0;
    }
    h2 {
      font-size: var(--text-lg);
    }
    p {
      color: var(--text-secondary);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
})
export class HideReviewDialog {
  protected readonly review = inject<AdminReview>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected reason = '';
  protected error: string | null = null;

  protected confirm(): void {
    const reason = this.reason.replace(/\s+/g, ' ').trim();
    if (!reason) {
      this.error = 'Give a reason.';
      return;
    }
    this.ref.close(reason);
  }
}

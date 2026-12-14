import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';
import { DISCARD_CHANGES, Dialogs } from './dialogs';

/** A page with a form that can tell whether it holds unsaved edits. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/**
 * UX-only route hook (no access control): leaving a page with unsaved
 * edits asks first. Reloads and tab closes are covered by each page's
 * beforeunload handler. Never blocks a sign-out or an expired session.
 */
export const confirmDiscardChanges: CanDeactivateFn<HasUnsavedChanges> = (page) =>
  !inject(AuthService).isAuthenticated() || !page.hasUnsavedChanges() || inject(Dialogs).confirm(DISCARD_CHANGES);

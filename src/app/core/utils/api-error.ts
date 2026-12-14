import { HttpErrorResponse } from '@angular/common/http';

import { ApiErrorBody } from '../models/api.models';

/** User-facing message for a failed API call. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return 'Cannot reach the server. Is the API running?';
    }
    const body = err.error as Partial<ApiErrorBody> | null;
    if (body?.message) {
      return body.message;
    }
  }
  return fallback;
}

/**
 * Per-field messages from a 409/422 response (`errors` in the API's
 * failure shape), so forms can show them next to the right input.
 */
export function apiFieldErrors(err: unknown): Record<string, string> {
  if (err instanceof HttpErrorResponse) {
    const errors = (err.error as Partial<ApiErrorBody> | null)?.errors;
    if (errors && typeof errors === 'object') {
      return errors as Record<string, string>;
    }
  }
  return {};
}

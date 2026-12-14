import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../core/services/auth.service';
import { Dialogs } from './dialogs';
import { confirmDiscardChanges } from './unsaved-changes';

function run(dirty: boolean, signedIn: boolean, answer = false) {
  const confirm = vi.fn(() => of(answer));
  TestBed.configureTestingModule({
    providers: [
      { provide: Dialogs, useValue: { confirm } },
      { provide: AuthService, useValue: { isAuthenticated: () => signedIn } },
    ],
  });
  const result = TestBed.runInInjectionContext(() =>
    confirmDiscardChanges({ hasUnsavedChanges: () => dirty }, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot),
  );
  return { result, confirm };
}

describe('confirmDiscardChanges', () => {
  it('lets a clean page go without asking', () => {
    const { result, confirm } = run(false, true);
    expect(result).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks when the page has unsaved edits, and follows the answer', async () => {
    const { result, confirm } = run(true, true, false);
    expect(confirm).toHaveBeenCalled();
    expect(isObservable(result) && (await firstValueFrom(result))).toBe(false);
  });

  it('never blocks a sign-out', () => {
    const { result, confirm } = run(true, false);
    expect(result).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });
});

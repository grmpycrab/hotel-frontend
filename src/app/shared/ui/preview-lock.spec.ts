import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '../../core/services/auth.service';
import { PREVIEW_LOCK_REASON, PreviewLock } from './preview-lock';

@Component({
  imports: [PreviewLock],
  template: `<form (submit)="submitted = true; $event.preventDefault()">
    <button type="submit" appPreviewLock (click)="clicks = clicks + 1">Save</button>
  </form>`,
})
class Host {
  clicks = 0;
  submitted = false;
}

function setup(previewing: boolean) {
  const user = signal({ previewing });
  TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { user } }] });
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
  return { fixture, button, user };
}

describe('PreviewLock', () => {
  it('does nothing outside preview', () => {
    const { fixture, button } = setup(false);
    expect(button.classList).not.toContain('preview-locked');
    expect(button.getAttribute('aria-disabled')).toBeNull();
    button.click();
    expect(fixture.componentInstance.clicks).toBe(1);
    expect(fixture.componentInstance.submitted).toBe(true);
  });

  it('keeps the control visible but blocks click and submit, with a reason', () => {
    const { fixture, button } = setup(true);
    expect(button.classList).toContain('preview-locked');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('data-lock-reason')).toBe(PREVIEW_LOCK_REASON);
    expect(button.getAttribute('aria-description')).toBe(PREVIEW_LOCK_REASON);
    button.click();
    expect(fixture.componentInstance.clicks).toBe(0);
    expect(fixture.componentInstance.submitted).toBe(false);
  });

  it('unlocks when the preview ends', () => {
    const { fixture, button, user } = setup(true);
    user.set({ previewing: false });
    fixture.detectChanges();
    button.click();
    expect(fixture.componentInstance.clicks).toBe(1);
  });
});
